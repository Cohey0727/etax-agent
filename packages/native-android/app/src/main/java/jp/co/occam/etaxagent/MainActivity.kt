package jp.co.occam.etaxagent

import android.content.ActivityNotFoundException
import android.content.Intent
import android.graphics.Bitmap
import android.net.Uri
import android.os.Bundle
import android.os.SystemClock
import android.provider.MediaStore
import android.view.View
import android.view.WindowInsets
import android.webkit.CookieManager
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebResourceError
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.Button
import android.widget.FrameLayout
import android.widget.LinearLayout
import android.widget.ProgressBar
import android.widget.TextView
import androidx.activity.ComponentActivity
import androidx.activity.OnBackPressedCallback
import androidx.activity.result.contract.ActivityResultContracts
import androidx.core.content.FileProvider
import java.io.File
import jp.co.occam.etaxagent.bridge.AppInfo
import jp.co.occam.etaxagent.bridge.BRIDGE_VERSION
import jp.co.occam.etaxagent.bridge.BridgeDispatcher
import jp.co.occam.etaxagent.bridge.WebViewBridge

/**
 * Web アプリを表示するだけの単一 Activity シェル。
 * 画面と業務ロジックは Web 側にあり、ここでは WebView の制御、
 * スプラッシュ、ファイル入力、JS ブリッジの接続だけを行う。
 * 仕様は docs/native-webview-shell.md を参照。
 */
class MainActivity : ComponentActivity() {

    private lateinit var webView: WebView
    private lateinit var progressBar: ProgressBar
    private lateinit var errorView: LinearLayout
    private lateinit var errorMessage: TextView
    private lateinit var splashView: FrameLayout

    private val bridge = WebViewBridge(BridgeDispatcher { provideAppInfo() })

    private val webBaseUri: Uri = Uri.parse(BuildConfig.WEB_URL)
    private var currentUrl: String = BuildConfig.WEB_URL

    private val startUptimeMs = SystemClock.uptimeMillis()
    private var firstLoadFinished = false
    private var splashDismissed = false

    private var filePathCallback: ValueCallback<Array<Uri>>? = null
    private var pendingCameraUri: Uri? = null

    private val fileChooserLauncher =
        registerForActivityResult(ActivityResultContracts.StartActivityForResult()) { result ->
            val callback = filePathCallback
            filePathCallback = null
            if (callback == null) return@registerForActivityResult
            if (result.resultCode != RESULT_OK) {
                pendingCameraUri = null
                callback.onReceiveValue(null)
                return@registerForActivityResult
            }
            val data = result.data
            val clipData = data?.clipData
            val uris: Array<Uri>? = when {
                clipData != null -> Array(clipData.itemCount) { i -> clipData.getItemAt(i).uri }
                data?.data != null -> arrayOf(data.data!!)
                pendingCameraUri != null -> arrayOf(pendingCameraUri!!)
                else -> null
            }
            pendingCameraUri = null
            callback.onReceiveValue(uris)
        }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContentView(R.layout.activity_main)

        val root = findViewById<FrameLayout>(R.id.root)
        webView = findViewById(R.id.webView)
        progressBar = findViewById(R.id.progressBar)
        errorView = findViewById(R.id.errorView)
        errorMessage = findViewById(R.id.errorMessage)
        splashView = findViewById(R.id.splashView)

        // セーフエリアはシェル側で確保し、WebView はその内側に置く。
        root.setOnApplyWindowInsetsListener { view, insets ->
            val bars = insets.getInsets(WindowInsets.Type.systemBars())
            view.setPadding(bars.left, bars.top, bars.right, bars.bottom)
            insets
        }

        findViewById<Button>(R.id.retryButton).setOnClickListener {
            errorView.visibility = View.GONE
            webView.loadUrl(currentUrl)
        }

        configureWebView()
        bridge.attach(webView, allowedOrigin())
        configureBackPressed()

        // 読み込みが終わらない場合でもスプラッシュを残し続けない。
        splashView.postDelayed({ dismissSplash() }, SPLASH_FALLBACK_MS)

        currentUrl = intent?.data
            ?.takeIf { it.scheme == CUSTOM_SCHEME }
            ?.let { resolveDeepLink(it) }
            ?: BuildConfig.WEB_URL
        webView.loadUrl(currentUrl)
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        val data = intent.data ?: return
        if (data.scheme == CUSTOM_SCHEME) {
            currentUrl = resolveDeepLink(data)
            webView.loadUrl(currentUrl)
        }
    }

    private fun configureWebView() {
        with(webView.settings) {
            javaScriptEnabled = true
            domStorageEnabled = true
            allowFileAccess = true
            allowContentAccess = true
            setSupportMultipleWindows(false)
        }
        CookieManager.getInstance().apply {
            setAcceptCookie(true)
            setAcceptThirdPartyCookies(webView, true)
        }

        webView.webViewClient = object : WebViewClient() {
            override fun onPageStarted(view: WebView?, url: String?, favicon: Bitmap?) {
                super.onPageStarted(view, url, favicon)
                progressBar.visibility = View.VISIBLE
                if (!bridge.supportsDocumentStartScript()) {
                    view?.evaluateJavascript(bridge.injectedScript(), null)
                }
            }

            override fun onPageFinished(view: WebView?, url: String?) {
                super.onPageFinished(view, url)
                if (!firstLoadFinished) {
                    firstLoadFinished = true
                    dismissSplash()
                }
            }

            override fun shouldOverrideUrlLoading(
                view: WebView?,
                request: WebResourceRequest?,
            ): Boolean {
                val uri = request?.url ?: return false
                return when {
                    uri.scheme == CUSTOM_SCHEME -> {
                        currentUrl = resolveDeepLink(uri)
                        view?.loadUrl(currentUrl)
                        true
                    }
                    uri.host == webBaseUri.host -> false
                    else -> {
                        openExternal(uri)
                        true
                    }
                }
            }

            override fun onReceivedError(
                view: WebView?,
                request: WebResourceRequest?,
                error: WebResourceError?,
            ) {
                super.onReceivedError(view, request, error)
                if (request?.isForMainFrame == true) {
                    showError(error?.description?.toString())
                }
            }

            override fun onReceivedHttpError(
                view: WebView?,
                request: WebResourceRequest?,
                errorResponse: WebResourceResponse?,
            ) {
                super.onReceivedHttpError(view, request, errorResponse)
                if (request?.isForMainFrame == true) {
                    showError(null)
                }
            }
        }

        webView.webChromeClient = object : WebChromeClient() {
            override fun onProgressChanged(view: WebView?, newProgress: Int) {
                super.onProgressChanged(view, newProgress)
                progressBar.progress = newProgress
                progressBar.visibility = if (newProgress >= 100) View.GONE else View.VISIBLE
            }

            override fun onShowFileChooser(
                webView: WebView?,
                filePathCallback: ValueCallback<Array<Uri>>?,
                fileChooserParams: FileChooserParams?,
            ): Boolean {
                this@MainActivity.filePathCallback?.onReceiveValue(null)
                this@MainActivity.filePathCallback = filePathCallback

                val contentIntent = fileChooserParams?.createIntent()
                    ?: Intent(Intent.ACTION_GET_CONTENT).apply {
                        addCategory(Intent.CATEGORY_OPENABLE)
                        type = "*/*"
                    }
                val chooser = Intent(Intent.ACTION_CHOOSER).apply {
                    putExtra(Intent.EXTRA_INTENT, contentIntent)
                    putExtra(Intent.EXTRA_TITLE, getString(R.string.file_chooser_title))
                }
                buildCameraIntent()?.let { (cameraIntent, uri) ->
                    pendingCameraUri = uri
                    chooser.putExtra(Intent.EXTRA_INITIAL_INTENTS, arrayOf(cameraIntent))
                }
                fileChooserLauncher.launch(chooser)
                return true
            }
        }
    }

    /** 戻る操作は WebView の履歴を優先し、履歴が無ければ既定動作に任せる。 */
    private fun configureBackPressed() {
        onBackPressedDispatcher.addCallback(
            this,
            object : OnBackPressedCallback(true) {
                override fun handleOnBackPressed() {
                    if (webView.canGoBack()) {
                        webView.goBack()
                    } else {
                        isEnabled = false
                        onBackPressedDispatcher.onBackPressed()
                    }
                }
            },
        )
    }

    private fun buildCameraIntent(): Pair<Intent, Uri>? {
        val intent = Intent(MediaStore.ACTION_IMAGE_CAPTURE)
        if (intent.resolveActivity(packageManager) == null) return null
        val dir = File(cacheDir, "receipt_captures").apply { mkdirs() }
        val file = File.createTempFile("receipt_", ".jpg", dir)
        val uri = FileProvider.getUriForFile(this, "$packageName.fileprovider", file)
        intent.putExtra(MediaStore.EXTRA_OUTPUT, uri)
        intent.addFlags(Intent.FLAG_GRANT_WRITE_URI_PERMISSION)
        return intent to uri
    }

    private fun openExternal(uri: Uri) {
        try {
            startActivity(Intent(Intent.ACTION_VIEW, uri))
        } catch (e: ActivityNotFoundException) {
            // 開けるアプリが無いリンクは無視する。
        }
    }

    /** etaxagent:// のパスとクエリを、表示先 URL のものに読み替える。 */
    private fun resolveDeepLink(data: Uri): String {
        val segments = mutableListOf<String>()
        data.host?.let { segments.add(it) }
        segments.addAll(data.pathSegments)
        val builder = webBaseUri.buildUpon().path("/" + segments.joinToString("/"))
        data.query?.let { builder.query(it) }
        data.fragment?.let { builder.fragment(it) }
        return builder.build().toString()
    }

    private fun allowedOrigin(): String {
        val builder = StringBuilder()
            .append(webBaseUri.scheme)
            .append("://")
            .append(webBaseUri.host)
        if (webBaseUri.port != -1) {
            builder.append(":").append(webBaseUri.port)
        }
        return builder.toString()
    }

    private fun showError(description: String?) {
        if (!description.isNullOrBlank()) {
            errorMessage.text = description
        }
        errorView.visibility = View.VISIBLE
        progressBar.visibility = View.GONE
        dismissSplash()
    }

    /** スプラッシュは最小表示時間を確保し、フェードでのみ消す。 */
    private fun dismissSplash() {
        if (splashDismissed) return
        splashDismissed = true
        val elapsed = SystemClock.uptimeMillis() - startUptimeMs
        val delay = (SPLASH_MIN_DISPLAY_MS - elapsed).coerceAtLeast(0)
        splashView.postDelayed({
            splashView.animate()
                .alpha(0f)
                .setDuration(SPLASH_FADE_MS)
                .withEndAction { splashView.visibility = View.GONE }
                .start()
        }, delay)
    }

    private fun provideAppInfo(): AppInfo {
        val versionName = try {
            packageManager.getPackageInfo(packageName, 0).versionName ?: "unknown"
        } catch (e: Exception) {
            "unknown"
        }
        return AppInfo(
            appVersion = versionName,
            platform = "android",
            bridgeVersion = BRIDGE_VERSION,
        )
    }

    companion object {
        private const val CUSTOM_SCHEME = "etaxagent"
        private const val SPLASH_MIN_DISPLAY_MS = 600L
        private const val SPLASH_FADE_MS = 340L
        private const val SPLASH_FALLBACK_MS = 10_000L
    }
}
