package jp.co.occam.etaxagent.bridge

import android.webkit.JavascriptInterface
import android.webkit.WebView
import androidx.webkit.WebViewCompat
import androidx.webkit.WebViewFeature
import org.json.JSONObject

/** Web 側から見えるトランスポートオブジェクトの名前。 */
const val BRIDGE_TRANSPORT_NAME = "eTaxNativeBridge"

/**
 * WebView と BridgeDispatcher をつなぐアダプタ。
 * JSON の読み書きと、結果の __eTaxNativeResolve / __eTaxNativeReject
 * 注入を担う。
 */
class WebViewBridge(
    private val dispatcher: BridgeDispatcher,
) {
    /**
     * WebView にトランスポートと注入スクリプトを登録する。
     * allowedOrigin は表示先 URL のオリジン（scheme://host[:port]）。
     */
    fun attach(webView: WebView, allowedOrigin: String) {
        if (WebViewFeature.isFeatureSupported(WebViewFeature.WEB_MESSAGE_LISTENER)) {
            WebViewCompat.addWebMessageListener(
                webView,
                BRIDGE_TRANSPORT_NAME,
                setOf(allowedOrigin),
            ) { view, message, _, isMainFrame, _ ->
                if (!isMainFrame) return@addWebMessageListener
                val data = message.data ?: return@addWebMessageListener
                handleMessage(view, data)
            }
        } else {
            @Suppress("DEPRECATION")
            webView.addJavascriptInterface(
                FallbackTransport(webView, allowedOrigin),
                BRIDGE_TRANSPORT_NAME,
            )
        }
        if (WebViewFeature.isFeatureSupported(WebViewFeature.DOCUMENT_START_SCRIPT)) {
            WebViewCompat.addDocumentStartJavaScript(
                webView,
                buildBridgeInjectedScript(),
                setOf(allowedOrigin),
            )
        }
        // DOCUMENT_START_SCRIPT に非対応の環境では、MainActivity が
        // onPageStarted のタイミングで injectedScript を evaluate する。
    }

    /** ドキュメント開始時注入が使えない場合のフォールバック用スクリプト。 */
    fun injectedScript(): String = buildBridgeInjectedScript()

    fun supportsDocumentStartScript(): Boolean =
        WebViewFeature.isFeatureSupported(WebViewFeature.DOCUMENT_START_SCRIPT)

    private fun handleMessage(webView: WebView, raw: String) {
        val script = buildReplyScript(raw) ?: return
        webView.post { webView.evaluateJavascript(script, null) }
    }

    /**
     * 受信した生メッセージを処理し、結果を返す注入スクリプトを組み立てる。
     * ブリッジ宛てでないメッセージには null を返す。
     */
    fun buildReplyScript(raw: String): String? {
        val json = try {
            JSONObject(raw)
        } catch (e: Exception) {
            return null
        }
        val request = parseBridgeRequest(
            type = json.optString("type").ifEmpty { null },
            id = json.optString("id").ifEmpty { null },
            method = json.optString("method").ifEmpty { null },
            params = if (json.has("params")) json.opt("params") else null,
        ) ?: return null
        return when (val outcome = dispatcher.dispatch(request)) {
            is BridgeOutcome.Resolve -> {
                val valueJson = JSONObject(outcome.value as Map<*, *>).toString()
                "window.__eTaxNativeResolve && window.__eTaxNativeResolve(" +
                    "${JSONObject.quote(outcome.id)}, $valueJson);"
            }
            is BridgeOutcome.Reject -> {
                val errorJson = JSONObject()
                    .put("code", outcome.error.code)
                    .put("message", outcome.error.message)
                    .toString()
                "window.__eTaxNativeReject && window.__eTaxNativeReject(" +
                    "${JSONObject.quote(outcome.id)}, $errorJson);"
            }
        }
    }

    /** WebMessageListener 非対応環境向けのフォールバックトランスポート。 */
    private inner class FallbackTransport(
        private val webView: WebView,
        private val allowedOrigin: String,
    ) {
        @JavascriptInterface
        fun postMessage(raw: String) {
            webView.post {
                val current = webView.url ?: return@post
                if (!isSameOriginUrl(current, allowedOrigin)) return@post
                handleMessage(webView, raw)
            }
        }
    }
}
