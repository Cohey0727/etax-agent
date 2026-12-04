/**
 * ocrEngine.ts — OCR エンジンの共通インターフェース（engines）。
 *
 * エンジンは画像を受け取り、読み取ったテキストと信頼度（0〜100）を
 * 返す。呼び出し側（HTTP サーバー）はエンジンの実装を意識しない。
 */

export interface OcrImageInput {
  mimeType: string;
  dataBase64: string;
}

export interface OcrEngineResult {
  /** 読み取ったテキスト（行は \n 区切り）。 */
  text: string;
  /** 読み取りの信頼度（0〜100）。 */
  confidence: number;
}

export interface OcrEngine {
  /** エンジン名（health・応答への表示用）。 */
  readonly name: string;
  recognize(image: OcrImageInput): Promise<OcrEngineResult>;
  /** 起動直後に呼ぶ事前読み込み（任意）。失敗時は例外を投げる。 */
  warmup?(): Promise<void>;
  /** 推論を受け付けられる状態か（任意。未実装のエンジンは常に準備完了とみなす）。 */
  isReady?(): boolean;
  /** 終了時のクリーンアップ（任意）。子プロセスやワーカーを停止する。 */
  shutdown?(): Promise<void> | void;
}
