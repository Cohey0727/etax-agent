package jp.co.occam.etaxagent.bridge

/**
 * WebView へドキュメント開始時に注入するスクリプト。window.eTaxNative を
 * 定義する。戻り値の Promise の解決・却下は、ネイティブ側が
 * __eTaxNativeResolve / __eTaxNativeReject を注入して行う。
 *
 * 送信側のトランスポートは、シェルが WebMessageListener（または
 * フォールバックの JavaScript インターフェース）で用意する
 * window.eTaxNativeBridge オブジェクトを使う。
 */
fun buildBridgeInjectedScript(): String = """
(function () {
  if (window.eTaxNative) return true;
  var pending = new Map();
  var seq = 0;
  window.__eTaxNativeResolve = function (id, value) {
    var entry = pending.get(id);
    if (!entry) return;
    pending.delete(id);
    entry.resolve(value);
  };
  window.__eTaxNativeReject = function (id, error) {
    var entry = pending.get(id);
    if (!entry) return;
    pending.delete(id);
    var err = new Error(error && error.message ? error.message : "bridge error");
    err.code = error && error.code ? error.code : "INTERNAL";
    entry.reject(err);
  };
  window.eTaxNative = {
    bridgeVersion: $BRIDGE_VERSION,
    call: function (method, params) {
      return new Promise(function (resolve, reject) {
        if (!window.eTaxNativeBridge) {
          var err = new Error("native bridge is not available");
          err.code = "UNAVAILABLE";
          reject(err);
          return;
        }
        seq += 1;
        var id = "etax-" + seq + "-" + Date.now();
        pending.set(id, { resolve: resolve, reject: reject });
        window.eTaxNativeBridge.postMessage(JSON.stringify({
          type: "etax-bridge",
          id: id,
          method: method,
          params: params === undefined ? null : params
        }));
      });
    }
  };
  return true;
})();
true;
"""
