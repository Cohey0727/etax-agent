package jp.co.occam.etaxagent.bridge

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class BridgeTest {

    private val dispatcher = BridgeDispatcher {
        AppInfo(appVersion = "0.1.0", platform = "android", bridgeVersion = BRIDGE_VERSION)
    }

    @Test
    fun parse_acceptsValidBridgeMessage() {
        val request = parseBridgeRequest("etax-bridge", "etax-1-100", "getAppInfo", null)
        assertEquals("etax-1-100", request?.id)
        assertEquals("getAppInfo", request?.method)
    }

    @Test
    fun parse_rejectsNonBridgeType() {
        assertNull(parseBridgeRequest("other", "id", "getAppInfo", null))
        assertNull(parseBridgeRequest(null, "id", "getAppInfo", null))
    }

    @Test
    fun parse_rejectsEmptyIdOrMethod() {
        assertNull(parseBridgeRequest("etax-bridge", "", "getAppInfo", null))
        assertNull(parseBridgeRequest("etax-bridge", null, "getAppInfo", null))
        assertNull(parseBridgeRequest("etax-bridge", "id", "", null))
        assertNull(parseBridgeRequest("etax-bridge", "id", null, null))
    }

    @Test
    fun dispatch_getAppInfoResolves() {
        val outcome = dispatcher.dispatch(BridgeRequest("id-1", "getAppInfo", null))
        assertTrue(outcome is BridgeOutcome.Resolve)
        val value = (outcome as BridgeOutcome.Resolve).value
        assertEquals("id-1", outcome.id)
        assertEquals("0.1.0", value["appVersion"])
        assertEquals("android", value["platform"])
        assertEquals(BRIDGE_VERSION, value["bridgeVersion"])
    }

    @Test
    fun dispatch_definedMethodsRejectNotImplemented() {
        for (method in NOT_IMPLEMENTED_METHODS) {
            val outcome = dispatcher.dispatch(BridgeRequest("id-2", method, null))
            assertTrue(outcome is BridgeOutcome.Reject)
            assertEquals(BridgeError.NOT_IMPLEMENTED, (outcome as BridgeOutcome.Reject).error.code)
        }
    }

    @Test
    fun dispatch_unknownMethodRejectsInvalidRequest() {
        val outcome = dispatcher.dispatch(BridgeRequest("id-3", "unknown.method", null))
        assertTrue(outcome is BridgeOutcome.Reject)
        assertEquals(BridgeError.INVALID_REQUEST, (outcome as BridgeOutcome.Reject).error.code)
    }
}
