# スキル： 年度別の税務パラメータを追加する

新しい年度の税務パラメータ（税率・控除額・上限等）を追加するときの
手順。ルール自体は `packages/shared/AGENTS.md` が正であり、
本スキルは手順だけを示す。

## 手順

1. **パラメータを定数として追加する**
   - `packages/shared/src/taxParameters.ts` の `taxParametersByYear` に新しい対象年の
     エントリを追加し、`taxParametersFor(year)` で引ける形にする。
   - 年度による if / switch 分岐は書かない。未定義の年は例外になる形を保つ。
   - 値の根拠（法令・様式の定義）を確認してから入れる。
     推測で補わない。
2. **計算側・XTX 様式の確認**
   - 新対象年のパラメータで計算エントリがそのまま動くことを確認する。
     年専用の分岐が必要に見えたら、まずパラメータの形で
     表現できないかを検討する。
   - e-Tax 様式（VR・XSD）が公開された年分は、`packages/shared/src/xtx.ts` の
     `yearVersions` と `packages/shared/assets/etax-xsd/` への同梱もあわせて更新する。
3. **テストを追加する**
   - 新対象年の代表ケース（境界値を含む）を `packages/shared/test/` に足す。
   - 敵対的入力の sweep（`packages/shared/test/adversarialSweep.test.ts`）に
     新対象年が含まれることを確認する（未定義の年・不正な日付／金額で
     説明可能なエラーになること）。
4. **波及先を揃える**
   - 対象年を扱う API スキーマ・CLI・画面が新対象年を選択肢として扱えるか確認する
     （対象年リストを固定で持っている場所がないか探す）。
5. **検証する**
   - `bun run gate` を実行し、exit code で判定する。
