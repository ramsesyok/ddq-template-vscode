# 拡張とフィルタの取り決めの期待値（QA-01）

拡張（TypeScript）とフィルタ（Lua）が同じ規則で扱うものの期待値。

| ファイル | 中身 | 読む試験 |
|---|---|---|
| `diagrams.json` | 図のキャッシュ（GEN-02）。mermaid の原稿 → フィルタが受け取るコード → キー。SVG の先頭コメントでの照合と、先頭に書く 1 行の形（PlantUML の項目は旧版の記録として残っている。読む試験は無い） | `src/mermaid/plan.test.ts`（拡張が原稿から取り出すコードとキーが、フィルタと同じになること） |
| `merge-cols.json` | `.tbl` の merge-cols の結合（GEN-02）。原稿とボディ行ごとの rowspan | `src/tableEditor/formats/mergeCols/contract.test.ts` |
| `chapters.json` | `_quarto.yml` の章の並び（GEN-01・H-01）。`postprocess-html.js` が本の順に番号を振るときの並び | いまは無い（旧 CLI の `cli/tests/filter_contract.rs` が読んでいた。HTML の番号付けの試験を足すときに使う） |

ddq CLI（Rust）と拡張の両方が同じファイルを読んでいたころの名残で「契約」と呼んでいる。CLI を外したので
（docs/pure-extension-study.md）、いまは拡張とフィルタ（`template/design-doc.lua`）の取り決めの期待値。
`tag` / `rev` の期待値（`manuscript.json`・`tag-list*.json`・`tag-applied.json`・`rev-*.json`・`cli.json`）は、
改訂履歴・ラベル付けを見送ったので消した（2026-12-19）。

## 採取の記録

| 日付 | exe | 内容 |
|---|---|---|
| 2026-11-22 | HEAD `17ed32e` の release ビルド（`ddq 3.1.0-pre1`）。保管版 3.1.0-pre1・3.0.0 の `ddq.exe` も同じ出力 | 初回採取 |
| 2026-11-22 | 保管版 2.4.4 の `ddq.exe` | `tag-list.2.4.4.json`。HEAD との差は `edit.original` の有無だけ |
| 2026-11-22 | （exe は使わない。下の「図・表の期待値の決め方」） | `diagrams.json`・`merge-cols.json` の初回作成 |
| 2026-11-22 | （exe は使わない。下の「章の並びの期待値の決め方」） | `chapters.json` の初回作成 |
| 2026-11-23 | （exe は使わない。下の「章の並びの期待値の決め方」） | `chapters.json` に部の扉ページ・付録を先に書く・付録の中の部のケースと `part_files` を足し、全ケースの正解を `quarto inspect` の `files.input` に照らし直した（すべて一致。外部レビュー H-01） |
| 2026-11-23 | （exe は使わない。同上） | `chapters.json` にフロー形式・`book.references`・後ろに書いた index のケースと、対応付けの項目で `chapters:` を `part:` より先に書くケースを足し、`references` を足した。全 9 ケースが `files.input` と一致 |
| 2026-11-23 | （exe は使わない。同上） | `chapters.json` にフロー形式の対応付け `{part: …, chapters: […]}`（列の中も）・`href:`・`file:` の項目・部の項目に `href:`・`file:` も書くケースを足し、`part_hrefs` を足した（利用者の判断「Quarto に合わせて読む」）。全 13 ケースが `files.input` と一致し、`part_hrefs` のケースは `quarto render` の番号・付録の記号とも一致 |
| 2026-11-22 | （exe は使わない。下の「改訂ファイルの値の期待値の決め方」） | `rev-values.json` の初回作成 |
| 2026-11-22 | （exe は使わない。IO-01 で BOM を保持すると決めた（利用者の承認）ので規則から足した） | `tag-applied.json` の `chapters/02/index.qmd`（原稿に BOM がある）の先頭に BOM を足した。ほかは採取したまま |

期待値を変えたら、上の表に理由と exe の版を足す。**既存の期待値を黙って上書きしない**
（出力が変わったこと自体が、拡張側の対応が要るかどうかを判断する材料になる）。

## 図・表の期待値の決め方（GEN-02）

Rust・Lua・TypeScript のどの実装の出力も期待値に使わない。

- mermaid のコード … 原稿を Quarto 同梱の Pandoc（`pandoc -f markdown -t json`）に読ませ、
  `CodeBlock` の text を取ったもの（フィルタが受け取るのはこれ）。```` ```{mermaid} ```` は
  Quarto が直してから渡すので、素の Pandoc では試さない（`quartoOnly`。コードは手で書いた）
- キー … `hashlib.sha1("\n\0\n".join([版, "mermaid", エンジン, 設定(LF), コード]).encode()).hexdigest()[:16]`
  （PlantUML は `[版, "plantuml", ソース]`）。版は `version`（試験では `.template-version` に書く）
- PlantUML のソース・先頭コメントの照合・表の rowspan … design-doc.lua のコメントに書かれた規則から手で決めた

**既知の差**は期待値の側に印を付けて固定している。直したら印を外す（試験が差の消えたことを知らせる）。
mermaid のタブ（`rustDiffers`）・CRLF の設定（`luaWindowsOnly`）・merge-cols の `"ALL"`・`""`・旧 `.merge-rows`
（`tsDiffers`）は 2026-11-23 に直して印を外した（`docs/refactoring-progress.md` の「GEN-02 の既知の差を直す」）。

| 印 | 中身 |
|---|---|
| `rustDiffers`（PlantUML・`@start` の前の空白） | Rust の `assemble_source` は落とし、Lua は残す。Rust はこれでキーを作らない（`ddq diagrams` が `.puml` を送るときだけ）ので図の名前は変わらない |
| `tsDiffers`（merge-cols・書式つきのセル） | 表エディタの表示だけが文書の出力と違う。拡張はセルの原文で比べ、Lua は `pandoc.utils.stringify` の文字で比べる |

## 章の並びの期待値の決め方（GEN-01）

ddq（Rust）・postprocess-html.js のどちらの出力も期待値に使わない。

- `cases` … 各 `_quarto.yml` を一時フォルダに置き、並びに出てくるファイルと `part_files` を見出しだけの中身で作って
  `quarto inspect` を通し、`files.input`（Quarto が描く入力の並び）を、章（`chapters`。index が先頭）・
  `book.references` のページ（`references`。あるケースだけ）・付録（`appendices`）に分けたもの。逆斜線は `/` に揃える（両実装ともパスの区切りを `/` にする）。2026-11-22 の初回は
  `config.book` を書かれた順に並べた（PyYAML の読みとも一致）が、それでは部の扉ページが抜け、付録を先に書くと
  付録が先になる（外部レビュー H-01）。2026-11-23 に全ケースを `files.input` に照らし直した
- `part_files` … `part:` の値のうち、部の扉ページとしてファイルを置くもの。Quarto は値がファイルなら扉ページ
  （番号なしのページ。子の章の前）、無ければ部の題名にする。Rust の単体試験はこの一覧を「ある」とし、
  `filter_contract.rs` はこのファイルを置いてから postprocess-html.js を通す
- `part_hrefs` … 部の題名の項目（`part:` の値がファイルでない）に `href:`・`file:` で書いたページ。Quarto はこれを部のページとして
  番号なしで出し、付録の中なら記号を振らない（`quarto render` の HTML の章の見出しで確かめた）。`filter_contract.rs` は `part_files` と
  合わせて部のページとして扱う（Rust には部のページの区別が無いので単体試験は読まない）
- `items` … YAML の規則から手で決めた。二重引用の中の `\x` だけは改訂ファイルの読み方（DATA-01）と同じく
  「`\\` は `\`、`\"` は `"`、ほかはそのまま」で、YAML（`\t` はタブ）とは違う
