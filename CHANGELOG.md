# 変更履歴

## 次の版（未公開）

- リリースに添付する利用マニュアルの HTML（`ddq-manual-html-<版>.zip`）が、中身は tar で zip として開けなかったのを直した
- README を、書式と VSCode の機能の説明を中心に書き直した。表エディタのセル操作と `merge-cols` を選べない条件は、
  利用マニュアル（3 章）に移した

## 0.1.1（プレリリース）

番号付きリストの設定とリンクだけの段落の修正は、機構（`_extensions/ddq/`）の変更を含む。0.1.0 で作った執筆フォルダでは、
拡張を更新したあと「DDQ: 機構を更新」を実行し、変わったファイルをコミットする。

- **記法ヘルプを足した（「DDQ: 記法ヘルプを開く」。原稿の右クリックにもある）。** Markdown・Quarto・独自記法の 35 件を
  「やりたいこと」から探し、できあがりの見本と書き方を見て、原稿のカーソルの位置に入れられる。通信はしない
- 利用マニュアルの記法早見表（15 章）を、記法ヘルプと同じ一覧から作るようにした。文章・リスト・コードと数式の番号の行が増えた
- 原稿で `:::` を打つと、独自記法（`.tbl` / `.tbl .unnumbered` / `.ipo` / `.landscape`）のひな形を補完するようにした。
  `::: {.tbl …}` と `::: {.ipo …}` の波括弧の中では属性も補完する。執筆フォルダの `.qmd` / `.md` だけで働く
- リンクまたは相互参照（`@sec-…` など）だけの段落があると、Typst の内部エラー
  「expected link ancestor in logical tree」で PDF を作れなかったのを直した
- PDF の番号付きリストの記号（細別番号）を、`_quarto.yml` の `ddq.list-numbering` で変えられるようにした。
  1〜5 段目の書式を 5 つ並べる。省けばこれまでと同じ `(1)` → `①` → `(ア)` → `a)` → `(a)`。書式に誤りがあれば発行を止める
- 会社様式（`styles/`）とその見本（`examples/company/`・`examples/company-spec/`）をこのリポジトリから外した。
  README と利用マニュアルは、既定のページ様式を写して外枠などを変える手順に書き直した。`ddq.page-style` の動きは変わらない

## 0.1.0（プレリリース、2026-12-20）

ddq CLI を使わない Marketplace 向けの拡張（`ramsesyok.ddq-template-vscode`）として作り直す最初の版。
旧リポジトリ ddq-template 4.0.0-beta3 の拡張とテンプレートから始める。

- 版の付け方を Marketplace に合わせ、数字 3 つの `major.minor.patch` にした（0.1.0 から。テンプレートの版も同じ値）
- **PlantUML をやめた。** ` ```plantuml ` のフェンスは図にならず、コードブロックとして出る。mermaid に書き換えるか、
  描いた SVG を `diagrams/` に置いて画像として貼る。`_quarto.yml` の `ddq.plantuml-server` と `plantuml-config.puml` は使わない
- フィルタ（`design-doc.lua`）は mermaid を描かなくなった。PDF・配布 HTML では、拡張が描いたキャッシュ
  `diagrams/mmd-<キー>.svg` を読むだけで、無ければ拡張の「PDF を作成」「HTML を作成」を案内して止まる。キャッシュと描いた環境の
  照合（`ddq identity`）・`DDQ_BIN`・`DDQ_MERMAID_ENGINE`・`DDQ_DIAGRAM_CACHE` は使わない。キャッシュのキーは変わらない。
  プレビュー（`quarto preview`）の描き方は変わらない
- mermaid を VSCode の Webview で SVG にする処理を入れた（`src/mermaid/`。発行への組み込みはまだ）。描いた SVG の先頭に
  `<!-- ddq <版> engine=webview mermaid=<版> vscode=<版> -->` を書き、mermaid か VSCode の版が変われば描き直す
- **作成・追加・機構の更新・発行を拡張だけで行うようにした（ddq を呼ばない）。** 「PDF を作成」「HTML を作成」は本文の mermaid を
  Webview で描いてから `quarto render` を走らせる。作成・追加は雛形と機構を置くだけで、最後の `quarto render` の確認はしない
- 機構（`_extensions/ddq/`）の版が拡張と違っても発行を止めない。通知して「機構を更新」を出す。新しいコマンド「機構を更新」
  （右クリックにもある）で同梱の版にでき、版が変われば図のキャッシュを捨てる。機構が無い・旧 ddq コマンド用（4.0.0-beta3 まで）の
  ときは、更新してから続けるかを聞く。拡張より新しい版の機構は戻さない
- 「図を変換」は `diagrams/` の `.mmd` を Webview で同じ名前の `.svg` にする（`.puml` は対象外）
- **PDF の余白・外枠・資料番号を「ページ様式」に分けた。** 拡張の既定は枠の無い様式（右上に資料番号、下の中央に「n / N」）になる。
  これまでの会社様式（外枠・資料番号枠・スペック様式の表題欄・社名フッター）は拡張に入れず、リポジトリの
  `styles/` に置いた。外枠様式 `styles/page_border/page-style.typ`（外枠・資料番号枠）とスペック様式
  `styles/spec_border/page-style.typ`（外枠・表題欄・会社名）の 2 つに分け、これまでの `ddq.spec` の切り替えは
  様式のファイルを選ぶことに置き換えた（`ddq.spec` は廃止）。使うには執筆フォルダに写し、`_quarto.yml` に
  `ddq.page-style: page_styles/page_border.typ` のように書く（外枠・資料番号・ページ番号の位置はこれまでの PDF と同じ）。
  `company-ja` / `company-en` はスペック様式だけが使う
- PDF の mermaid の図は、フィルタが自然な大きさ（mm）を渡し、本文幅の 90%（縦長の図はさらに絞る）を超えるときだけ Typst 側で縮める
  ようにした（本文幅はページ様式で変わるため）。字下げのある節や横ページの小さい図が、字下げのぶん縮んだり横ページで拡大されたり
  せず、自然な大きさで出る
- **利用マニュアルをこのリポジトリ（`docs/manual/`）に移し、拡張だけで使う手順に書き直した。** ddq.exe・Edge・PlantUML・
  改訂履歴の記述を外し、ページ様式・機構の更新・PlantUML の移し方・リリースの手順を足した（17 章。改訂履歴の章と CLI の付録は無い）。
  `npm run manual` で拡張の発行と同じ経路で PDF / HTML にする
- **ライセンス表示（`THIRD-PARTY-NOTICES.md`）を VSIX に入るもの（同梱の mermaid.min.js と表エディタの React）だけで作り直した。**
  mermaid の束ね方（`tools/mermaid-bundle`）と表示を作る道具（`tools/third_party.py`）をこのリポジトリに移し、脆弱性検査は
  mermaid に束ねた依存も見るようにした。VSIX から見本（`examples/`）と開発用の道具（`tools/`）を外した
- **リリース CI を入れた**（`.github/workflows/release.yml`）。タグ `v<版>` で検査・本書・VSIX を作り、GitHub Release の下書きに
  VSIX・本書（PDF と HTML の zip）・`SHA256SUMS.txt` を添付する。旧版の「はじめかた」スライド（`template/release-guide.typ`）は消した
- 会社様式を使う見本の執筆フォルダ `examples/company/`（外枠様式）と `examples/company-spec/`（スペック様式）を足した（縦・横・IPO 図のページ。VSIX には入れない）
- 雛形のおすすめの拡張に DDQ Template（`ramsesyok.ddq-template-vscode`）を足し、雛形の説明から ddq コマンドの記述を外した
- **見出し・表・図のラベル一覧と改訂履歴を外した**（検討中の機能のため。コマンド「見出し・表・図のラベルを一覧する」
  「新しい改訂を始める」と `revisions/rev-*.yml` の編集画面は無くなった）。雛形の `revisions/` と `index.qmd` の「改訂履歴」の節も
  外した（「改正履歴一覧表」は手で書く表として残る）。ddq は使わなくなったので、設定 `ddqTemplate.ddqPath` も無くなった
- 執筆フォルダのパスに Windows 版 Quarto が扱えない文字（絵文字・波ダッシュ U+301C など）や 200 文字を
  超える長さがあれば、作成・発行の前に止める
