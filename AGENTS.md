# AGENTS.md

## プロジェクト概要

`design-doc-quarto-template`（ddq）の VSCode 拡張 **DDQ Template**（`ramsesyok.ddq-template-vscode`）。
設計書リポジトリの作成・執筆フォルダの追加・機構（`_extensions/ddq/`）の更新・発行（PDF / HTML / 図を変換）と、
旧 `ddq-table-editor`（統一テーブル記法 `::: {.tbl …}` の編集。さらに旧名 `quarto-table-support`）を持つ。
ddq CLI は使わない（Marketplace で配る純粋な拡張）。旧版にあったラベル付け・改訂履歴は見送った。

**設計の正:**

- 拡張全体（CLI を外す方針・mermaid の描画・機構の版・実装ステップ）… [docs/pure-extension-study.md](docs/pure-extension-study.md)
- 表エディタ … [tableEditor-requirements.md](tableEditor-requirements.md)

実装前に該当するものを必ず読むこと。

| パス | 内容 |
|---|---|
| `src/extension.ts` | 入口。機能ごとの `activate*` を呼ぶだけ |
| `src/legacy.ts` | 旧拡張の検出・アンインストールの案内 |
| `src/build.ts` `src/folders.ts` `src/quarto.ts` | 発行（pdf / html は図を描いてから `quarto render`。diagrams）・機構の版の通知と「機構を更新」・執筆フォルダの決定・ステータスバー |
| `src/init.ts` `src/add.ts` | 設計書リポジトリの作成・執筆フォルダの追加（ダイアログと案内） |
| `src/mechanism.ts` | 機構（`_extensions/ddq/`）の照合・更新、雛形の配置（作成・追加）、執筆フォルダのパスの検査。原本は同梱の `template/` |
| `src/runtime/` | 起動口（`launch.ts`: 設定・同梱のテンプレートの場所・「DDQ」出力チャネル・終了時の後始末）、子プロセス（quarto）の起動（`run.ts`）、執筆フォルダごとの実行中フラグ（`lock.ts`）、版の比較（`version.ts`） |
| `src/mermaid/` | mermaid の図を Webview で SVG にし、キャッシュ `diagrams/mmd-<キー>.svg` に書く。原稿からの図の取り出しとキーはフィルタと同じ規則（契約 `tests/fixtures/contract/diagrams.json`） |
| `src/completion/` | 原稿の `:::` の後の補完（独自記法のひな形と属性）。候補は `divSyntax.ts` の表。`design-doc.lua` の Div の記法・属性を変えたらここも直す |
| `src/webviewHtml.ts` | Webview の HTML（CSP・nonce・バンドルの URI）と、読ませてよい資産の範囲（`localResourceRoots`） |
| `src/syntaxHelp/` | 記法ヘルプ。記法の一覧は `items.ts` が正で、パネルと利用マニュアル 15 章の早見表（`01-syntax.qmd`。生成物）の両方をここから作る。記法を足す・変えるときはここを直し、`npm run cheatsheet` を流す |
| `src/tableEditor/` | 表エディタ（旧 ddq-table-editor の `src/` をそのまま移したもの） |
| `template/` | 機構（フィルタ・`lib.typ`・既定のページ様式 `page-style-plain.typ` など）と雛形。拡張に同梱する |
| `examples/docs/` | サンプル文書の執筆フォルダ。VSIX には入れない |
| `docs/manual/` | 利用マニュアル（このテンプレートで書いた book）。`npm run manual` で PDF / HTML。VSIX には入れない |
| `tools/` | 同梱の mermaid.min.js の束ね方（`mermaid-bundle/`）と、ライセンス表示 `THIRD-PARTY-NOTICES.md` を作る `third_party.py`（生成物。手で直さない）。VSIX には入れない |
| `.github/workflows/release.yml` | タグ `v<版>` で検査・本書・VSIX を作り、GitHub Release の下書きに添付する |

ID は `ddqTemplate.*` に統一する（コマンド・設定・viewType）。旧 ID（`ddqRevision.*` /
`ddqTableEditor.*`）は使わない。

## 共通で守ること

- **通信しない。** 完全オフライン・エアギャップ環境で動くこと。`npm run check:offline` が成果物を
  検査する。Webview の CSP は `default-src 'none'`（`connect-src` を書かない）。CDN の JS / CSS /
  フォント / 画像を使わず、フロントエンド資産はすべて拡張に同梱する
- `package.json` の `version` は `template/VERSION` と同じ値にし、数字 3 つの `major.minor.patch` にする
  （Marketplace は `-beta3` のような接尾辞を受け付けない。プレリリースは minor を奇数にして `--pre-release` で出す）。
  `src/version.test.ts` が照合する。詳しくは DEVELOPMENT.md の「版」
- 画面の配色は VSCode のテーマ変数（`--vscode-*`）だけを使う
- Webview は画面ごとに別の IIFE（`vite build --mode tableEditor` / `--mode syntaxHelp`）で、
  出力は `out/webview/<画面>/assets/main.{js,css}`。mermaid の描画の Webview はバンドルを持たず、
  同梱の `template/vendor/mermaid.min.js` を読む
- `.gitignore` はリポジトリのルートにある（ルートの `/*/.gitignore` 規則でここの `.gitignore` は
  無視される）。`node_modules/` `out/` `*.vsix` はそこで除外済み
- CI は `.github/workflows/ci.yml`
- 作成・追加・機構の更新・発行（PDF / HTML / 図を変換）は ddq を使わない（`src/mechanism.ts` と `src/build.ts`）。
  機構の版が拡張と違っても発行は止めない（通知と「機構を更新」だけ。機構が無い・旧 CLI 版のときだけ更新を聞く）。
  拡張より新しい版の機構は古い版に戻さない
- PDF の余白・外枠・資料番号はページ様式（`portrait` / `landscape` / `ipo` を返す Typst のモジュール）に置き、
  本体 `template/lib.typ` に書かない。会社固有の様式はこのリポジトリに置かない。契約は
  `template/page-style-plain.typ` の先頭。`lib.typ` や様式を変えたら見本 `examples/docs` の PDF を作り、直す前と頁画像を比べる（DEVELOPMENT.md）
- 子プロセス（quarto）を起動するのは `src/runtime/run.ts` だけ（拡張の終了で孫ごと止めるため）。機能モジュール
  （build / init / add）は互いの画面を import せず、共有するものは `src/runtime/launch.ts` に置く

## 表エディタ

`mkdocs-table-editor` をベースにしているが、**出力ルールは全面的に異なる**。

参照すべき外部ドキュメント:

- 利用マニュアルの表の章（`docs/manual/chapters/09-table/`）… 執筆者から見た `.tbl` の記法
- `template/design-doc.lua` … 実際の変換処理。
  `merge_body` と `Div` ハンドラが表エディタの挙動の根拠

### 設計原則

エディタ UI と記法変換ロジックを分離する。React エディタは `.tbl` / パイプ表 /
グリッド表 / `merge-cols` を一切知らない。

```text
React Table Editor
        ↓
TableModel（src/tableEditor/model/）
        ↓
Format Parser / Serializer（src/tableEditor/formats/）
  ├─ pipeTable
  ├─ gridTable
  ├─ mergeCols（判定・展開）
  └─ tbl（div 属性）
```

### 落とし穴（検証済み・変更しないこと）

- **グリッド表の桁は表示幅（東アジア全角=2）で数える。** pandoc は文字数ではなく
  表示幅で列位置を決める。文字数で揃えた表は 1 セルに潰れる。
  シリアライザ・パーサとも `src/tableEditor/formats/displayWidth.ts` を通すこと。
- **グリッド表のセル内改行は行末バックスラッシュ `\`。** 単に行を分けるだけでは
  pandoc はソフト改行（空白）にする。`<br>` でも改行できるが、バックスラッシュなら
  native な LineBreak になり PDF（typst）でもそのまま効き、後続行に余分な空白が入らない。
- **セル内改行がある表は必ずグリッド表で出す。** パイプ表では改行が `<br>` になり、
  箇条書き・番号付きリストをセルに置けない。`merge-cols` を選んでいるときも、結合を
  展開した**素のグリッド表**にする（`is_plain_grid` ガードを通るのでフィルタ側で結合される。
  pandoc ＋ `design-doc.lua` で確認済み）。
- **縦結合セルの文章は結合の最初の行にまとめて書く。** pandoc は縦結合の途中の境界線もセルの本文として
  読むので、文章を境界線の上下に分けると空白の境界線が空行＝段落の区切りになる（改行のつもりが段落 2 つ。
  PDF では 2 つ目の段落に `first-line-indent` が付いて左寄せが 1 文字ずれる）。境界線の端は pandoc の
  書き出しと同じく `|`（`|      +----+`）。読み込みでは境界線上の文字も本文に含め、空の境界線は読み飛ばす
  （旧版が分けて書いた表を、開いて保存し直すだけで直せるように）。
- **リスト項目の前・空行の前後には `\` を付けない。** 付けると項目末尾に `<br>` が入る。
- **文章行の直後にリストが来るときは空行を補う。** pandoc の markdown はリストで段落を
  中断しないため（`lists_without_preceding_blankline` は既定で無効）、空行が無いと
  `- 項目` が文字のまま出る。エディタ上は空行なしで書けるようにし、書き出し時に補って、
  読み戻しでは畳む（`insertBlankLinesAroundLists` と `collapseInsertedBlanks` は対称）。
  ここで空行の代わりに `\` を付けると、リストにならないうえ項目がソフト改行で繋がる。
- **リスト項目の続き（空行なしで続く行）は段落に切り離さない。** `\` を付けて項目本文の
  桁まで字下げする。切り離すとリストが 2 つに割れる。段落にしたいときは書き手が空行を書く。
- **セル内の行頭の空白は落とさない。** 入れ子リストの階層と項目内折り返しの字下げに
  意味がある。読み込み時に外すのはセル共通の字下げだけ（`parseGridTable` の `dedent`）。
- **コード span の中は書き換えない。** `` `<br>` `` を文字として説明するセルがあるため
  （テンプレートの記法例がそれ）、`<br>` → 改行の変換で本文が壊れる。
- **行末のバックスラッシュを重ねない。** `\\` はエスケープされたバックスラッシュになり、
  改行が消えて `\` が文字として出る（pandoc で確認済み）。書き出し時にモデル側の行末
  バックスラッシュを落とし、読み取りでは `\\` も 1 つの改行として扱う（既に壊れた表を
  開いて書き戻すだけで直せるように）。
- **`merge-cols` の連鎖は列を左から 1 パスで評価する。** `design-doc.lua` の `merge_body` が
  `for c = 1, ncol` で回すため、`prevcol[c]` が c より右だとその時点では未評価
  （＝結合していない扱い）になる。並び順を逆にしても階層は作れない。
- **`merge-cols` は div 全体＝すべてのパートに適用される。** ただし `is_plain_grid`
  ガードがあるため、既に結合を持つグリッド表パートは影響を受けない。

### ブロック検出

`.tbl` div 自体がマーカー。旧版の `<!-- table-editor:start -->` コメントは使わない。

置換範囲は最小にすること。分割表ではカーソルのあるパートの行だけを差し替え、
div の fence 行・他パート・外側の `.landscape` には触れない。

開始 fence に対応する終了 fence が無い場合は、ドキュメントを一切変更せずエラーにする。

### Webview セキュリティ

- 制限的な CSP を使う
- リモートのスクリプト・スタイルを許可しない
- nonce ベースでスクリプトを読み込む
- ローカル資産は `webview.asWebviewUri` 経由
- HTML と `localResourceRoots` は `src/webviewHtml.ts` で作る（資産はそのバンドルの `out/webview/<画面>/` だけ）。画面ごとの
  メッセージの型・モデルはそれぞれの機能に置く
- Webview から受け取った書き戻しは、送った相手と照合してから当てる。表エディタは編集セッションの番号をメッセージに付け、
  いまのものと違えば書かない。非同期の結果も、始めたときの対象（パネル・文書・版）と照合する

## 検証

コミット前は CI と同じ内容を一括で流す:

```bash
npm run verify      # 型検査・テスト・ビルド・オフライン検査・脆弱性検査
npm run test:host   # 実拡張ホストで表エディタ・mermaid の描画・作成・追加・発行を見る
npm run manual      # 利用マニュアル（docs/manual）を拡張の発行と同じ経路で PDF / HTML にする（記法・拡張を変えたとき）
```

利用マニュアルは機能・記法・手順の正である。コマンド・設定・記法・通知の文言を変えたら、該当する章も直す。

`test:host` の VSCode は「インストール済み → 無ければ `@vscode/test-electron` で取得」の順に決まる。
発行（PDF / HTML）の確認には Quarto が要る（PATH に無ければその部分を飛ばす。CI は Quarto を入れて回す）。
どちらも開発時だけの話で、配布物（VSIX）には入らない。

UI 以外のロジックにユニットテストを書く。純粋な TypeScript 関数を Webview の外で
テストすることを優先し、手動 UI テストだけに頼らない。

画面（Webview）は jsdom のテストで、操作がモデルの関数を正しく呼び、結果が表・ツールバー・属性欄・
プレビューに出て、Apply で何が拡張へ渡るかを見る（`src/tableEditor/webview/TableEditor.test.tsx`）。ボタンや欄を足したら、ここにも操作を足す。
IME の変換と実際の描画位置は jsdom では見られないので、実 Webview で確かめる。

通知・ダイアログ（名前の入力欄・フォルダ選択・通知のボタン）は実拡張ホストでは押せないので、
`src/dialogs.test.ts` で VSCode を差し替えて（`src/testing/fakeVscode.ts`。答えを積むと順に返す）
コマンドを最後まで通す。ボタンや分岐を足したら、ここにも足す。右クリックメニューの `when` 句は
VSCode が評価するので拡張からは見えない。`src/menus.test.ts` が package.json の `when` を
setContext の値で評価して突き合わせる（キー名を片方だけ変えると落ちる）。

表の記法まわりの検証は `src/tableEditor/formats/pandoc.test.ts` が**本物の pandoc**に対して行う。
pandoc が無い環境では自動スキップし、CI では `REQUIRE_PANDOC=1` でスキップを禁止する
（検査が黙って素通りしないように）。新しい記法を足したらここにケースを追加すること。

テンプレート込みの手動確認が要るときは:

```bash
"/c/Program Files/Quarto/bin/tools/pandoc.exe" -f markdown -t html --lua-filter=template/design-doc.lua sample/tables.qmd
```

### 検査を形骸化させないこと

自動検査は「失敗する条件」を必ず確認してから入れる。実績:

- `scripts/check-offline.mjs` … `fetch` / `WebSocket` を含むファイルを渡して exit 1 を確認済み
- `scripts/check-audit.mjs` … 模擬の監査結果（React 一式・本番依存の指摘、npm audit の失敗、バンドルと
  ライセンス表示の一覧の不一致）で exit 1、開発用だけの指摘で exit 0 を `src/checkAudit.test.ts` が見る
- `pandoc.test.ts` … `REQUIRE_PANDOC=1` かつ pandoc 不在で exit 1 を確認済み
- `src/thirdPartyNotices.test.ts` … ライセンス表示の入力（`tools/mermaid-bundle/bundled.json` など）を変えて落ちることを確認済み
- `src/vsixContents.test.ts` … `.vscodeignore` から `tools/**` を外して落ちることを確認済み

## 品質方針

- 単純で保守しやすいコードを優先する
- テストしにくい凝ったパースロジックを避ける
- VSCode のドキュメント操作と Webview の UI ロジックを混ぜない
- 無関係なファイルを変更しない
- 大きな依存関係を理由なく導入しない
- 表の新しいフォーマットを足すときは `src/tableEditor/formats/<name>/` に閉じ、React 側のモデルを変えない
