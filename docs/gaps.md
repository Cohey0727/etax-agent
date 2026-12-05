# gaps 台帳（規約・設計への未達）

規約（`CODING_CONVENTIONS*.md`）と設計（`docs/architecture.md`）に
対して、現行実装が未達の項目を正直に記録する台帳。
未達を「対応済み」と見せないためのものであり、解消したら
この台帳から消すのではなく、解消した変更とともに項目を閉じる。

## 契約・生成まわり

### G1. MCP ツールが手書きで、OpenAPI から自動生成されていない

- 状態： MCP ツール 87 件が `packages/server/src/services/mcp/`
  （14 ファイル）で手書き定義されている。ツール名・説明・入力
  スキーマが REST の `createRoute` / Zod スキーマと独立に管理され、
  ツール名の体系も `operationId` と異なる。
- 現在の担保： 契約テスト（`packages/server/test/mcpContract.test.ts`）
  が、全 operationId とツール名の集合対応（対応表・除外リスト・
  MCP のみリストをテスト内に明示）と、対応ペアの入力項目の
  対応（名前変換と明示した別名・例外リストの範囲での一致、
  REST 側の必須入力の存在）を検証している。加えて
  `mcpCoverage.test.ts` 等が一部ツールの振る舞いを検証する。
  入力スキーマの同一性は、OpenAPI が宣言する範囲（パス・
  クエリ・ボディのプロパティ名）までの検証であり、DB 未設定時の
  503 を 400 より先に返す目的でボディを `createRoute` に宣言して
  いない 15 ルート（および生バイト併用の `importCsv`）の引数は
  ツール側の例外リストとして固定している。
- 対応は厳密な 1:1 ではない。内訳（実測）：
  - MCP のみ（対応する operationId がない）： `get_transaction`、
    `list_account_master`、`monthly_breakdown`、
    `search_tax_knowledge` の 4 件。
  - 統合： classify 設定の 4 オペレーションを 2 ツールに統合
    （`services/mcp/mcpMetaTools.ts`）。
  - 非等価対応： `presignUploadFile` ↔ `upload_receipt` は
    署名付き URL 発行と実体アップロードでフローが異なる。
  - MCP 除外の operationId： 全 22 件（認証の入口 14 件・API キー
    管理 5 件・課金 2 件・`getMcpInfo` 1 件。内訳は G13 を参照）。
- 解消条件： OpenAPI 定義から MCP ツールを自動生成する仕組みを
  導入し、手書き定義を置き換える（専用の変更で行う）。

### G2. フロントのクライアント型が手書きで、OpenAPI から生成されていない

- 状態： ワイヤ型は `packages/shared/src/apiWire.ts`（手書きの
  interface 群）が正本になっており、サーバーはこれを参照しない
  ため、Zod スキーマと乖離しても型エラーにならない。
- 解消条件： OpenAPI からの型生成を導入し、`apiWire.ts` を
  生成物へ置き換える（生成ツールの選定を含む専用の変更で行う）。

### G3. OpenAPI 対象外の素ルートがある

- 状態と理由：
  - OAuth の開始／コールバック（`routes/auth.ts`）：ブラウザ
    リダイレクトのフローであり、JSON の契約として表現しない。
  - ファイル実体の PUT（`routes/files.ts`）：バイナリ実体の
    アップロードであり、署名付き URL の受け口。
  - `/mcp`（`routes/mcp.ts`）：JSON-RPC プロトコル自体の受け口
    （ツール定義の正は G1 の解消後は OpenAPI になる）。
  - `GET /openapi.json`（`src/index.ts`）：OpenAPI 定義そのものの
    公開であり、JSON の契約としては表現しない。
- 扱い： 上記は明示的な除外として記録する。新規の素ルートは
  原則追加しない。

### G4. OpenAPI の閲覧 UI がない

- 状態： 公開は `GET /openapi.json` のみ。Swagger UI 等の
  閲覧 UI は未搭載。

### G5. MCP の権限境界（読み書き分離は実装済み、残りは年度の固定と画面の選択 UI）

- 実装済み： API キーが操作範囲スコープ（`read` / `write`）を持つ。
  発行時に指定し（未指定は `write`）、`read` のキーでは書き込みツールを
  一覧にも出さず実行も拒否する。スコープ導入前のキー（`scope` が `null`）は
  範囲未指定として一切の操作を許可しない。同じスコープ境界を REST API
  （`/api/*`）の認証ミドルウェアでも適用し、REST 経由の迂回を防いでいる。
  ツールの読み書き分類は `services/mcp/mcpAccess.ts` に全件明示し、
  契約テスト（`test/mcpScope.test.ts`）で漏れを検出する。テナント分離は
  従来どおり API と共有（対象の事業者＝キーの所有者）。
- 残り： 対象年度をキーに固定する指定は未実装（年度はツール
  引数ごとに指定する現行方式）。設定画面でスコープを選ぶ UI も
  未実装（発行 API では指定可能）。
- 解消条件： 年度の固定が要るかを含め、残りの扱いを判断して
  本項目を閉じる。

## 機械化の段階導入

### G6. bun fmt の全量整形が未実施

- 状態： format check は gate で警告扱い。`bun fmt --check` の
  対象は 980 ファイル（2026-12-05 実測。数え方の定義：
  リポジトリ内の `.ts` / `.tsx` / `.js` ファイルから
  `node_modules`・`dist`・`.prettierignore` で除外される
  `packages/native`・`packages/native-android`・`bun.lock` を除いたもの。`.json` を
  含めると 997 ファイル、うち未整形 372 ファイル）。
- 補足： フォーマッタは `bun fmt` に移行済み。Prettier 本体の
  依存は外し、整形設定（`package.json` の `prettier` キーと
  `.prettierignore`）は `bun fmt` が読む形で残している。
  移行時に、整形済みファイルの判定が移行前後で変わらないことを
  確認した。
- 解消条件： 専用の整形変更で全量を整形し、gate を error 化する。

### G7. ESLint の warn ルール（既存違反）

2026-12-05 実測の件数。解消は対象ルールごとの専用の変更で行い、
解消後に error 化する（共通規約「段階導入の状態」）。
`@typescript-eslint/no-explicit-any`・`@typescript-eslint/consistent-type-imports`・
`preserve-caught-error`・`no-useless-assignment`・`react-hooks/immutability` は
既存違反を解消し `error` 化済み。

| ルール                            | 件数 | 内容                                       |
| --------------------------------- | ---- | ------------------------------------------ |
| `react-hooks/set-state-in-effect` | 11   | effect 内の同期 setState（設計是正が必要） |

### G8. default export 禁止の機械化（解消済み）

- 状態： 解消（2026-12-02）。共通規約に例外形態（routes の
  `export default app`、サーバー入口の Bun 起動形式、ツール設定
  ファイル）を明記し、ESLint のローカルルール
  `local/no-default-export` で error 化した（例外形態は設定側の
  対象外指定で表現）。import 系プラグインは導入していない：
  検出は ExportDefaultDeclaration の有無だけで足り、依存を増やす
  理由がないため。あわせて機械化の次段として `max-lines`
  （コンポーネント 300 行）、フォルダ経由 import 制限
  （`no-restricted-imports`）、年度リテラル分岐の検出
  （`local/no-year-literal-branch`）を error で導入し、残っていた
  フォルダ内部への直接 import 5 件をフォルダ経由に是正した。
  機械化の状態は共通規約の「段階導入の状態」表にも記録した。

## ツールチェーンの例外（すべて Bun で統一、への例外）

| 項目                                          | 理由                                                                                                                                                                                                                                |
| --------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Lint は ESLint                                | Bun 標準に Lint の等価物がないため。共有 flat config（`eslint.config.ts`）で機械化する                                                                                                                                              |
| web のビルド／開発サーバーは Vite             | プラグイン機構（vanilla-extract・React）とブラウザ向け配信が必要で、Bun 標準の範囲外のため                                                                                                                                          |
| TypeScript は 6 系に固定                      | typescript-eslint が TypeScript 7 系に未対応（7.0.2 では lint が起動しない）。型チェック（`bun check`）の結果が同一であることを確認済み。対応後に再移行する。`typescript` パッケージ自体は typescript-eslint の peer として保持する |
| ESLint は 9 系に固定                          | 利用プラグイン（eslint-plugin-react 等）が ESLint 10 系に未対応。対応後に再移行する                                                                                                                                                 |
| `scripts/provision-garage.sh`                 | 既存のシェルスクリプト。TypeScript 化は今後の変更で行う                                                                                                                                                                             |
| `packages/web/public/sw.js`                   | Service Worker の静的アセット（素の JavaScript）。配信形態上そのまま置いている                                                                                                                                                      |
| `packages/native` / `packages/native-android` | 別ツールチェーン（React Native / Kotlin・Gradle）。native は撤去予定                                                                                                                                                                |
| Stripe は公式 SDK でなく生 fetch（`gateways/stripeGateway.ts`） | 決済まわりの利用範囲が Checkout セッション作成・署名検証などに限られ、fetch で完結しているための意図的な逸脱。G17 で移行しない判断を確定した |
| Resend は公式 SDK でなく生 fetch（`gateways/mailGateway.ts`） | メール送信 1 エンドポイントのみの利用で、fetch で完結しているための意図的な逸脱。G17 で移行しない判断を確定した |
| OCR コンテナ内の Python（PaddleOCR ワーカー） | 日本語領収書の項目抽出精度が、TS で完結する選択肢をベンチマークで大きく上回ったため。Python は OCR コンテナの中だけに閉じ、backend とは HTTP、TS とは JSON Lines で疎結合にする。詳細は G20 |

## テスト・CI

### G9. 環境依存の既存テストと CI 未連携項目

2026-12-05 実測：

- PDF 生成テスト（`businessStart.test.ts` の様式 PDF 2 件、
  `mcpCoverage.test.ts` の様式・請求書 PDF を含む 2 件）：
  様式 PDF と日本語フォントが `packages/server/data` に無い
  ローカル環境では生成に失敗する。CI では IPAexゴシックを
  キャッシュ付きで配置して `ETAX_FONT_PATH` で指すため通過する。
  `formPdfFitting.test.ts`・`ledgerPdf.test.ts`・`invoices.test.ts` の
  フォント依存 7 件は、ローカルの未配置環境では明示スキップ（`skip`）になり、
  CI または `ETAX_FONT_PATH` 指定時にフォントを読めない場合は失敗する。
- `outboundSafety.test.ts` 1 件：外部ホスト名の DNS 解決結果に
  依存し、ネットワークが仲介される環境では想定どおりにならない。
- `authRateLimit.test.ts` の間欠タイムアウトは、パスワード検証を伴う
  連続試行テストに 30 秒タイムアウトを設定して解消済み。
- `packages/native-android` には Gradle Wrapper（`gradlew`）が未配置のため、
  Kotlin ユニットテスト（`WebUrlPolicyTest` 等）は CI 未連携。

### G10. changesets / ADR が未導入

- 状態： リリースノートの台帳（changesets 等）と ADR の置き場は
  まだない。年度パラメータ変更のような小さな変更の履歴は
  コミットログのみ。
- 解消条件： 運用が定まった段階で置き場と発動条件を規約化する。

### G11. エージェントの振る舞いの eval がない

- 状態： 製品側のテスト（契約テスト・計算テスト）はあるが、
  「エージェントがタスクを正しく完了したか」を採点する
  ゴールデンタスク集は未整備。

## 2026-12-02 規約レビューで新規起票した項目

### G12. XTX 検証の外部ランタイム依存（解消済み）

- 状態： XTX の XSD 検証が外部プロセス（python3 + lxml）を
  本番経路で常時 spawn しており、ツールチェーン統一
  （Bun + TypeScript のみ）への例外になっていた。
- 解消： 検証エンジンを libxml2-wasm（プロセス内・同期的）へ置換し、
  外部スクリプトと Dockerfile の python 導入を削除して全テストコーパスで
  検証済み。この項目は閉じる。

### G13. operationId のない createRoute がある（解消済み）

- 状態： createRoute 105 件のうち 20 件に operationId が
  なかった（認証 17 件・課金 3 件）。
- 解消： 全 createRoute に operationId を付けた（重複なし）。
  MCP で提供しない operationId の除外リストは次のとおりで、
  これ以外は全て MCP ツールとして提供する。
  - 認証の入口系（`authRegister`、`authLogin`、`authLogout`、
    `authMe`、`authAnonymous`、`authLinkAccount`、`authConfig`、
    `authVerifyEmail`、
    `authMagicLinkRequest`、`authMagicLinkConsume`、
    `authTotpSetup`、`authTotpEnable`、`authTotpDisable`、
    `authLoginTotp`）： セッションの確立と本人の操作のための
    入口であり、API キー認証の MCP から呼ぶ対象ではない。
  - API キー管理（`authCreateApiKey`、`authClaimInitialApiKey`、
    `authDismissInitialApiKey`、`authListApiKeys`、`authRevokeApiKey`）：
    キーの発行・失効は
    権限昇格にあたるため、意図的に MCP ツール化しない。
  - 課金（`createBillingCheckout`、`stripeWebhook`）：
    Checkout はブラウザ遷移の開始、Webhook は Stripe からの
    受け口であり、どちらも MCP の対象ではない。
  - `getMcpInfo`： MCP 自体の案内であり、ツール化しない。
  この項目は閉じる。

### G14. 敵対的 sweep の未被覆の計算エントリがある（解消済み）

- 状態： 本則消費税 `computeConsumptionReturn`、簡易課税
  `computeSimplifiedConsumptionReturn` / `deemedRate`、所得税申告
  `computeIncomeTaxFiling`、請求書計算 `computeInvoiceTotals`、
  taxcalc 中核群などに敵対的入力の sweep がなかった。簡易課税は
  型外の課税区分で `deemedRate` が `undefined` になり NaN 化
  しうる構造を含んでいた。
- 解消： `packages/shared/test/adversarialSweep.test.ts` に
  計算エントリごとの sweep を追加した。あわせて実装側の防御を
  入れた： `deemedRate` と簡易課税の定義外区分キーは例外、
  消費税3方式と taxcalc の `consumptionTax`・請求書計算は
  非有限の金額を例外（`assertFiniteAmount`）、未知の事業区分・
  特例率の範囲外・未知の端数処理も例外。未定義年度の例外は
  既存の `taxParametersFor` の振る舞いを sweep で固定した。
  この項目は閉じる。

### G15. 300 行を超えるコンポーネントが 3 件ある

- 状態： 解消（2026-12-02）。AppPage はフック 3 件
  （useInitialApiKeySetup / useDeductionsSnapshot / useUrlRouting）を
  分離して 294 行、ReceiptLibraryPanel はヘルパー分離と
  FilterDraft の数値化（amountMin / amountMax を number | null へ、
  FE 規約 §2-4 の「数値は常に number」にも適合）で 275 行、
  TaxpayerPanel は貸借チェックの分離で 291 行。いずれも 300 行以内。
  機械化（max-lines）は G18 とは別に ESLint 導入で担保する
  （機械化の記録を参照）。

### G16. Dockerfile の Bun バージョンが 1.4.4 のまま（解消済み）

- 状態： `Dockerfile` の builder / runtime とも `oven/bun:1.4.4`
  で、packageManager / engines / CI の 1.4.5 とずれていた。
- 解消： Dockerfile を `oven/bun:1.4.5` にそろえた。イメージ
  タグの実在は確認済み。コンテナビルドの実走はデプロイ時
  （M4 の compose ビルド）で確認する。この項目は閉じる。

### G17. Stripe / Resend の公式 SDK への移行判断が未了（判断済み・現行を正とする）

- 状態： 両 gateway とも公式 SDK を使わず生 fetch で実装して
  いる（例外表に記録済み）。
- 判断（2026-12-02）： 移行せず、生 fetch＋zod 検証の現行実装を
  正とする。理由：
  - 利用範囲が最小（Stripe は Checkout セッション作成の POST
    1件＋Webhook 署名検証、Resend は送信 POST 1件）で、応答は
    既に gateway 境界で zod 検証している（規約の代替順序の
    最終形に一致）。
  - 既存テストは fetch 境界でリクエスト形成・応答検証・署名
    検証（改ざん・期限切れ・別秘密鍵）を直接検証している。
    公式 SDK は HTTP を独自クライアントの背後に隠すため、
    同じ検証を保ったまま移行できず、移行すると署名検証の
    テストを SDK のテスト支援に置き換える必要があり、
    セキュリティ上重要な経路の担保が移行中むしろ弱くなる。
  - 署名検証は timing-safe 比較・許容時刻・数値でない
    タイムスタンプの排除まで含めて直接テスト済みの小さな
    実装であり、SDK の constructEvent に替える機能的利得がない。
  - 実行環境は Bun のみで、Node 向け SDK は決済経路に
    未検証の依存面を増やす。
  この項目は閉じる。将来、利用 API が増えたら再判断する。

### G18. FE の flex 直書きの残件（段階導入中）

- 状態： 段階導入中（2026-12-05 実測で `display: "flex"` が 63 件、`inline-flex` を
  含めると 77 件、Row / Col 自身を除く）。共通部品（AppTemplate / Modal /
  Drawer）と主要パネル（設定・ダッシュボード・チャット・台帳の一部）は
  Row / Col 化済み（`McpSetupOverlay.css.ts` には 9 件残存）。手書きチップは
  Badge 化済み
  （MultiSelectFilter の選択中チップ、AgentChatPanel の添付チップ。
  LedgerPanel の FilterChip は入力コントロールを含む複合部品で
  Badge（span）化すると固定高レイアウトが崩れるため対象外）。
- 残件の内訳と理由：
  - fieldLabel 型 10 件（申告系パネル各 1 件）： flex アイテム
    （flex: 0 0 210px）自身の内部中央寄せで、兄弟レイアウトではない。
    使用箇所 31 箇所の div を Row に置換する一括変更として残す。
  - itemLabel 型 3 件（FilingStatusToggle / FilingStatusPanel /
    SetupChecklistPanel）： Text（span）内のアイコン＋ラベルの
    微小レイアウトで、span の中に div を入れられない。
  - アイコン中央寄せ・ボタン内部 12 件（Button 2、
    PasswordField / FormField のアイコンホルダー、AuthSentNotice、
    WorkflowSteps、LoginBrandPanel、FixedAssetPanel、
    LedgerPanel の chipRemove 等）： 単一アイコンの中央寄せか
    button 要素内部で、Row / Col の div を子にできない箇所を含む。
  - gap が xs（4px）の折返しリスト 3 件（AgentChatPanel の
    attachmentList / bubbleAttachments、LedgerPanel の
    filterBare）： Row / Col の gap トークンに xs が無く、
    変換すると間隔が 8px に変わる。トークン拡張の判断待ち。
  - DashboardSkeleton 7 件： 実レイアウトのピクセル再現が目的の
    スケルトンで、Row / Col の 640px 折返し等の振る舞いが混入
    すると再現が崩れるため保留。
  - その他： CashFlowPanel のグラフ内部 2 件（flex-end の棒
    グラフ）、LoginPage の root 1 件（900px で方向切替）、
    LoginFormPanel の root 1 件（section 要素）、InvoicePanel の
    checkLabel・MultiSelectFilter の optionRow（label 要素）、
    LedgerPanel の検索アイコン配置・menuItem、AgentChatPanel の
    残り（chatLog 等のスクロール領域）。

### G19. フォルダ経由 import の例外（履歴の変換関数）

- 状態： 例外を恒常化（2026-12-02）。`submissionHistoryFields.ts` と
  `transactionHistoryFields.ts` は、HistoryTimeline の変換関数
  （`historyChanges`）をフォルダの index 経由でなくファイルから
  直接 import する。index 経由だとコンポーネントと .css.ts まで
  読み込まれ、vanilla-extract のファイルスコープが無い bun test で
  評価時に例外になり、テストファイルごと失敗する（2026-12-02 に
  フォルダ経由へ機械的に寄せた結果、実際に失敗した）。
  eslint.config.ts にこの 2 ファイルへの例外を明記している。
- 解消条件： 変換関数のような純粋ロジックを .css.ts と切り離して
  import できる構成（例： ロジック専用の供給口）に移せた時点で
  例外を外す。

## 2026-12-04 の起票

### G20. OCR コンテナ内の Python ランタイム（PaddleOCR）

- 状態： `packages/ocr` の推論ワーカー（`worker/paddle_worker.py`）だけが
  Python（paddlepaddle / paddleocr）で動く。ツールチェーン統一
  （Bun + TypeScript のみ）への例外。本番では OCR サービスを別
  コンテナで起動し、backend が内部ネットワーク経由の HTTP で呼ぶ。
- 理由（ベンチマーク）： 日本語領収書の合成データ 13 件（生成画像＋
  正解ラベル、実 OCR を同一の決定的抽出器で採点）で、項目抽出の
  正解率が PP-OCRv6 small（PaddleOCR）= 日付 100%・金額 100%・
  支払先 100%（文字誤り率 0.128、ピークメモリ約 960MB）に対し、
  tesseract.js（TS で完結）= 85%・92%・85%（同 0.176）、
  RapidOCR の日本語モデル（ONNX）= 100%・8%・62%（同 0.164、
  ¥ 記号の誤読で金額が崩れた）、EasyOCR = 62%・8%・69%。
  TS/Bun で完結する選択肢では金額抽出が実用に届かなかった。
  速度は計測環境（共有 vCPU の開発 VM）で PP-OCRv6 small が
  約 6.8 秒/枚、tesseract.js が約 0.3 秒/枚。本番（4 vCPU）では
  前者はより速くなる見込みで、実測はデプロイ時に確認する。
- 現在の担保： Python は OCR コンテナの中だけに閉じ、HTTP の
  受け口・エンジン差し替え・候補抽出はすべて TypeScript 側が担う。
  ワーカーや OCR サービスが落ちた場合、backend は「抽出なし」で
  手動確認フローへフォールバックする。OCR パッケージの自動テストは
  TS 側（tesseract エンジン）で担保し、PaddleOCR の実走は
  `OCR_TEST_PADDLE=1` の任意テストと本番実測で確認する。
- 解消条件： TS/Bun で動く OCR（ONNX ランタイム等）が同等の項目
  抽出精度に達したら、ワーカーを置き換えて例外を外す。

### G21. フロントエンド規約の既存未達（モーダル/ドロワー API・レスポンシブ基準・スタイル結合・定数命名）

- 状態： `CODING_CONVENTIONS.md` と現行 `packages/web` の間に以下の構造的な差分がある。
  - モーダル／ドロワーの開閉方式： 規約は `modal.open(...)` 型の命令的制御（`open` props を置かない）を想定しているが、現行は `Modal`（呼び出し元の条件描画）と `Drawer`（`open` prop 付き）で運用している。
  - レスポンシブ基準： 規約はモバイルファースト（`min-width`）だが、`AppTemplate`・`LoginPage`・`McpSetupOverlay` 等で `(max-width: 900px)` / `(max-width: 640px)` のデスクトップ基準クエリが残っている。
  - `className` 結合と定数命名： 一部コンポーネントで `clsx` の代わりにテンプレートリテラル結合が使われており、また設定オブジェクト等に `UPPER_SNAKE_CASE` 命名が残っている。
- 解消条件： それぞれの対象領域ごとに一括移行するか、規約側を現行方針へ整合させて閉じる。

### G22. WebView シェルの外部 OAuth（Google / GitHub）引き継ぎが未実装

- 状態： `packages/native-android/` および `packages/native/` の WebView シェルでは、外部ホスト（Google / GitHub の認証画面）は OS の標準ブラウザへ遷移する仕様のため、OAuth 完了後のセッション Cookie が WebView に引き継がれない。また、`etaxagent://auth-callback?token=...` のような生セッショントークンを GET URL に載せる引き継ぎは URL ログ漏洩リスクがあるため、シェル側で遮断している。
- 解消条件： Chrome Custom Tabs / `ASWebAuthenticationSession` と、短命・使い捨ての認可コード（POST でセッション Cookie に交換）による引き継ぎ方式を設計・実装する（`docs/native-webview-shell.md` 移行手順 1）。

### G23. 単一プロセス前提の状態保持と一覧 API のページネーション未導入

- 状態：
  - 単一プロセス／ローカル FS 依存： レート制限（`lib/rateLimit.ts`）・ログインチャレンジ（`lib/loginChallenge.ts`）はプロセス内メモリに保持し、科目判定の学習履歴（`classification-history.json`）・freee 試算表実績（`freee-trial-balance.json`）および SystemOne／プロンプト／正規表現ルールの設定ファイルはローカルデータディレクトリに置いているため、現時点ではアプリサーバーの水平マルチレプリカ構成には対応していない（単一インスタンス運用前提）。
  - 一覧 API の全件返却： `GET /api/transactions`・`GET /api/receipts`・`GET /api/invoices`・`GET /api/fixed-assets` はサーバー側ページネーションを持たず、フロントエンド側でページ分割している。また `stripe_webhook_events` の定期 TTL 削除および `receipts.extracted`（JSONB）向け式インデックスは未整備。
- 解消条件： マルチレプリカ運用や大規模テナント対応が必要になった段階で、共有ストア（PostgreSQL / Redis 等）への移行とサーバー側カーソルページネーションを導入する。

### G24. デプロイ・コンテナ依存の厳格固定（SSH ホスト鍵・ベースイメージダイジェスト・Python 間接依存）

- 状態：
  - `.github/workflows/deploy.yml` は `secrets.DEPLOY_KNOWN_HOSTS` 設定時に `StrictHostKeyChecking=yes` で検証するが、既存環境移行のため未設定時は警告付きで `accept-new` にフォールバックする。
  - `Dockerfile`・`packages/ocr/Dockerfile` の `oven/bun:1.4.5` と `.github/workflows/ci.yml` の `postgres:19` はタグ固定のみで `@sha256:` ダイジェスト固定が未実施。
  - `packages/ocr/Dockerfile` の Python 依存はトップレベル（`paddlepaddle==3.3.1`・`paddleocr==3.8.0`）のみ固定しており、`requirements.txt` による間接依存（`numpy`・`pillow` 等）の全量ピン留めは未実施。
- 解消条件： 本番環境に `DEPLOY_KNOWN_HOSTS` を登録してフォールバックを削除し、ベースイメージのダイジェスト固定と `packages/ocr/requirements.txt` のロックを導入する。

### G25. `noUncheckedIndexedAccess` の段階導入（`server` / `web`）

- 状態： 配列・辞書インデックス参照の `undefined` 漏れをコンパイル時に防ぐ `noUncheckedIndexedAccess: true` は、`packages/shared`・`packages/cli`・`packages/ocr`・`tsconfig.scripts.json` で有効化済み。一方、`packages/server`（201 件）と `packages/web`（36 件）は既存の配列・辞書参照の是正が必要なため未有効（2026-12-05 実測）。
- 解消条件： `packages/web`・`packages/server` の既存インデックス参照に境界チェックを補い、`tsconfig.base.json` へ引き上げて全パッケージで有効化する。
