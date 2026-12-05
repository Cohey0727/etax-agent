/**
 * preload.ts — web のテスト実行前に1回だけ読み込む共通設定。
 *
 * 画面は API を相対パス（同じオリジン）で呼ぶが、テストにはページの
 * オリジンが無く相対パスのリクエストを作れないため、API の呼び出し先を
 * 固定のオリジンにする（fetch は各テストが差し替える）。
 */
import { client } from "@etax/api-client/client";

client.setConfig({ baseUrl: "http://localhost" });
