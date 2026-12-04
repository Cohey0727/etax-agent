/// <reference types="vite/client" />

/** ネイティブシェルがドキュメント開始時に注入するブリッジ（ブラウザでは存在しない）。 */
interface ETaxNativeBridge {
  bridgeVersion: number;
  call: (method: string, params?: unknown) => Promise<unknown>;
}

interface Window {
  eTaxNative?: ETaxNativeBridge;
}
