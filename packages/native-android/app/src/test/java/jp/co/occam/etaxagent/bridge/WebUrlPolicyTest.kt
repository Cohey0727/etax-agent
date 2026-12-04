package jp.co.occam.etaxagent.bridge

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class WebUrlPolicyTest {

    private val baseUrl = "https://etax-agent.occam.co.jp"

    @Test
    fun resolveDeepLinkUrl_preservesEncodedQueryAndFragment() {
        val resolved = resolveDeepLinkUrl(
            baseUrl = baseUrl,
            host = "filing",
            encodedPath = "/2025",
            encodedQuery = "tab=deductions&q=hello%20world",
            encodedFragment = "section-1",
        )
        assertEquals(
            "https://etax-agent.occam.co.jp/filing/2025?tab=deductions&q=hello%20world#section-1",
            resolved,
        )
    }

    @Test
    fun resolveDeepLinkUrl_blocksRawSessionTokenOnAuthCallback() {
        val resolved = resolveDeepLinkUrl(
            baseUrl = baseUrl,
            host = "auth-callback",
            encodedPath = "",
            encodedQuery = "token=secret-session-token",
            encodedFragment = null,
        )
        assertNull(resolved)
    }

    @Test
    fun isSameOriginUrl_requiresMatchingSchemeHostAndPort() {
        assertTrue(isSameOriginUrl("https://etax-agent.occam.co.jp/ledger", baseUrl))
        assertTrue(isSameOriginUrl("https://etax-agent.occam.co.jp:443/ledger", baseUrl))
        assertFalse(isSameOriginUrl("http://etax-agent.occam.co.jp/ledger", baseUrl))
        assertFalse(isSameOriginUrl("https://etax-agent.occam.co.jp:8443/ledger", baseUrl))
        assertFalse(isSameOriginUrl("https://evil.example/ledger", baseUrl))
    }

    @Test
    fun isAllowedExternalScheme_onlyAllowsSafeSchemes() {
        assertTrue(isAllowedExternalScheme("https"))
        assertTrue(isAllowedExternalScheme("http"))
        assertTrue(isAllowedExternalScheme("mailto"))
        assertTrue(isAllowedExternalScheme("tel"))
        assertFalse(isAllowedExternalScheme("intent"))
        assertFalse(isAllowedExternalScheme("file"))
        assertFalse(isAllowedExternalScheme("javascript"))
        assertFalse(isAllowedExternalScheme(null))
    }
}
