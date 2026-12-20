# DDQ Template の開発

利用者向けの説明は [README.md](README.md)（拡張の詳細ページに出るもの）。ここは開発者向け。

VSCode でこのリポジトリのフォルダを開き、
`F5`（**Run Extension**）で拡張開発ホストを起動します。起動前に `npm: build` が自動で走り、
`sample/` フォルダを開いた状態で立ち上がります。

```bash
npm install
npm run verify      # 型検査・テスト・ビルド・オフライン検査・脆弱性検査
npm run test:host   # 実拡張ホストでの検証
npm run package     # VSIX を作る（開発・CI 用）
```

配布（Marketplace への公開）の手順は、設計メモの手順 6・7 で決める（docs/pure-extension-study.md §11）。

| コマンド | 内容 |
|----------|------|
| `npm test` | ユニットテスト（pandoc があれば pandoc 連携テストも実行） |
| `npm run typecheck` | 拡張ホストと Webview の型チェック |
| `npm run build` | 拡張ホスト（esbuild）と表エディタの Webview（vite。`--mode tableEditor`）のビルド |
| `npm run check:offline` | 配布物に通信 API・外部 URL が無いことを検査 |
| `npm run check:audit` | 配布物に入る依存（Webview にバンドルする React 一式・本番依存・同梱の mermaid.min.js に束ねた依存）の脆弱性（0 件必須）。開発用だけの指摘は参考として表示する。バンドルの中身が `tools/third_party.py` の一覧と違っても落ちる。npm のレジストリに問い合わせる |

## ソースの配置

| パス | 内容 |
|---|---|
| `src/extension.ts` | 入口。機能ごとの登録を束ねる |
| `src/legacy.ts` | 旧拡張の検出とアンインストールの案内 |
| `src/build.ts` | 発行（pdf / html は図を描いてから `quarto render`、diagrams は `diagrams/*.mmd` → `.svg`）、機構の版の通知と「機構を更新」、ステータスバー |
| `src/mechanism.ts` | 機構（`_extensions/ddq/`）の照合・更新と雛形の配置、執筆フォルダのパスの検査。VSCode に依存しない（原本は同梱の `template/`） |
| `src/init.ts` | 設計書リポジトリの作成、開き直したあとの案内、Git の初期化ボタン |
| `src/add.ts` | 執筆フォルダの追加 |
| `src/folders.ts` | 執筆フォルダの決定と、右クリックメニュー用の一覧（`setContext`） |
| `src/quarto.ts` | Quarto の有無の検査と `ddqTemplate.quartoPath` |
| `src/runtime/launch.ts` `run.ts` | 起動口（設定・同梱のテンプレートの場所・出力チャネル・終了時の後始末）と子プロセス（quarto）の起動 |
| `src/runtime/lock.ts` `version.ts` | 執筆フォルダごとの実行中フラグ、版の比較 |
| `src/mermaid/` | mermaid の図を Webview で描き、キャッシュに書く（下の「mermaid の描画」） |
| `src/webviewHtml.ts` | Webview の HTML（CSP・nonce）と資産の範囲（表エディタが使う） |
| `src/tableEditor/` | 表エディタ一式（旧 ddq-table-editor の `src/` をそのまま移した） |

## 実拡張ホストでの検証

`npm run test:host` は一時フォルダに検証用の執筆フォルダを作り、専用のプロファイルで
VSCode を起動して、表エディタが開くこと・mermaid を Webview で描けること・作成と追加・発行
（機構の更新 → HTML・PDF・図を変換）を確かめます。

- **VSCode**: インストール済みのものがあればそれを使います（通信しません）。無い場合だけ
  `@vscode/test-electron` がテスト用の VSCode を取得します（CI 用。`.vscode-test/` に入り、
  **配布物には一切入りません**）
- **Quarto**: 発行の確認に使います。`PATH` に無ければその部分を飛ばします（ログに `--` 行で出ます）。
  CI は Quarto（手元と同じ 1.11.9）を入れて回します

## PDF のページ様式

余白・外枠・資料番号・ページ番号は本体（`template/lib.typ`）ではなく、ページ様式に置きます。

| ファイル | 中身 |
|---|---|
| `template/page-style-plain.typ` | 既定の様式（枠なし）。機構ファイルとして執筆フォルダに置かれる。契約（`portrait` / `landscape` / `ipo`）はこの先頭 |
| `styles/page_border/page-style.typ` | 会社様式の外枠様式（外枠・資料番号枠）。VSIX には入れない。執筆フォルダに写して `ddq.page-style` で選ぶ |
| `styles/spec_border/page-style.typ` | 会社様式のスペック様式（外枠・表題欄・会社名）。同上 |
| `examples/company/` `examples/company-spec/` | 会社様式を使う見本の執筆フォルダ（縦・横・IPO 図）。`company` は外枠様式、`company-spec` はスペック様式で、原稿は同じ。`page_styles/` の様式は `styles/` の写しで、同じ内容であることと VSIX に入らないことを `src/examples.test.ts` が見る。`npm run manual -- examples/company`（または `examples/company-spec`）で PDF にする |

`npm run test:host` は会社様式（外枠様式とスペック様式、横ページ・IPO 図を含む）でも PDF が通ることを見ます。見た目を変えていないことは
自動では見ていないので、`lib.typ` や様式を直したら見本（`examples/docs`）を会社様式で PDF にし、直す前の PDF と頁画像で
比べてください（2026-12-19 の切り出しでは、外枠・資料番号・ページ番号が全ページで一致することを確かめた）。

## mermaid の描画

発行のときの mermaid は、拡張が VSCode の Webview で SVG にしてキャッシュ `diagrams/mmd-<キー>.svg` に書き、
フィルタ（`design-doc.lua`）はそれを読むだけです（`src/mermaid/`。設計は docs/pure-extension-study.md §5）。

- 図の取り出しとキーは `src/mermaid/plan.test.ts` が契約 `tests/fixtures/contract/diagrams.json` で確かめます
- Webview で描けることは `npm run test:host` が見ます
- 旧 CLI（Edge）で描いた golden との比べ合わせと、手元の執筆フォルダの図を描くのは `tests/host/mermaid.mjs` です
  （`npm run build:ext` のあとに実行。CI では回しません。一致の数が端末のフォントで変わるため）

```bash
node tests/host/mermaid.mjs              # golden（tests/fixtures/mermaid-golden）と幾何を比べる
node tests/host/mermaid.mjs examples/docs # 執筆フォルダの図を描く（そのあと quarto render --to ddq-typst で PDF にできる）
```

### 同梱の mermaid.min.js とライセンス表示

`template/vendor/mermaid.min.js` は npm の mermaid を、`tools/mermaid-bundle` の `package-lock.json` の依存
（`package.json` の `overrides` で DOMPurify・KaTeX の版を決める）で束ね直したものです。npm の
`dist/mermaid.min.js` は公開時の依存を中に固めてあり、依存の修正版を入れられないためです。
束ねたときに出力に入ったパッケージは `tools/mermaid-bundle/bundled.json` に書かれます。

VSIX に入る第三者のソフトウェア（上の mermaid のバンドルと、表エディタの Webview の React 一式）のライセンス表示
`THIRD-PARTY-NOTICES.md` は、`tools/third_party.py` が作る生成物です（手で直さない）。拡張本体
`out/extension.js` は vscode と Node の標準モジュールしか使わないので対象外です。

```bash
cd tools/mermaid-bundle && npm ci && npm run build   # mermaid.min.js と bundled.json を作り直す（版を変えたとき）
cd ../.. && python tools/third_party.py              # THIRD-PARTY-NOTICES.md を作り直す（npm ci で本文を取るので通信する）
```

`THIRD-PARTY-NOTICES.md` の先頭には入力（`mermaid.min.js`・`tools/mermaid-bundle` の lock と `bundled.json`・ルートの
`package-lock.json`）のハッシュが入ります。どれかを変えて作り直していなければ `src/thirdPartyNotices.test.ts` が落ちます。
mermaid の版を変えたら、`tests/host/mermaid.mjs` で以前の図と幾何を比べてください。

## pandoc 連携テスト

`src/tableEditor/formats/pandoc.test.ts` はグリッド表の記法が pandoc の解釈と一致するかを
**本物の pandoc** に通して確かめます。pandoc が無い環境では自動でスキップされるので、
オフライン環境でも `npm test` は通ります。特定の pandoc を使いたいときは環境変数
`PANDOC` にパスを指定してください。

## 表エディタのデバッグ用サンプル

`sample/tables.qmd` には検出パターンが一通り並んでいるので、表にカーソルを置いて
**DDQ: 表エディタを開く** を実行すると動作を確認できます。

| 節 | 確認できること |
|----|----------------|
| 1 | 通常の `.tbl`（属性を編集できる単一表） |
| 2 | `merge-cols="1,2"` の階層連鎖を展開して表示 |
| 3 | `merge-cols="2,3"`（1 列目の連番は結合しない） |
| 4 | グリッド表のマルチヘッダ・横結合 |
| 5 | 分割表のパート単位編集（属性は読み取り専用） |
| 6 | `.landscape` の入れ子（外側は保持のみ） |
| 7 | `.tbl` の外にある素の表の取り込み |
| 8 | 表が無い場所での新規作成 |
| 9 | セル内改行 |

ソースを直しながら試すときは、`npm: watch:ext` と `npm: watch:webview:tableEditor` タスクを走らせた
うえで **Run Extension (ビルドせずに起動)** を使うと、ビルド待ちなしで起動できます。

## CI

`.github/workflows/ci.yml` で GitHub Actions が動きます（main への push、pull request、手動実行）。

| ジョブ | 内容 |
|---|---|
| テスト | Linux / Windows × Node 22 / 24 で型検査・単体テスト・ビルド・`check:offline`。Linux では pandoc を入れ、`REQUIRE_PANDOC=1` で pandoc 連携テストのスキップを禁じる |
| 実拡張ホスト | Windows で Quarto を入れて `npm run test:host`（作成・追加・発行まで通す） |
| 脆弱性検査 | `check:audit`（配布物に入る依存は 0 件必須）と、参考の `npm audit` |
| VSIX の生成 | 上の 3 つが通ったら `npm run package` し、VSIX を成果物として保存する |

旧リポジトリの CI にあった ddq のビルド・同梱版の確認（`test:smoke`）は、ddq を外したのでありません。

## 利用マニュアルとリリース

利用マニュアルの原稿は `docs/manual/`（このテンプレートで書いた book）です。拡張の発行と同じ経路で
PDF / HTML にします（Quarto が要ります）。

```bash
npm run build
npm run manual                    # docs/manual/design-doc.pdf と docs/manual/_book/
npm run manual -- examples/docs   # ほかの執筆フォルダ
```

`tests/host/manual.mjs` が VSCode を拡張の開発モードで起動し、`ddqTemplate.internal.build` で機構の更新 → PDF → HTML を
実行します（mermaid は拡張の Webview が描く）。機構（`_extensions/ddq/`）と図のキャッシュはコミットしません。

リリースは `.github/workflows/release.yml` です。タグ `v<版>` を push すると、Windows のランナーで `verify`・`test:host`・
本書・VSIX を作り、GitHub Release の**下書き**に VSIX・本書（PDF と HTML の zip）・`SHA256SUMS.txt` を添付します
（minor が奇数の版はプレリリース）。公開ボタンとリリースノートは保守者です。手順は利用マニュアル 17 章「リリースを作る」。

- 英語版の Windows ランナーには日本語の書体が無いことがあるので、`.github/actions/jp-fonts` が Windows の日本語の
  追加フォントを入れ（10〜15 分。検査と重ねる）、`scripts/release-assets.mjs check-pdf` が本書の PDF に `lib.typ` の
  書体（Meiryo UI・BIZ UDGothic）が埋め込まれたかを確かめます（落ちていれば失敗。`src/releaseAssets.test.ts`）
- 手動実行と、リリースの仕組み（`release.yml`・`docs/manual/` など）を変える PR では、同じものを成果物に残すだけで
  Release は作りません

## 版

- 拡張の版（`package.json`）とテンプレートの版（`template/VERSION`）は**同じ値**にします。テンプレートの版は
  執筆フォルダの `_extensions/ddq/_extension.yml` と図のキャッシュのキーに入り、拡張はこれと自分の版を比べます
- 形は数字 3 つの `major.minor.patch` だけです（Marketplace は `4.0.0-beta3` のような接尾辞を受け付けません）。
  0.1.0 から始め、1.0.0 を最初の正式版にします
- `npm run package` は minor が奇数なら `vsce package --pre-release`、偶数なら `vsce package` で VSIX を作ります
  （例: 0.1.x・0.3.x がプレリリース、0.2.0・1.0.0 が正式）。CI は配布前に VSIX 内の版とプレリリース属性を照合します。
  Marketplace は同じ版を 2 度公開できないので、出し直すときは patch を上げます
- 上げるときは `npm version <版> --no-git-tag-version` と `template/VERSION` を一緒に直します。`src/version.test.ts` が
  形と一致（`package-lock.json` を含む）を照合します

## アイコン

原本は `assets/icon.svg`（VSIX には入らない）。直したら `icon.png`（256px）と `assets/icon-1024.png` を書き出す。

```bash
inkscape assets/icon.svg --export-type=png --export-filename=icon.png -w 256 -h 256
inkscape assets/icon.svg --export-type=png --export-filename=assets/icon-1024.png -w 1024 -h 1024
```
