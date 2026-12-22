# CLI を外した VSCode 拡張と、文書枠・余白の分離の検討

- 日付: 2026-12-19
- 対象: テンプレート 4.0.0-beta3（`c5cd677`）
- 位置づけ: 作り直しの方針を決めた検討書で、その記録。実装ステップ（§11）の 1〜6 は済んだ（2026-12-19）。
  §3・§10 の `cli/`・`ddq-release`・旧ワークフローなどは旧リポジトリにあるもので、このリポジトリには無い。
  いまの作りの正は、コードと AGENTS.md・DEVELOPMENT.md・利用マニュアル（`docs/manual/`）。この文書と食い違えばそちらに従う
- 経緯: 2026-12-12〜12-19 の相談で、ddq CLI が担っている処理を洗い出し（§3）、Marketplace での配布を前提に方針を決めた。mermaid の描き方は試作で比べた（§5.4。ブランチ `poc/webview-mermaid`）

---

## 1. 結論

| 観点 | 方針 |
|---|---|
| 形態 | **ddq CLI を外し、純粋な VSCode 拡張にする**。Marketplace に置く。テンプレート（Quarto 拡張のファイル一式と雛形）は拡張に同梱する |
| 図 | **PlantUML は外す**。mermaid は**独自の描画を維持**し、CLI の代わりに**拡張の Webview** で SVG にする。Lua フィルタは描かずに、キャッシュの SVG を読むだけにする |
| 様式 | **文書枠・余白を「ページ様式」として切り出し**、利用者が差し替えられるようにする。既定は枠の無い汎用の様式。いまの会社様式は別に配る |
| 見送り | 改訂履歴（`ddq rev`）とラベル付け（`ddq tag`）。検討中の機能で、今回の構成には入れない |
| 失うもの | CI・コマンドラインからの発行（PDF・配布 HTML の mermaid は拡張からしか描けない）、ブラウザの無い環境での描画（merman の代替） |
| 最大のリスク | (1) 利用マニュアル等をリリース CI で PDF にする手段（§9 U1）(2) Marketplace の自動更新で、拡張と執筆フォルダの機構の版がずれる（§7）(3) 日本語を含む sequence 図の行の高さが今の PDF と変わる（§5.4） |

---

## 2. 決定事項

| # | 論点 | 決定 | 理由 |
|---|---|---|---|
| D1 | CLI | 外す。拡張だけで作成・発行する | CLI の配布（VSIX への同梱・単体 ZIP）が面倒。社内では VSIX 単体の配布も難しくなりそうで、Marketplace に置きたい。CLI を作り込むほど Quarto 2 への対応が重くなる懸念がある |
| D2 | 配布経路 | Marketplace に置く | `ddq-template-study.md` Q13（ローカル VSIX 主体）を改める |
| D3 | 改訂履歴・ラベル付け | 今回は見送る | 検討中の機能。CLI の約半分（Rust 約 4,800 行）を占め、拡張へ移すと移植になる |
| D4 | PlantUML | 外す | Java と描画サーバが要り、構成を簡素にする目的に合わない |
| D5 | mermaid | 独自の描画を維持する（Quarto 標準の `{mermaid}` に戻さない） | §5.1 |
| D6 | mermaid の描き方 | VSCode の Webview で描く（Edge を CDP で起動する経路は移さない） | §5.4 の試作。外部のブラウザもプロセスの後始末も要らず、速さも同程度 |
| D7 | 文書枠・余白 | 様式として切り出し、利用者が差し替えられるようにする | 独自色が特に強い部分。文書構造の仕組み（見出し・表・IPO・採番）は本体に残す |

---

## 3. CLI がいま担っていること

4.0.0-beta3 の `cli/src`（Rust 約 9,600 行）の内訳と、外したあとの行き先。

| 機能 | 規模（目安） | 内容 | 行き先 |
|---|---|---|---|
| 改訂履歴・ラベル付け（`rev` / `tag`、`doc/`） | 約 4,800 行 | 論理文書の組み立て、見出し・表・図の抽出、Git の旧版とのラベル単位の差分、`revisions/*.yml` と `history.qmd` | **見送り**（D3） |
| mermaid（`mermaid/`、`diagrams`、`identity`） | 約 1,300 行 | Edge / Chrome を CDP で操作、merman の代替、文書全体の一括描画、フォントの指紋 | **拡張の Webview**（§5） |
| PlantUML（`plantuml/`、`job.rs`） | 約 1,500 行 | Java と jar の探索、PicoWeb の起動・停止、Job Object | **削除**（D4） |
| 機構の版の管理（`init` / `add` / `update` / `setup`、`assets.rs`） | 約 770 行 | 雛形を置く、機構ファイル 11 個の上書き、版と中身の照合（不一致は終了コード 3） | **拡張**（§7） |
| 発行の包み（`pdf` / `html`、`quarto.rs`、`writing_folder.rs`） | 約 450 行 | パスの検査、環境変数の付与、`quarto render --to ddq-typst/ddq-html`、`design-doc.pdf` の取り出し | **拡張**（§4） |
| 安全な置き換え（`replace.rs`） | 約 760 行 | 一時ファイルからの付け替え、同時編集の検知 | 主に改訂履歴の書き戻し用。残る用途（機構ファイル・PDF）は普通の書き込みで足りる |

執筆者のプレビュー（`quarto preview`）は、いまも CLI に依存していない（mermaid は Quarto 同梱のランタイムでブラウザ上に描く）。

---

## 4. 構成

```text
VSCode 拡張（Marketplace）
├── テンプレート一式を同梱（template/ の機構ファイル・雛形・既定のページ様式・mermaid.min.js）
├── 作成      … 雛形と機構ファイルを置く（いまの init / add）
├── 機構の更新 … _extensions/ddq/ を同梱の版に上書きする（いまの update）
├── 発行      … ① 文書の mermaid を Webview で SVG にし diagrams/ にキャッシュ
│               ② quarto render --to ddq-typst / ddq-html を子プロセスで実行
│               ③ PDF を design-doc.pdf として取り出す
└── 表エディタ … いまのまま（CLI に依存していない）

執筆フォルダ（doc リポジトリにコミット）
└── _extensions/ddq/ … Quarto 拡張（Lua フィルタ・Typst テンプレート・CSS・後処理）
```

- 発行時に拡張が渡す環境変数は `MERMAID_SVG=1`（配布 HTML）と `DDQ_RENDER_OUTPUTS`（`postprocess-html.js` が成果物の一覧を書く先）。`DDQ_BIN` と `DDQ_PLANTUML_SERVER` は無くなる
- 機構ファイルを doc リポジトリにコミットする形は変えない。執筆者の拡張の版が違っても、コミットされた機構でプレビューできる
- Quarto 拡張の標準の手段（Lua フィルタ・テンプレート部品・`_extension.yml`・post-render）に仕組みを寄せる。Quarto 2 は 1 系と完全な互換ではないと明言されていて、移行ガイドはまだ無い（2026-12 時点）。互換の確認は §8 V7

---

## 5. mermaid の描画（Webview）

### 5.1 独自に描いている理由（D5）

| 理由 | 内容 |
|---|---|
| PDF の図をベクターにする | Quarto 標準の `{mermaid}` は Typst 出力で PNG にする |
| Typst で文字が消えない SVG にする | HTML ラベル（`foreignObject`）は Typst で描かれない。`mermaid-config.json` の `htmlLabels: false` が要る |
| mermaid の版を固定する | Quarto 同梱の 11.12 は ER のリレーション名・mindmap のラベル・subgraph 内の `direction` で描画が違う（`cli/DESIGN.md` §9）。Quarto 1.11.9 の同梱もまだ 11.12.0。`template/vendor/mermaid.min.js`（11.16.1）を使う |
| 図の大きさ | 小さな図を本文幅まで引き伸ばさない、縦長の図を枠に収める（`design-doc.lua` の `fig_width`） |

### 5.2 流れ

1. 発行のコマンドで、拡張が執筆フォルダの `.qmd` / `.md` から ` ```mermaid ` フェンスを集める
2. キャッシュ（`diagrams/mmd-<キー>.svg`）に無い図だけを、Webview で 1 図ずつ描いて書く
3. `quarto render` を実行する。フィルタはキャッシュの SVG を画像として置く

- 集める範囲は、いまの `ddq` の一括描画（`cli/src/mermaid/prerender.rs`）のような「`chapters:` から include をたどった文書順」でなくてよい。執筆フォルダ配下を全部走査し、使われない図を余分に描いても結果は変わらない（`_book` `.quarto` `_freeze` `node_modules` `.git` は除く）
- キーはフィルタの `cache_key` と一致させる: `sha1(版 \n\0\n "mermaid" \n\0\n "auto" \n\0\n 設定（LF にそろえる） \n\0\n 図)` の先頭 16 桁。図は Pandoc が CodeBlock に渡すもの（フェンスの内側の行を LF でつないだもの）。期待値は `cli/tests/fixtures/contract/diagrams.json` をそのまま使う
- `DDQ_MERMAID_ENGINE` は無くなるので、キーの 3 番目は常に `auto` のまま残す（既存のキャッシュ名を変えないため）

### 5.3 フィルタの変更

| 場面 | いま | 変更後 |
|---|---|---|
| プレビュー（HTML） | Quarto 同梱のランタイムでブラウザ上に描く | 変えない |
| PDF・配布 HTML、キャッシュあり | 環境（`ddq identity`）と照合して使う | 照合せずに使う（照合は描く側の拡張が行う） |
| PDF・配布 HTML、キャッシュなし | `ddq mermaid` を呼んで描く | **描かずにエラーで止める**。「DDQ の『PDF を作成』から実行してください」と案内する |

`DDQ_BIN`、`ddq_identity`、`prerender_mermaid`、`render_mermaid` の外部コマンド呼び出し、PlantUML の処理（`curl` を含む）は消える。

### 5.4 試作の結果（2026-12-19）

`cli/tests/golden/` の 22 図を、同じ端末・同じ `mermaid.min.js`・同じ設定で、Edge 経路（`ddq mermaid`）と Webview 経路（VSCode 1.150.0）で描き、`cli/tests/golden.rs` と同じ方法（`d` 属性を除いた数値列）で比べた。試作は `extensions/ddq-template/src/poc/webviewMermaid.ts` と `tests/host/poc-mermaid.mjs`（§11 の手順 2 で `src/mermaid/` と `tests/host/mermaid.mjs` に置き換えた。本実装でも 19/22 で同じ）。

| 項目 | Edge 経路 | Webview（横に開く） | Webview（裏のタブ） |
|---|---|---|---|
| 成功 | 22/22 | 22/22 | 22/22（描画中ずっと `visible=false`） |
| 22 図の時間 | 6.8〜11.4 秒 | 約 6.2 秒 | 約 5.8 秒 |
| Edge と幾何が一致 | — | 19/22 | 19/22 |

- 一致した 19 図のうち 15 図は SVG の全文が同じ。残る 4 図の差は、mermaid が乱数で描く手描き風の線（`d` 属性）だけ
- 日本語を含む sequence 図 2 枚は、メッセージ 1 行の間隔が 58px → 52px に詰まる（横の配置は同じ）。`<html lang="ja">` も、sequence 図の書体の指定も効かなかった。ブラウザの既定の `sans-serif` に選ばれる日本語の書体の違いと推測している（未確認）。Edge 経路でも英語環境の CI では同じ 2 図が一致しない（`golden.rs` の注記）
- flowchart 1 枚の差は 0.00003px の丸め
- CSP は `script-src 'nonce-…'` と `style-src 'unsafe-inline'`（mermaid が SVG に `<style>` を書く）で足りた。`unsafe-eval` も通信も要らない
- 図ごとに Webview の HTML を入れ直す（`browser.rs` が図ごとにタブを開くのと同じ理由。mermaid の連番が前の図に依存しないように）

### 5.5 SVG の先頭コメントと描き直し

先頭の 1 行を `<!-- ddq <版> engine=webview mermaid=<版> vscode=<版> -->` にする。拡張は描く前にこれを読み、mermaid か VSCode の版が違えば描き直す。フォントの指紋は採らない（必要になったら足す）。

### 5.6 制約

- Webview のタブが一瞬出る（裏のタブでも描けるが、タブ自体は作る）
- CI・コマンドラインの `quarto render` では、キャッシュに無い図は描けない
- ブラウザの無い環境という区別は無くなる（VSCode があれば描ける）。純 Rust の merman による代替は無くなる

---

## 6. 文書枠・余白の分離

### 6.1 いまの作り

文書枠・余白は PDF 専用で、すべて `template/lib.typ` にある（HTML の `design-doc.css` は関係しない）。

| 場所 | 中身 |
|---|---|
| 【1】調整パラメータ | `PAGE-P-MARGIN`、`FRAME-P-*`、`FRAME-L-*`、`PAGE-L-MARGIN`、`PAGE-IPO-MARGIN`、`DOCNUM-*`、`SPEC-*` |
| `design-doc()` の `set page` | 縦ページの余白と背景（外枠・資料番号・スペック表題欄・社名フッター） |
| `landscape()` と `_side-furniture` | 横ページの余白と、90° 回した様式 |
| `ipo()` の `set page` | IPO の余白。本体の高さ `IPO-BODY-ROW` を外枠の下辺から逆算している |

ほかに結合しているもの:

- `design-doc.lua` の `FIG_BODY_MM = 168`（本文幅。図の幅の % を求める）と `FIG_MAX_ASPECT`。余白を変えたら見直す、とコメントにある
- 開始ページ番号の適用（`_apply-page-start()`）を背景層で行っている。これは文書の仕組みなので本体に残す

### 6.2 契約

ページ様式は Typst のモジュールとし、本体に次を返す。

| 提供するもの | 中身 |
|---|---|
| `portrait(meta)` | 縦ページの `margin` と `background` |
| `landscape(meta)` | 横ページの `margin` と `background` |
| `ipo(meta)` | IPO の `margin` と `background`、表番号から IPO 枠の下辺までに使える高さ `height` |

`meta` は `(title, doc-number, doc-revision, company-ja, company-en)`（`_quarto.yml` の `ddq:` の値と表題）。本体は背景の先頭で開始ページ番号を適用してから、様式の `background` を置く。本文幅は様式から受け取らない（§6.4）。

**実装（2026-12-19、手順 5）:** 既定の様式は `template/page-style-plain.typ`（機構ファイル）、会社様式は `styles/company/page-style.typ`（VSIX から除外。のちに外枠様式 `styles/page_border/` とスペック様式 `styles/spec_border/` に分け、`ddq.spec` を廃した）。本体 `lib.typ` は `design-doc(style:)` で様式を受け取り（省くと既定の様式を import して使う）、横ページ・IPO は state 経由で同じ様式を呼ぶ。

### 6.3 選び方

Typst の `import` はパスを固定で書き、ファイルの有無で分岐できない。そこで Quarto のテンプレート部品（`typst-show.typ`）の段階で切り替える。

```text
_quarto.yml に ddq.page-style: page-style.typ がある → #import "/page-style.typ" as style
無い                                                 → #import "/_extensions/ddq/page-style-plain.typ" as style
```

Typst ではモジュールも値なので `design-doc.with(style: style)` で渡せる。

**実装:** パスを文字列のままテンプレートに渡すと、Typst の書き出しが `_` などをエスケープしてパスが壊れる（`path must not contain a backslash`）。`typst-book.lua` が `ddq.page-style` を生の Typst（`ddq-page-style`）にして渡し、`typst-show.typ` はそれがあるときだけ import する。無いときは `lib.typ` が既定の様式を使う。余白の値だけを YAML（`ddq.margin` など）で変える仕組みは入れていない（要るなら様式を写して直す）。

### 6.4 図の幅

フィルタは Typst より前に走るので、様式の `body-width` を直接読めない。次のどちらかにする（§9 U4。**後者に決定**）。

- `_quarto.yml` に `ddq.body-width` を書かせ、フィルタと様式の両方が読む
- フィルタは幅を % ではなく実寸（mm）で出し、収める処理を Typst 側（`lib.typ`）に移す

### 6.5 配り方

- 既定（拡張に同梱）: 枠の無い汎用の様式（`page-style-plain.typ`）
- いまの会社様式（外枠・資料番号枠・スペック表題欄・社名フッター）: `page-style.typ` として社内で別に配る。Marketplace に会社固有の様式を載せない

**その後（2026-12-23）:** 会社様式と見本はこのリポジトリから外した。本書の `styles/` は当時の場所である。README とマニュアルでは、既定の様式を写して書き換える手順だけを案内する。

---

## 7. 機構の版

- いま: 「exe の版 ＝ テンプレートの版」。発行の前に、執筆フォルダの機構と exe に埋め込んだものを照合し、違えば終了コード 3 で止める
- 変更後: 「拡張の版 ＝ テンプレートの版」。Marketplace の拡張は自動で更新されるので、執筆者ごとに版がずれやすい
- 方針案: 発行は止めない。拡張の版と執筆フォルダの `_extensions/ddq/_extension.yml` の版が違えば通知し、「機構を更新」で上書きする（更新は発行者がコミットする）。拡張の方が古いときは「拡張を更新してください」（§9 U2）
- 版が変わったら図のキャッシュ（`mmd-*`）を捨てる、という今の `update` の動きは引き継ぐ

---

## 8. 検証項目（未実施）

| # | 内容 |
|---|---|
| V1 | VSCode を最小化している・ウィンドウが裏にあるときも Webview で描けるか |
| V2 | Mac / Linux で描けるか、Remote（SSH・WSL）で書き込みが執筆フォルダに届くか |
| V3 | 日本語を含む sequence 図の書体の特定と、今の PDF との差を受け入れるか |
| V4 | 文書枠を外した既定の様式で、横ページ・IPO・自動分割表（`cli/tests/table_pagination.rs` の観点）が崩れないか。**一部済（2026-12-19）**: 見本（`examples/docs`）が既定の様式で PDF になり、横ページ・IPO のページを目で見た。分割表の観点の試験は無い |
| V5 | 会社様式を `page-style.typ` に移したとき、今の PDF と頁画像が一致するか（`cli/tests/golden.rs` の頁画像の比較）。**済（2026-12-19）**: 見本の 52 ページを変更前と頁画像で比べ、通常様式・スペック様式とも外枠・資料番号・ページ番号は全ページ一致。違うのは図のある 6 ページで、字下げのある節の小さい図が自然な大きさになった（U4） |
| V6 | Marketplace の拡張から作った執筆フォルダが、拡張なしの `quarto preview` で表示できるか |
| V7 | Quarto 2 で Lua フィルタ・テンプレート部品・post-render が動くか（移行ガイドが出てから） |

---

## 9. 未決事項

| # | 内容 | 現時点の扱い |
|---|---|---|
| U1 | 利用マニュアル・テンプレート設計書（mermaid を含む 12 ファイル）を、リリース CI で PDF にする手段 | **決定（2026-12-19）**: CI で `@vscode/test-electron` から拡張の発行（`ddqTemplate.internal.build` の update → pdf → html）を呼ぶ（`npm run manual` = `tests/host/manual.mjs`）。図のキャッシュはコミットしない。利用マニュアルは `docs/manual/` に移して書き直した。テンプレート設計書（旧 `docs/design/`）は CLI の作りを多く書いているので移していない |
| U2 | 版がずれたときの扱い（止める・警告だけ） | **決定（2026-12-19）**: 止めずに通知だけ。「機構を更新」は別コマンドと通知のボタン。機構が無い・旧 CLI 版（フィルタが `DDQ_BIN` を読む）のときだけ、更新してから続けるかを聞く |
| U3 | 執筆フォルダのパスの検査（Windows の ANSI コードページに無い文字） | **決定（2026-12-19）**: 制御文字・200 文字超と、どのコードページ（CP932・CP1252）にも無いよくある文字（BMP 外＝絵文字、波ダッシュ U+301C など）だけ拡張で止める（`checkFolderPath`）。正確な判定は Windows API が要るので、残りは Quarto のエラーに任せる |
| U4 | 図の幅とページ様式の本文幅の受け渡し | **決定（2026-12-19）**: フィルタは自然幅を mm で渡し、本文幅の 90%（縦横比 1.55 を超える図はさらに絞る）を超えるときだけ `lib.typ` の `show image` が縮める。上限は容器（本文・セル）の幅に対して掛かる。字下げのある節・横ページ・IPO のセルの小さい図は、これまでと違い自然な大きさで出る |
| U5 | 改訂履歴・ラベル付けの今後 | 見送り（D3）。再開するときは、拡張で書くか CLI を戻すかを決め直す。拡張とは `rev` / `tag` の JSON の契約（`cli/tests/fixtures/contract/`）でつながっていた |
| U6 | 既存の文書の ` ```plantuml ` | 消すとコードブロックとして表示される。移行の案内（mermaid への書き換えか、SVG を `diagrams/` に置いて画像で参照）を利用マニュアル 8 章「PlantUML 図を使っていた文書」に書いた（2026-12-19） |
| U7 | Marketplace の公開の準備 | publisher・PAT・説明文・`untrustedWorkspaces` の文言・`check:offline` の対象。2026-12-20: README の冒頭・CHANGELOG を公開向けにし、ライセンス表示を VSIX に入るものだけで作り直した（`tools/third_party.py`・`tools/mermaid-bundle`）。publisher・PAT と、版（0.1.0 は minor が奇数＝プレリリースの規則）の扱いは未決 |

---

## 10. 消すもの・変えるもの（目安）

| 対象 | 扱い |
|---|---|
| `cli/`（`ddq`・`ddq-release`）と、それを使う `.github/workflows/` の ci・release-candidate・release-publish | 削除または作り直し（U1 と合わせて決める） |
| 拡張の `src/ddq/`（ddq の起動・契約・版）、`build.ts`・`init.ts`・`add.ts` の ddq 呼び出し | 拡張内の処理に置き換える |
| 拡張の `activateRevision.ts`・`revision/`・`revisionWebview/`・`tagging/` | 見送り（D3）に合わせて外す |
| `template/design-doc.lua` | mermaid の外部コマンド呼び出しと PlantUML の処理を消す（§5.3） |
| `template/lib.typ`・`typst-show.typ` | ページ様式の切り出し（§6） |
| `template/plantuml-config.puml`、雛形の `ddq.plantuml-server`、`examples/plantuml/` | 削除 |
| 雛形の `revisions/` | 見送り（D3）に合わせて外す |
| 利用マニュアル（PlantUML の 8 章・11 章、発行の 12 章、改訂履歴の 13 章、保守者の 18 章、CLI の付録 A1） | 書き直す |

## 11. 実装ステップ（案）

1. フィルタの mermaid をキャッシュ読みだけにし、PlantUML を消す（§5.3）… **済**（2026-12-19。`release-guide.typ` と利用マニュアルの PlantUML の記述は 6 で直す）
2. 拡張に Webview の描画を入れ、キーを `diagrams.json` の契約で試験する（§5.2）… **済**（2026-12-19。`src/mermaid/`。発行への組み込みは 3）
3. 拡張に作成・機構の更新・発行を入れ、CLI の呼び出しを外す（§4・§7）… **済**（2026-12-19。`src/mechanism.ts`・`src/build.ts`。U2 は「止めずに通知だけ」、U3 は「長さ・制御文字と代表的な文字だけ拡張で止める」に決めた。「図を変換」は Webview で `.mmd` → `.svg` に作り直した。改訂履歴・ラベルはまだ ddq を使う＝4）
4. 改訂履歴・ラベル付けを外す … **済**（2026-12-19。拡張の画面・コマンド・ddq の起動と同梱・`ddqTemplate.ddqPath`、雛形と見本の `revisions/`、`tag` / `rev` の契約の期待値を消した。残った起動口は `src/runtime/`）
5. ページ様式を切り出し、会社様式を別に置く（§6） … **済**（2026-12-19。既定は枠なしの `page-style-plain.typ`、会社様式は `styles/company/`。U4 は実寸で渡す案に決めた）
6. リリース CI と利用マニュアルを作り直す（U1）… **済**（2026-12-19。`.github/workflows/release.yml`：タグ `v<版>` で検査・本書（`npm run manual`）・VSIX を作り、GitHub Release の下書きに添付する。利用マニュアルは `docs/manual/`（17 章。改訂履歴の章と CLI の付録を外した）。`template/release-guide.typ` は消した）
7. Marketplace に公開する（U7）
