package jp.co.occam.etaxagent.bridge

import java.net.URI

private val ALLOWED_EXTERNAL_SCHEMES = setOf("https", "http", "mailto", "tel")

private fun effectivePort(uri: URI): Int {
    if (uri.port != -1) return uri.port
    return when (uri.scheme?.lowercase()) {
        "https" -> 443
        "http" -> 80
        else -> -1
    }
}

/** 2つの URL が同じオリジン（scheme・host・port）に属するかを判定する。 */
fun isSameOriginUrl(candidateUrl: String, baseUrl: String): Boolean {
    val candidate = try {
        URI(candidateUrl)
    } catch (_: Exception) {
        return false
    }
    val base = try {
        URI(baseUrl)
    } catch (_: Exception) {
        return false
    }
    val candidateScheme = candidate.scheme?.lowercase() ?: return false
    val baseScheme = base.scheme?.lowercase() ?: return false
    val candidateHost = candidate.host?.lowercase() ?: return false
    val baseHost = base.host?.lowercase() ?: return false
    return candidateScheme == baseScheme &&
        candidateHost == baseHost &&
        effectivePort(candidate) == effectivePort(base)
}

/** 外部アプリへ渡してよい URI スキームかを判定する。 */
fun isAllowedExternalScheme(scheme: String?): Boolean =
    scheme != null && ALLOWED_EXTERNAL_SCHEMES.contains(scheme.lowercase())

/**
 * etaxagent:// のパス・エンコード済みクエリ・フラグメントを Web アプリ URL へ読み替える。
 * クエリ文字列の二重エンコードを避けるため rawQuery / rawFragment をそのまま引き継ぐ。
 * auth-callback に生トークン（token=...）が含まれる場合は Web 側 GET URL への漏洩を防ぐため無視する。
 */
fun resolveDeepLinkUrl(
    baseUrl: String,
    host: String?,
    encodedPath: String?,
    encodedQuery: String?,
    encodedFragment: String?,
): String? {
    val base = try {
        URI(baseUrl)
    } catch (_: Exception) {
        return null
    }
    val segments = mutableListOf<String>()
    if (!host.isNullOrEmpty()) {
        segments.add(host)
    }
    if (!encodedPath.isNullOrEmpty()) {
        encodedPath.split("/").filter { it.isNotEmpty() }.forEach { segments.add(it) }
    }
    val normalizedPath = "/" + segments.joinToString("/")
    // セッショントークンを含む auth-callback を Web 側の GET URL へ流さない。
    if (normalizedPath == "/auth-callback" && hasQueryParam(encodedQuery, "token")) {
        return null
    }
    val origin = buildString {
        append(base.scheme)
        append("://")
        append(base.host)
        if (base.port != -1) {
            append(":").append(base.port)
        }
    }
    return buildString {
        append(origin)
        append(normalizedPath)
        if (!encodedQuery.isNullOrEmpty()) {
            append("?").append(encodedQuery)
        }
        if (!encodedFragment.isNullOrEmpty()) {
            append("#").append(encodedFragment)
        }
    }
}

private fun hasQueryParam(encodedQuery: String?, name: String): Boolean {
    if (encodedQuery.isNullOrEmpty()) return false
    return encodedQuery.split("&").any { pair ->
        val key = pair.substringBefore("=")
        key == name
    }
}
