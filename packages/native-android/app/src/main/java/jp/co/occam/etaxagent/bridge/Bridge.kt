package jp.co.occam.etaxagent.bridge

/**
 * WebView 内の Web アプリとネイティブ側をつなぐ JS ブリッジの契約。
 * Web 側は window.eTaxNative.call(method, params) で呼び出し、結果は
 * Promise で受け取る。仕様は docs/native-webview-shell.md を参照。
 *
 * このファイルは Android フレームワークに依存しない純粋なロジックのみで
 * 構成し、単体テストで検証できるようにする。JSON の読み書きは
 * WebViewBridge 側のアダプタが担う。
 */

const val BRIDGE_VERSION = 1

/** ブリッジ宛てメッセージの種別。 */
const val BRIDGE_MESSAGE_TYPE = "etax-bridge"

data class BridgeError(
    val code: String,
    val message: String,
) {
    companion object {
        const val NOT_IMPLEMENTED = "NOT_IMPLEMENTED"
        const val UNAVAILABLE = "UNAVAILABLE"
        const val INVALID_REQUEST = "INVALID_REQUEST"
        const val INTERNAL = "INTERNAL"
    }
}

data class AppInfo(
    val appVersion: String,
    val platform: String,
    val bridgeVersion: Int,
) {
    fun toMap(): Map<String, Any?> = mapOf(
        "appVersion" to appVersion,
        "platform" to platform,
        "bridgeVersion" to bridgeVersion,
    )
}

data class BridgeRequest(
    val id: String,
    val method: String,
    val params: Any?,
)

/** ディスパッチ結果。値の JSON 化はアダプタ側で行う。 */
sealed interface BridgeOutcome {
    val id: String

    data class Resolve(
        override val id: String,
        val value: Map<String, Any?>,
    ) : BridgeOutcome

    data class Reject(
        override val id: String,
        val error: BridgeError,
    ) : BridgeOutcome
}

/**
 * メッセージの各フィールドを検証し、ブリッジ宛てなら BridgeRequest を返す。
 * ブリッジ宛てでない・不正な形式の場合は null。
 */
fun parseBridgeRequest(type: String?, id: String?, method: String?, params: Any?): BridgeRequest? {
    if (type != BRIDGE_MESSAGE_TYPE) return null
    if (id.isNullOrEmpty()) return null
    if (method.isNullOrEmpty()) return null
    return BridgeRequest(id = id, method = method, params = params)
}

/** 定義済みだが未実装のメソッド。実装するまでは NOT_IMPLEMENTED を返す。 */
val NOT_IMPLEMENTED_METHODS: Set<String> = setOf(
    "mynumber.getStatus",
    "mynumber.readBasicInfo",
    "notifications.getPermissionStatus",
    "biometrics.authenticate",
)

class BridgeDispatcher(
    private val appInfoProvider: () -> AppInfo,
) {
    fun dispatch(request: BridgeRequest): BridgeOutcome {
        if (request.method == "getAppInfo") {
            return BridgeOutcome.Resolve(request.id, appInfoProvider().toMap())
        }
        if (request.method in NOT_IMPLEMENTED_METHODS) {
            return BridgeOutcome.Reject(
                request.id,
                BridgeError(
                    BridgeError.NOT_IMPLEMENTED,
                    "method is not implemented yet: ${request.method}",
                ),
            )
        }
        return BridgeOutcome.Reject(
            request.id,
            BridgeError(
                BridgeError.INVALID_REQUEST,
                "unknown method: ${request.method}",
            ),
        )
    }
}
