// ============================================================
//  設計書 共通テンプレート（本体）  (Typst / Quarto の typst バックエンド共用)
//  外部パッケージ不要 = 完全オフライン
//
//  ページの余白・外枠・資料番号・ページ番号は「ページ様式」に分けてある。
//    既定 … _extensions/ddq/page-style-plain.typ（枠なし、ページ番号だけ）
//    差し替え … _quarto.yml の ddq.page-style に執筆フォルダからのパスを書く
//               （typst-show.typ が import して design-doc(style:) に渡す）
//  様式の契約は page-style-plain.typ の先頭を参照。
//   - landscape() : 中身だけ横向きページにする
//   - ipo() : IPO図（機能名/処理名 + 入力/処理/出力 の定型表）
// ============================================================

// 既定のページ様式（design-doc(style:) を省いたとき）。様式は本体を import しないので循環しない。
#import "page-style-plain.typ" as _plain-style

// ============================================================
//  【1】調整パラメータ
//
//  本文の体裁の微調整は原則ここだけを触れば済むようにしてある。
//  下の関数群は、この節の定数を参照するだけ。
//  ページの余白・外枠・資料番号などの様式はここには無い（ページ様式。上の説明）。
// ============================================================
// ============================================================

// ---- フォント ----
// 本文（見出し・表・キャプション・様式の文字も）の書体。Meiryo UI を既定にし、
// 無い環境では Yu Gothic → MS PGothic に落ちる。
// **HTML（design-doc.css の --ddq-sans）と図（mermaid-config.json の fontFamily）も
// 同じ書体にそろえてある。変えるなら 3 か所とも。**
#let JP-SANS = ("Meiryo UI", "Yu Gothic", "MS PGothic")
// コードブロック・インラインコード（```…``` と `…`）の書体。
// 満たしたい条件は2つ:
//   (a) 完全な等幅 … 欧文が和文のちょうど半分幅（10pt なら 5pt / 10pt）。
//       グリッド表や図の例をコードとして貼ったときに桁がそろう。
//   (b) `\` がバックスラッシュの字形で出る（円記号 `¥` にならない）。
//
// Windows 標準の書体では、この2つを**1つの書体では両立できない**（実測）:
//   BIZ UDGothic / MS Gothic / MS Mincho / BIZ UDMincho … 等幅だが `\` が `¥`
//   Consolas 0.55em / Cascadia Mono 0.586em / Courier New 0.6em … `\` は出るが
//     和文（1em）の半分でないため、和文混じりで桁がずれる
//   NSimSun / SimSun … 等幅（0.5em）で `\` も出るが、和文が中国語字形になる
//
// **本テンプレートは (a) 等幅を優先し、`\` は `¥` で表示されるのを許容する**
// （Windows 日本語環境の慣習どおりの見え方になる）。ゴシック体で統一され、
// 和文混じりのコードでも桁がそろう。
//
// **注意**: typst には英語のファミリ名で指定する。"BIZ UDゴシック" では一致せず、
// 別の書体にフォールバックして等幅にならない（実測で確認）。
//
// `\` の字形を優先したいときは、次のいずれかに差し替える:
//   ((name: "NSimSun", covers: regex("[ -~]")), "BIZ UDGothic", …)
//       … ASCII だけ NSimSun にする（covers = 書体を使う文字範囲を絞る typst の機能）。
//         等幅と `\` を両立できるが、欧文がタイプライタ体（明朝系）になる。
//   ((name: "Consolas", covers: regex("[ -~]")), "BIZ UDGothic", …)
//       … 欧文は見慣れた Consolas。ただし桁そろえは崩れる。
// HTML（design-doc.css の --ddq-mono）も同じ書体にしてある。
#let MONO = ("BIZ UDGothic", "MS Gothic", "Consolas", "Courier New")

// ---- 線 ----
#let BORDER = rgb("#b0b0b0")   // 本文中の表罫線（様式ではなく中身の罫線）
#let RULE = 0.6pt + black      // IPO 図の罫線（ページ様式からも使える）

// ---- 本文の体裁 ----
#let BODY-SIZE = 10.5pt        // 本文の文字サイズ
#let BODY-LEADING = 0.9em      // 行間
#let PARA-INDENT = 1em         // 段落先頭の字下げ（1文字ぶん）
#let LIST-INDENT = 1em         // 箇条書きの追加字下げ（見出しレベルぶんに加えて1文字ぶん）
#let FURNITURE-SIZE = 9pt      // ページ様式の文字（ページ番号など）。ページ様式から使える
// コードの文字サイズ。インラインコード（`…`）は周りの文字と同じ大きさ（本文なら
// BODY-SIZE、表のセルならセルの大きさ）。コードブロックは長いコマンド行の折り返しを
// 減らすため本文より一回り小さくする。HTML（design-doc.css）も同じ比率にしてある。
// （typst は何もしないとコードを周りの 0.8 倍で描く。§本文の体裁 の show raw 参照）
#let CODE-BLOCK-SIZE = 9.5pt
// 表紙・目次の文字サイズ（cover: true の表紙、toc: true / design-toc() の目次見出し）
#let COVER-TITLE-SIZE = 24pt
#let COVER-SUBTITLE-SIZE = 13pt
#let COVER-AUTHOR-SIZE = 11pt
#let TOC-TITLE-SIZE = 16pt
#let IPO-SIZE = 10pt           // IPO 図の文字サイズ（表番号は IPO-NUM-SIZE）
#let TBL-CAP-GAP = 0.45em      // .tbl のキャプション行と列見出しの間隔（_tbl-auto）

// 番号付きリスト（enum）の各段の書式（1〜5 段目）。既定は規格 表Ｂ.４ の細別番号。文書ごとに
// 変えるときは _quarto.yml の ddq.list-numbering（検査は design-doc.lua の list_numbering）。
//   - "(ア)" はアイウエオ順、"(イ)" はイロハ順になる（Typst の numbering の決まり）。
#let LIST-NUMBERING = ("(1)", "①", "(ア)", "a)", "(a)")
// 入れ子の深さで書式を切り替える採番。full: true と併用し、各段は自分の階層の記号だけを
// 表示する（① を (2)① のように親番号と連ねない）。6 段目以降は 5 段目の書式を繰り返す。
#let _enum-numbering(patterns) = (..n) => {
  let nums = n.pos()
  numbering(patterns.at(calc.min(nums.len(), patterns.len()) - 1), nums.last())
}

// 見出しの文字サイズ（h1〜h5）。採番の書式は【3】の set heading を参照。
// 現在は全レベル 10.5pt（本文と同サイズ）。レベルごとに変えたいときは各値を戻す。
// 規格（1.1.1.1.1）に合わせ 5 段まで対応する。
#let HEAD-SIZES = (10.5pt, 10.5pt, 10.5pt, 10.5pt, 10.5pt)
#let HEAD-INDENT-STEP = 1em    // 見出しの字下げ量。レベル n を (n-1) 段字下げする
                               // （L1=0, L2=1, L3=2, L4=3, L5=4。1em はその見出しの1文字ぶん）

// ---- 図の幅（PDF）----
// design-doc.lua は mermaid の図の幅を自然な大きさ（mm）で渡す。本文に貼るときの上限が2つある
// （show image。図の幅は本文幅＝そのときの容器の幅に対する %）。
// (1) 縦長すぎる図の切れ: そのまま 90% で貼ると高さが本文領域を超えて枠からはみ出す（実測）。
//     A4 縦の本文領域（168 x 246mm）で、幅 90% = 151mm のとき高さ 234mm を超えると収まらない
//     → 縦横比の上限 ≒ 1.55。これを超える図は幅を絞る（下限 20%）。
// (2) 本文幅いっぱいまでは使わない（90%）。小さい図は自然な大きさのまま出す（引き伸ばさない）。
#let FIG-W-PCT = 90
#let FIG-MAX-ASPECT = 1.55
// ---- IPO 図の枠割り ----
// 上段（機能名/処理名）: ラベル幅・値幅・ラベル幅・残り
#let IPO-TITLE-COLS = (24mm, 72mm, 24mm, 1fr)
#let IPO-TITLE-ROW = 8.5mm
#let IPO-NUM-ROW = 5mm      // 最上部「表番号」の領域高さ（表番号とIPO表の間隔を決める）
#let IPO-NUM-SIZE = 10.5pt  // 表番号の文字サイズ
// 下段（入力/処理/出力）: 列比。処理欄に mermaid を置くので中央を広く取る。
// **この比は design-doc.css の .ipo-frame の grid-template-columns と揃えること**
// （HTML 側の見た目が PDF とずれる）。
#let IPO-COLS = (1fr, 4.9fr, 1.1fr)
#let IPO-HEAD-ROW = 8mm     // 「入力/処理/出力」の見出し行の高さ
#let IPO-INSET = (x: 2.5mm, y: 2mm)
#let IPO-HEAD-TRACKING = 3pt
// 上段と下段の table を隙間なく繋ぐ。罫線1本ぶん（0.6pt）重ねる。
#let IPO-STACK-OVERLAP = -0.6pt
// 本体（入力/処理/出力の欄）の高さは固定。ページ様式の ipo(meta).height（表番号から
// IPO 枠の下辺までに使える高さ）から、表番号欄・上段・見出し行のぶんを引いて求める（ipo()）。
// ============================================================
//  【2】文書の状態
// ============================================================

// ページ様式（styles の契約: portrait / landscape / ipo）とそれに渡す meta。
// design-doc() が設定し、landscape() / ipo() が読む。state を使うのは、landscape()/ipo() が
// design-doc() の引数を直接見られない（別の呼び出しなので）ため。
#let _style = state("ddq-page-style", none)
#let _meta = state("ddq-page-meta", (:))
// 開始ページ番号（page-start）。design-doc() が設定し、各ページ様式の背景が読む。
#let _page-start = state("design-page-start", 1)
// 開始ページ番号を物理1ページ目に適用する。本文側で counter(page).update() しても、
// 背景層は本文より先に評価されるため1ページ目の番号に反映されず、2ページ目から
// 急に page-start+1 になる。そこで背景層の先頭（番号表示より前）で更新する。
// 縦・横どちらの様式の背景でも最初に呼ぶこと。
#let _apply-page-start() = context {
  if here().page() == 1 { counter(page).update(_page-start.final()) }
}
// 直前の見出しレベルに応じた本文の字下げ段数（L1=0, L2=1, L3=2 …）。
// 各 show heading が更新し、show par が本文段落の左字下げに使う。
#let _sec-indent = state("design-sec-indent", 0)
// 現在の章（レベル1）の中で何個目のレベル2見出しかを数える（1 から）。
// show heading(level 1) が 0 に戻し、show heading(level 2) が +1 する。
// pagebreak-level: 2 のとき「章内で2つ目以降の節」の先頭だけ改ページするために使う。
// counter(heading) ではなく自前で数えるのは、{.unnumbered} 見出しがカウンタを進めない
// ため（番号なし見出しでも改ページの規則は同じに扱いたい）。
#let _h2-index = state("design-h2-index", 0)
// リスト（list/enum）の入れ子ガード。最上位のリストにだけ見出しレベルの字下げを
// 与え、入れ子は Typst 標準のネスト字下げに任せる（見出しレベルぶんを段ごとに
// 重ね掛けして右へ流れるのを防ぐ）。list/enum 共通の1つの状態で管理する。
#let _in-list = state("design-in-list", false)
// IPO 図の入力/出力欄を描いている間だけ真。真のとき箇条書きの追加字下げ（LIST-INDENT）
// を抜いて左端から詰める（定型枠を広く使う。記号は残す）。_list-pad が読み、ipo() が
// 入出力描画区間で立てる。
#let _ipo-tight = state("design-ipo-tight", false)
// 表（.tbl / 素の table）や IPO 図の中を描いている間だけ真。真のとき show par /
// _list-pad は見出しレベルの字下げ（_sec-indent）を 0 とみなす。
// _sec-indent 自体を 0 にして後で戻す方式は「get した値で update する」自己参照になり、
// Typst のレイアウトが収束しない（layout did not converge）ことがあるため、
// 定数（true/false）しか update しないフラグで代用する。
#let _in-tbl = state("design-in-tbl", false)
// 現在の見出しレベル字下げ段数。表・IPO の中では 0。
#let _indent-level() = if _in-tbl.get() { 0 } else { _sec-indent.get() }

// preceding sibling's scope, so it shares its numbered parent's sequence.
#let _section-scopes = state("ddq-section-scopes", (:))
#let _ref-links = state("ddq-ref-links", true)
#let _table-title = state("ddq-table-title", "表")
#let _title-delim = state("ddq-title-delim", "　")

#let _section-prefix(loc) = _section-scopes.at(loc).values().last(default: "")
#let _float-kind(kind) = if kind == table { "quarto-float-tbl" } else if kind == image {
  "quarto-float-fig"
} else { kind }
#let _float-counter(kind, prefix) = counter("ddq:" + _float-kind(kind) + ":" + prefix)
#let _step-float(kind) = context _float-counter(kind, _section-prefix(here())).step()
#let _float-number(kind, loc, next: false) = {
  let prefix = _section-prefix(loc)
  let n = _float-counter(kind, prefix).at(loc).first() + int(next)
  if prefix == "" { str(n) } else { prefix + "-" + str(n) }
}
#let ddq-step-table() = _step-float("quarto-float-tbl")
#let _table-number(loc) = _float-number("quarto-float-tbl", loc)
#let _reference(loc, value) = context {
  if _ref-links.get() { link(loc, value) } else { value }
}
#let _with-supplement(supplement, value) = if supplement in (none, []) { value } else {
  [#supplement #value]
}

#let _heading-numbering(appendix) = (..n) => {
  let nums = n.pos()
  if nums.len() == 1 {
    numbering(if appendix { "付録 A" } else { "1." }, ..nums)
  } else {
    numbering(if appendix { "A.1.1.1" } else { "1.1.1.1" }, ..nums)
  }
}

#let appendices(title, numbered: true, body) = {
  state("appendix-state", none).update(title)
  counter(heading).update(0)
  _section-scopes.update((:))
  set heading(numbering: _heading-numbering(true)) if numbered
  body
}

// 自前採番の表（.tbl・.ipo）を @tbl- で相互参照するためのヘルパ。
// design-doc.lua が @tbl- 参照を #_xref("tbl-x") に置換して呼ぶ（Quarto の crossref は
// フロートにしか効かず、自前採番の表は未解決＝「?」になってしまうため先回りする）。
//   - .tbl / .ipo: 採番位置に置いた <sn-tbl-x> ラベルの location で図表カウンタを読み、
//     キャプションと同じ「表 章.節-連番」を出す（接頭辞は _section-prefix と共有）。
//   - 通常のフロート表（`: cap {#tbl-x}`）: Quarto が付ける <tbl-x> へ ref で委譲し、
//     既存の show ref フック（design-doc 内）が同じ番号を出す。
//   - どちらのラベルも無い（綴り違い等）: build を壊さず赤い「?」を出す。
#let _xref(name, supplement: auto) = context {
  let sn = query(label("sn-" + name))
  if sn.len() > 0 {
    let loc = sn.first().location()
    let prefix = if supplement == auto { _table-title.get() } else { supplement }
    _reference(loc, _with-supplement(prefix, _table-number(loc)))
  } else if query(label(name)).len() > 0 {
    ref(label(name), supplement: supplement)
  } else {
    text(fill: red)[?#name]
  }
}

// 文書の番号付きリストの書式（ddq.list-numbering）。design-doc() が設定し、_num-ref が読む。
#let _list-numbering = state("design-list-numbering", LIST-NUMBERING)

// 番号付きリストの項目への参照（@num-x）。design-doc.lua が参照を #_num-ref("num-x") に、
// 項目の先頭に #metadata((depth: 段, n: 番号))<num-x> を置く。記号は本文のリストと同じ
// _enum-numbering で作る（段だけ渡せばよいので、親の番号は 1 で埋める）。自分の段の記号
// だけを出す（「(3)」「②」）。見つからない（綴り違い等）ときは _xref と同じく赤い「?」。
#let _num-ref(name) = context {
  let hit = query(label(name))
  if hit.len() > 0 and hit.first().func() == metadata {
    let v = hit.first().value
    let mark = _enum-numbering(_list-numbering.get())
    _reference(hit.first().location(), mark(..((1,) * (v.depth - 1)), v.n))
  } else {
    text(fill: red)[?#name]
  }
}

// 参照先のページ番号。改訂履歴表の「頁」列など、`#_xref-page("sec-x")`{=typst} で使う。
// _xref と同じ手順で参照先（見出し <sec-x> / 自前採番表 <sn-tbl-x> / フロート図表
// <fig-x> <tbl-x>）の location を求め、そこでページカウンタを読む。_page-start は
// カウンタに反映済みなので、ページ下部に印字される番号と一致する。
// 見つからないときは _xref と同じく build を壊さず赤い「?」を出す。
#let _xref-page(name) = context {
  let sn = query(label("sn-" + name))
  let hit = if sn.len() > 0 { sn } else { query(label(name)) }
  if hit.len() > 0 {
    let loc = hit.first().location()
    link(loc, [#counter(page).at(loc).first()])
  } else {
    text(fill: red)[?]
  }
}

// ============================================================
//  【3】文書全体のセットアップ（本文はポートレート）
//
//  Quarto から使うときは typst-show.typ がフロントマターを引数に渡す。
//  素の Typst から使うときは #show: design-doc.with(...) と書く。
// ============================================================
#let ddq-code-block(body) = {
  set par(justify: false, first-line-indent: 0pt)
  set text(size: CODE-BLOCK-SIZE)
  body
}

#let design-doc(
  title: "設計書", subtitle: "", author: "",
  style: auto,                         // ページ様式（モジュール）。auto = page-style-plain.typ
  // 以下 3 つはページ様式に meta として渡すだけ（本体は使わない。描くかどうかは様式による）
  doc-number: "",
  doc-revision: "",                    // 改訂記号（A〜Z / NC）。既定は空
  company-ja: "", company-en: "",      // 会社名（日本語/英語。既定の様式は使わない）
  cover: false,                        // 表紙（タイトルページ）を出すか。既定は出さない
  page-start: 1,                       // 開始ページ番号。表紙・前書きを別文書で作り、その
                                       // 続きとして綴じるときに使う。既定 1（＝1から振る）
  toc: false, toc-title: "目 次", toc-depth: 3,
  toc-placed: false,                   // 目次を本文中に置いた（design-doc.lua が前付けの後ろに
                                       // #design-toc() を差し込んだ）か。true なら先頭に出さない
  list-numbering: LIST-NUMBERING,      // 番号付きリストの 1〜5 段目の書式
  pagebreak-level: 1,                  // 見出しの先頭で自動改ページする最深レベル。
                                       // 0=しない、1=章(h1)、2=章と節(h2。ただし各章で
                                       // 2つ目以降の節のみ)。既定 1
  body-font: JP-SANS, font-size: BODY-SIZE, line-stretch: 1, language: "ja",
  code-font: MONO, numbered-headings: true, number-depth: 5,
  reference-links: true, table-title: "表", title-delim: "　",
  body,
) = {
  set document(title: title, author: author)
  _ref-links.update(reference-links)
  _table-title.update(table-title)
  _title-delim.update(title-delim)
  // ページ様式と、様式に渡す meta。横ページ・IPO（landscape()/ipo()）は state 経由で読む。
  let style = if style == auto { _plain-style } else { style }
  let meta = (title: title, doc-number: doc-number, doc-revision: doc-revision,
    company-ja: company-ja, company-en: company-en)
  _style.update(style)
  _meta.update(meta)
  // 開始ページ番号。表紙・前付けを別文書で作り、その続きとして綴じるときに使う
  // （前付けが4ページなら page-start: 5）。適用は背景層の _apply-page-start() が行う。
  // フッターの "n / N" の N は counter(page).final()＝最終ページの番号だから、
  // ずらせば N は綴じ上がり全体の総ページ数と一致する。
  _page-start.update(page-start)
  _list-numbering.update(list-numbering)
  // 縦ページの余白と背景（外枠・資料番号・ページ番号など）はページ様式が決める。
  // 背景は本文の流し込みに影響しない層。開始ページ番号は様式の背景より先に適用する。
  let page-of = (style.portrait)(meta)
  set page(
    paper: "a4", columns: 1,
    margin: page-of.margin,
    header: none,
    footer: none,
    background: { _apply-page-start(); page-of.background },
  )
  // 図の幅（【1】の FIG-*）。design-doc.lua は mermaid の図に自然な幅（mm）を付けて渡す。
  // 幅が実寸の画像だけを、容器の幅に対する上限に収める（% や auto の画像は触らない）。
  // pandoc の width: 52.3mm は relative（52.3mm + 0%）として届く。
  let fixed(w) = type(w) == length or (type(w) == relative and w.ratio == 0%)
  show image: it => if not fixed(it.width) { it } else { layout(size => {
    let natural = measure(it)
    let pct = FIG-W-PCT
    let aspect = natural.height / natural.width
    if aspect > FIG-MAX-ASPECT {
      pct = calc.max(20, calc.round(FIG-W-PCT * FIG-MAX-ASPECT / aspect))
    }
    let cap = size.width * pct / 100
    if natural.width <= cap { it } else { scale(cap / natural.width * 100%, reflow: true, it) }
  }) }
  set text(font: body-font, size: font-size, lang: language)
  // 段落の先頭を1文字字下げ。all: true で見出し直後の段落も字下げする（和文の作法）。
  set par(justify: true, leading: line-stretch * BODY-LEADING,
    first-line-indent: (amount: PARA-INDENT, all: true))
  // 本文段落を、直前の見出しレベルと同じ位置から始める（見出し配下の本文をレベルぶん
  // 字下げ）。字下げ段数は _sec-indent（各 show heading が更新）。見出し自身は各
  // show heading の inset で字下げ済み。表・図キャプションなど段落でない要素や
  // セル内の段落には影響しない（top-level の段落だけがこの show に掛かる）。
  // リスト項目の本文（子リストを持つ項目は本文が Para 化する）には掛けない。
  // リスト側で位置決め済みなので、掛けるとマーカーと本文の間に隙間が空く。
  show par: it => context {
    if _in-list.get() { it } else { pad(left: _indent-level() * HEAD-INDENT-STEP, it) }
  }
  // リンク・参照の直後に空の文字列を置く。上の show par のように段落を pad で包むと、
  // リンクだけの段落で Typst 0.15.1 が PDF のタグを組めず、内部エラー
  // 「expected link ancestor in logical tree」で止まる。段落の中身をリンクだけにしなければ
  // 避けられる。空の文字列は幅も改行位置も変えない（h(0pt) や結合子は行分割に関わるので使わない。
  // metadata や [] では避けられない）。Typst 側で直ったら外してよい。
  // 中身がブロック（生の Typst で書いた #link(…, block[…]) など）のときは、後ろに空の段落が
  // できて余白が増えるため足さない（ブロックならもともとこのエラーにならない）。
  show link: it => if it.body.func() in (block, image, table, grid, figure) { it } else { it + text("") }
  show raw: set text(font: code-font, size: 1.25em)
  show raw.where(block: true): it => ddq-code-block(it)

  // 箇条書き（list/enum）は「最上位のリストだけ」を見出しレベルぶん＋LIST-INDENT
  // 字下げする（段落の先頭字下げと頭を揃える）。入れ子のリストには重ね掛けせず、
  // Typst 標準のネスト字下げに任せる（重ね掛けすると段ごとに右へ流れてしまう）。
  // _in-list は入れ子判定用の共有フラグ。update の順序（true → 中身 → false）で、
  // 中身のリストは _in-list=true を見て追加の pad を掛けない。
  let _list-pad(it) = context {
    if _in-list.get() { it } else if _ipo-tight.get() {
      // IPO の入出力欄では字下げせず左端から詰める（記号は ipo() 側で none）。
      _in-list.update(true)
      it
      _in-list.update(false)
    } else {
      _in-list.update(true)
      pad(left: _indent-level() * HEAD-INDENT-STEP + LIST-INDENT, it)
      _in-list.update(false)
    }
  }
  show list: it => _list-pad(it)
  show enum: it => _list-pad(it)
  // 表のセル内のリストには見出しレベルの字下げを効かせない。セルは本文の字下げ体系と
  // 無関係で、見出しが深いほど右へ流れて狭いセルを圧迫するため（IPO の入出力欄と同じ
  // 考え方）。追加字下げ（LIST-INDENT = 1文字ぶん）だけ残し、HTML 側の
  // 「td/th の中の ul/ol は padding-left: 1.2em」（design-doc.css）と見た目を揃える。
  // 段落（show par）は元から top-level だけに掛かるのでセル内は影響を受けない。
  // ipo() も自前で _in-tbl を立ててから table を組む。
  // 字下げの無効化は _in-tbl フラグで行う（_sec-indent を 0 にして戻す方式は
  // 自己参照になりレイアウトが収束しないことがある。_in-tbl の定義を参照）。
  // あわせて**セル内は両端揃えにしない**。セルは幅が狭く、ファイル名・コマンドなど
  // 途中で折り返せない語が入ると、その行だけ字間が大きく開いて読みにくくなる
  //（例「<執 筆 フ ォ ル ダ>/chapters/…」）。列の揃え指定（`:---`）は最終行の寄せを
  // 決めるだけで両端揃えは止まらないため、ここで par 側を切る（実測で確認）。
  // 本文の段落は justify: true のまま（和文の作法）。
  show table: it => {
    _in-tbl.update(true)
    set par(justify: false)
    it
    _in-tbl.update(false)
  }
  // 番号付きリストの採番を細別番号（深さ連動）にする。
  set enum(full: true, numbering: _enum-numbering(list-numbering))

  set heading(numbering: if numbered-headings { _heading-numbering(false) } else { none })
  show heading.where(level: 1): set heading(numbering: none) if number-depth < 1
  show heading.where(level: 2): set heading(numbering: none) if number-depth < 2
  show heading.where(level: 3): set heading(numbering: none) if number-depth < 3
  show heading.where(level: 4): set heading(numbering: none) if number-depth < 4
  show heading.where(level: 5): set heading(numbering: none) if number-depth < 5
  show heading.where(level: 6): set heading(numbering: none) if number-depth < 6
  let mark-heading(it) = context {
    let depth = it.level
    let prefix = if numbered-headings and it.numbering != none and depth <= number-depth and depth <= 5 {
      let nums = counter(heading).at(it.location()).slice(0, depth)
      let first = if state("appendix-state", none).at(it.location()) == none { "1" } else { "A" }
      numbering(((first,) + range(depth - 1).map(_ => "1")).join("."), ..nums)
    }
    _section-scopes.update(scopes => {
      let preceding = scopes.pairs().filter(pair => int(pair.first()) < depth)
      let current = if prefix == none { () } else { ((str(depth), prefix),) }
      (preceding + current).to-dict()
    })
  }
  // 見出しの体裁。サイズは HEAD-SIZES、前後の空きは下の above/below。
  // 左インセットで見出しをレベルごとに字下げ（L1=0, L2=1, L3=2 …段）。
  // 図表カウンタは各レベル（h1〜h5）の先頭でリセットする。図表番号の接頭辞
  // （_section-prefix）がその見出しの深さ「章.節.項…」を出すので、連番も
  // その見出しごとに 1 から振り直す。
  //
  // 見出し先頭の自動改ページは pagebreak-level で制御する（PDF のみ）。
  //   0: 自動改ページしない（手書きの {{< pagebreak >}} だけが効く）
  //   1: 章（レベル1）の先頭で改ページ（既定）
  //   2: 1 に加え、各章で2つ目以降の節（レベル2）の先頭でも改ページ。章直下の最初の節は
  //      章見出しと同じページに残す（章の本文が短い文書向け）。
  // どちらも weak: true なので、ページ先頭（目次直後など）では空白ページを作らない。
  show heading.where(level: 1): it => {
    if pagebreak-level >= 1 { pagebreak(weak: true) }
    mark-heading(it)
    _sec-indent.update(0)
    _h2-index.update(0)
    set text(size: HEAD-SIZES.at(0), weight: "bold")
    block(above: 1.4em, below: 0.8em, inset: (left: 0 * HEAD-INDENT-STEP), it)
  }
  show heading.where(level: 2): it => {
    _h2-index.update(n => n + 1)
    if pagebreak-level >= 2 {
      // update 直後の get() は更新後の値（同じ位置で順に評価される）。
      context { if _h2-index.get() >= 2 { pagebreak(weak: true) } }
    }
    mark-heading(it)
    _sec-indent.update(1)
    set text(size: HEAD-SIZES.at(1), weight: "bold")
    block(above: 1.1em, below: 0.6em, inset: (left: 1 * HEAD-INDENT-STEP), it)
  }
  show heading.where(level: 3): it => {
    mark-heading(it)
    _sec-indent.update(2)
    set text(size: HEAD-SIZES.at(2), weight: "bold")
    block(above: 1em, below: 0.5em, inset: (left: 2 * HEAD-INDENT-STEP), it)
  }
  show heading.where(level: 4): it => {
    mark-heading(it)
    _sec-indent.update(3)
    set text(size: HEAD-SIZES.at(3), weight: "bold")
    block(above: 0.9em, below: 0.4em, inset: (left: 3 * HEAD-INDENT-STEP), it)
  }
  show heading.where(level: 5): it => {
    mark-heading(it)
    _sec-indent.update(4)
    set text(size: HEAD-SIZES.at(4), weight: "bold")
    block(above: 0.85em, below: 0.35em, inset: (left: 4 * HEAD-INDENT-STEP), it)
  }

  set figure.caption(separator: title-delim)
  show figure.where(kind: table): set figure.caption(position: top)
  show figure.where(kind: image): set figure(numbering: _ => context _float-number(image, here()))
  show figure.where(kind: table): set figure(numbering: _ => context _float-number(table, here()))
  show figure.where(kind: "quarto-float-fig"): set figure(numbering: _ => context _float-number("quarto-float-fig", here()))
  show figure.where(kind: "quarto-float-tbl"): set figure(numbering: _ => context _table-number(here()))
  show figure.where(kind: "quarto-float-lst"): set figure(numbering: _ => context _float-number("quarto-float-lst", here()))
  show figure: it => {
    if it.numbering != none and _float-kind(it.kind) in ("quarto-float-fig", "quarto-float-tbl", "quarto-float-lst") {
      _step-float(it.kind)
    }
    it
  }
  show ref: it => {
    let el = it.element
    if (el != none and el.func() == figure and el.numbering != none and
        _float-kind(el.kind) in ("quarto-float-fig", "quarto-float-tbl", "quarto-float-lst")) {
      let loc = el.location()
      let supplement = if it.supplement == auto { el.supplement } else { it.supplement }
      // The figure's location precedes the step inserted by its show rule.
      _reference(loc, _with-supplement(supplement, _float-number(el.kind, loc, next: true)))
    } else if (el != none and el.func() == heading and el.numbering != none and
        it.supplement in ([チャプター], [セクション], [章], [付録])) {
      let loc = el.location()
      let ns = counter(heading).at(loc)
      let appendix = state("appendix-state", none).at(loc) != none
      let first = if appendix { "A" } else { "1" }
      let number = numbering(((first,) + range(el.level - 1).map(_ => "1")).join("."), ..ns)
      let value = if appendix and el.level == 1 { "付録" + number }
        else { number + if el.level == 1 { "章" } else { "節" } }
      _reference(loc, value)
    } else if not reference-links and el != none and el.func() == heading {
      if el.numbering == none { el.body }
      else {
        let number = numbering(el.numbering, ..counter(heading).at(el.location()))
        _with-supplement(if it.supplement == auto { none } else { it.supplement }, number)
      }
    } else { it + text("") }  // show link と同じ回避（標準の参照は show link を通らない）
  }

  // ---- タイトルページ（cover: true のときだけ出す。既定は出さない）----
  // 見出し（heading）にはしない。h1 にすると章カウンタを消費し、
  // 目次にも項目として載ってしまう。
  // 表紙を出さないときは pagebreak も打たない（先頭の空ページを避けるため）。
  if cover {
    align(center + horizon)[
      #text(font: JP-SANS, size: COVER-TITLE-SIZE, weight: "bold", title)
      #v(6pt)
      #if subtitle != "" { text(size: COVER-SUBTITLE-SIZE, fill: rgb("#666"), subtitle) }
      #v(24pt)
      #text(size: COVER-AUTHOR-SIZE, fill: rgb("#666"), author)
    ]
    pagebreak()
  }

  // 目次（toc: true のとき）。章番号・ページ番号・リーダー線は outline が自動生成する。
  // タイトルを block で描画し outline(title: none) を使う。
  // outline(title: content) は内部で heading を生成し採番ルールを消費するため、
  // そのままだと目次タイトルが「1. 目 次」になり以降の章番号が1つずれる。
  //
  // Quarto から使うときは、ふつう design-doc.lua が前付け（index.qmd）の後ろに
  // #design-toc() を差し込み toc-placed: true を渡すので、ここでは出さない
  // （並びは「表紙 → 前付け → 目次 → 本文」）。ここで出すのは、素の Typst から
  // 使うときと、前付けの後ろに章が無いときだけ。
  if toc and not toc-placed {
    show outline.entry.where(level: 1): set block(above: 1.2em)
    block(above: 1.4em, below: 0.8em,
      text(font: JP-SANS, size: TOC-TITLE-SIZE, weight: "bold")[#toc-title])
    outline(title: none, depth: toc-depth, indent: 2em)
    pagebreak()
  }

  body
}

// ============================================================
//  【3.5】本文中の目次（任意の位置に目次を置く）
//
//  toc: true のとき、design-doc.lua が前付け（index.qmd）の後ろに自動で
//    #pagebreak(weak: true)
//    #design-toc(title: <toc-title>, depth: <toc-depth>)
//  を差し込む（並びは「表紙 → 前付け → 目次 → 本文」）。
//  前付けの途中など別の位置に置きたいときは、執筆者がその位置に
//    ```{=typst}
//    #design-toc()
//    ```
//  を書く（このとき design-doc.lua は自動では差し込まない）。
//  この位置より前にある見出しは目次に載らない（後述の after(here())）。
//  前のページの見出しには {.unnumbered} を付ける（前付けと同じ。付けないと
//  章番号を消費して「1. 本書について」になり、以降の章番号がずれる）。
//
//  #outline() をそのまま書かない理由: title 見出しが採番ルールを消費して
//  「1. 目 次」となり、以降の章番号が1つずれる。この関数はタイトルを block で
//  描画して採番を消費しない。
//
//  ::: {.pre-toc} div で囲む方式は採らない。Quarto の book は章ファイル先頭の
//  h1 を div の外へ持ち上げるため、Lua フィルタでは章見出しを捕まえられない。
// ============================================================
//   title  目次タイトル（既定「目 次」）
//   depth  目次に収録する見出しの最大レベル（既定 3）
#let design-toc(title: "目 次", depth: 3) = context {
  show outline.entry.where(level: 1): set block(above: 1.2em)
  block(above: 1.4em, below: 0.8em,
    text(font: JP-SANS, size: TOC-TITLE-SIZE, weight: "bold")[#title])
  // after(here()) で「この目次より後ろ」の見出しだけを収集する。
  // 目次より前（改訂履歴など）の見出しは自動的に載らない。
  outline(title: none, depth: depth, indent: 2em,
    target: heading.where(outlined: true).after(here()))
  pagebreak()
}

// ---- 図ヘルパー（相互参照用ラベルは呼び出し側で <fig-xxx> を付ける） ----
#let jp-figure(content, caption: "") = figure(
  content, caption: caption, kind: image, supplement: [図],
)
#let jp-table(content, caption: "") = figure(
  content, caption: caption, kind: table, supplement: [表],
)

// ============================================================
//  【4】landscape() : 中身だけ横向き様式ページにして、終わったら縦に戻す
//
//  末尾の set page(flipped: false) が「戻す」役。これが無いと以降の本文が
//  全部横になる。余白と背景（ページ番号など）はページ様式の landscape(meta) が決める。
// ============================================================
#let landscape(body) = context {
  let page-of = (_style.get().landscape)(_meta.get())
  set page(
    paper: "a4", flipped: true, columns: 1,
    margin: page-of.margin,
    header: none, footer: none,
    background: { _apply-page-start(); page-of.background },
  )
  body
  set page(flipped: false)
}

// ============================================================
//  【4.5】_tbl-auto() : .tbl の表（PDF）。改ページで割れたら「（i／n）」を自動付与
//
//  design-doc.lua が .tbl の表を  #_tbl-auto(cap: "…", …)[ #table(…) ]  で包んで呼ぶ。
//  Pandoc が出す #table(…) には列見出し行が table.header(…) として入っていて、
//  Typst はこれを改ページのたびに繰り返す。その性質を使い、
//
//    1) 表を show ルールで組み直し、「表 章.節-連番　キャプション（i／n）」を
//       全列 colspan・罫線なしの1行として table.header の先頭に差し込む
//       → キャプションも列見出しと一緒に各ページへ繰り返される
//    2) 繰り返しキャプションに表グループ固有の metadata を置き、その物理ページを
//       集計する。行の途中で割れた場合も、どの列が高いかに依存せず全ページを拾う。
//         i = here().page() − 最初のページ + 1、 n = 最後のページ − 最初のページ + 1
//       n == 1（1ページに収まった）なら「（i／n）」は付けない。
//    3) 各セルを block(breakable: false) で包み、行の途中で改ページしないようにする
//       breakable-rows: true でこれを外せる（1ページに収まらない巨大セルの逃げ道）。
//
//  副次効果: キャプションが表の一部になるので、キャプションだけ前ページに
//  取り残されることが無くなる。
//
//  手動分割（.tbl の中に表を複数書いたとき）は各パートが別々の #table になる。
//  先頭パート（first: true）で専用カウンタを進め、後続パートは同じグループを使う。
//  i／n はパートをまたいだページ通番になる。last は既存の呼び出しとの互換性のため残す。
//
//  numbered: false は .unnumbered（番号なし・キャプションだけ）。図表カウンタは読まない。
//  カウンタの step と <sn-tbl-x> 参照ラベルは design-doc.lua が表の直前に置く
//  （_xref はその位置で番号を読むので、キャプションが表の中へ移っても影響しない）。
//
//  <dd-cap> は表の組み直しの再帰ガード専用。図表採番・相互参照用カウンタとは独立。
// ============================================================
#let _tbl-auto(cap: "", numbered: true, first: true, last: true, breakable-rows: false, body) = {
  let groups = counter("design-doc-table-group")
  if first { groups.step() }
  context {
    // グループは繰り返しヘッダ内で読み直さず、このパートの位置で一度だけ確定する。
    let group = ("design-doc-table-page", groups.get().first())
    show table: it => {
      let ncol = if type(it.columns) == int { it.columns } else { it.columns.len() }
      let kids = it.children
      let header = kids.find(k => k.func() == table.header)
      // 再帰ガード: 組み直した表にもこの show ルールが掛かる。先頭ヘッダ行が
      // キャプション行（<dd-cap> 付き）ならもう処理済みなので素通しする。
      let done = (header != none and header.children.len() > 0
        and header.children.first().has("label")
        and header.children.first().label == <dd-cap>)
      if done { return it }
      let hkids = if header == none { () } else { header.children }
      let rest = kids.filter(k => k.func() != table.header)
      // 行内改ページを禁止する既定動作は維持する（hline/vline は包まない）。
      let is-cell(k) = k.func() != table.hline and k.func() != table.vline
      let wrap(k) = {
        if not is-cell(k) or breakable-rows { return k }
        if k.func() == table.cell {
          let f = k.fields()
          let b = f.remove("body")
          table.cell(..f, block(breakable: false, b))
        } else { block(breakable: false, k) }
      }
      rest = rest.map(wrap)
      // キャプション行（全列 colspan・罫線なし）。各ページの繰り返しごとに i を計算する。
      // inset の top は表の既定（5pt）のまま触らない。既定より小さくすると Typst 0.14 の
      // レイアウトが収束しなくなる（layout did not converge。マニュアルの表で再現）。
      let cap-cell = [#table.cell(
        colspan: ncol, stroke: none, align: center,
        inset: (x: 0pt, bottom: TBL-CAP-GAP),
        text(font: JP-SANS, size: BODY-SIZE, context {
          // metadata も各ページへ繰り返される。現在位置の前後で共通ラベルを探すと、
          // 行内改ページ時に自分の終点を見失い、後続表の範囲を拾って負数になり得る。
          metadata(group)
          let pages = query(metadata.where(value: group)).map(m => m.location().page())
          // 初回レイアウトでは query が空。配置が確定してから通番と総数を出す。
          let suffix = if pages.len() > 0 {
            let s = calc.min(..pages)
            let n = calc.max(..pages) - s + 1
            let i = here().page() - s + 1
            if n > 1 [（#i／#n）]
          }
          if numbered [#_table-title.get() #_table-number(here())#if cap != "" { _title-delim.get() }]
          [#cap#suffix]
        }))<dd-cap>]
      let f = it.fields()
      let _ = f.remove("children")
      table(..f, table.header(cap-cell, ..hkids), ..rest)
    }
    body
  }
}

// ============================================================
//  【5】IPO図（横向き様式ページ + 機能名/処理名 + 入力/処理/出力）
//
//  構造は table 2つを縦に積んだだけ:
//    ┌──────┬────────────┬──────┬──────────┐  ← IPO-TITLE-COLS
//    │機能名│ 受注管理   │処理名│ 受注処理 │     高さ IPO-TITLE-ROW
//    ├──────┴┬───────────┴─┬────┴──────────┤
//    │ 入力  │    処理      │     出力      │  ← IPO-HEAD-ROW
//    ├───────┼──────────────┼───────────────┤
//    │       │              │               │
//    │       │  (mermaid)   │               │     高さ = 様式の ipo(meta).height から逆算
//    └───────┴──────────────┴───────────────┘  ← 列比 IPO-COLS
//
//  2つの table の境目は罫線が二重になるので IPO-STACK-OVERLAP で1本ぶん重ねる。
//  自由な結線が要る場合は process に SVG 画像を貼る
//  （項目単位の配線は自動組版では再現しない方針。CLAUDE.md「既知の限界」参照）。
//
//  qmd から使うときは design-doc.lua が ::: {.ipo} div をこの呼び出しに変換する。
//  執筆者がこの関数を直接書くのは素の Typst（main.typ）のときだけ。
// ============================================================
//  分割（複数パート）: parts に複数の (input:, process:, output:, cap:) を渡すと、
//  同じ表番号を共有したまま横向きページを M 枚出す（パート間は改ページ）。表番号は
//  先頭パートで1回だけ step し、全パートが同じ番号を表示する（表の分割 .tbl と同流儀）。
//  相互参照: ref="tbl-x" を渡すと採番位置に <sn-tbl-x> ラベルを置き、本文 @tbl-x
//  （design-doc.lua が #_xref に置換）から番号を解決できる。
//  parts 省略時は単一パート（後方互換。素の Typst で書くときの input/process/output）。
#let ipo(
  function-name: "", process-name: "",
  caption: "",                       // 表番号の右に付けるタイトル（機能名/処理名とは別）
  ref: "",                           // 相互参照 id（"tbl-x"）。空なら参照ラベルなし
  input: [], process: [], output: [],
  parts: none,                       // ((input:, process:, output:, cap:), …) 各要素=1パート
) = context {
  // parts 省略時は input/process/output を単一パートとして扱う（cap = caption）。
  let parts = if parts == none {
    ((input: input, process: process, output: output, cap: caption),)
  } else { parts }
  let M = parts.len()
  // IPO 内の入力/処理/出力欄は横向き定型枠であり、本文の見出しレベル字下げ
  // （_sec-indent に基づく show par/list/enum の左パディング）を持ち込まない。
  // IPO 本体を描く間だけ _in-tbl を立てる（show par / _list-pad が字下げを 0 とみなす）。
  // 余白・背景と、表番号から IPO 枠の下辺までに使える高さはページ様式の ipo(meta) が決める。
  let page-of = (_style.get().ipo)(_meta.get())
  let body-row = (page-of.height
    - IPO-NUM-ROW - IPO-TITLE-ROW - IPO-HEAD-ROW - IPO-STACK-OVERLAP)
  set page(
    paper: "a4", flipped: true, columns: 1,
    margin: page-of.margin,
    header: none, footer: none,
    background: { _apply-page-start(); page-of.background },
  )
  set text(font: JP-SANS, size: IPO-SIZE)
  // 欄見出し（機能名/処理名/入力/処理/出力）の共通スタイル
  let head(t) = align(center + horizon,
    text(weight: "bold", tracking: IPO-HEAD-TRACKING, t))
  // この IPO を「表」として採番する（図ではなく表。ドキュメントの表と同じ連番列に載る）。
  // step は先頭パートの表番号の位置で1回だけ行い、その位置の値を全パートが表示する。
  // 表番号 + タイトル欄。i==0（先頭パート）だけカウンタを step し、ref があれば
  // 採番位置に <sn-ref> ラベルを置く（_xref がこの location で番号を読む）。
  let num-block(i, p) = block(width: 100%, height: IPO-NUM-ROW, {
    if i == 0 {
      ddq-step-table()
      if ref != "" [#metadata(none)#label("sn-" + ref)]
    }
    align(center + top, context text(size: IPO-NUM-SIZE, top-edge: "cap-height")[
      #_table-title.get() #_table-number(here())#if p.cap != "" [#_title-delim.get()#p.cap]
    ])
  })
  // IPO 本体（2つの table を罫線1本ぶん重ねて接続）
  let body-block(p) = stack(spacing: IPO-STACK-OVERLAP,
    // 上段: 機能名 / 処理名
    table(
      columns: IPO-TITLE-COLS, rows: IPO-TITLE-ROW,
      stroke: RULE, inset: (x: 2mm, y: 0pt),
      head("機能名"), align(horizon, function-name),
      head("処理名"), align(horizon, process-name),
    ),
    // 下段: 入力 / 処理 / 出力（見出しセルだけ inset 0 で中央揃えを効かせる）
    table(
      columns: IPO-COLS, rows: (IPO-HEAD-ROW, body-row),
      stroke: RULE, inset: IPO-INSET,
      table.cell(inset: 0pt, head("入力")),
      table.cell(inset: 0pt, head("処理")),
      table.cell(inset: 0pt, head("出力")),
      align(top, p.input), align(top, p.process), align(top, p.output),
    ),
  )
  // ここから IPO 本体。入出力欄のリスト/段落に見出しレベル字下げを効かせない。
  // さらに入出力欄は定型枠を広く使うため、箇条書きの追加字下げ（LIST-INDENT）を抜いて
  // 左端から詰める（_ipo-tight を立てると _list-pad が字下げを抜く）。ただし記号は残す
  // （複数行に折り返したとき項目の区切りが分かるように。折り返し本文は body-indent の
  //  ぶんだけぶら下がる）。
  _in-tbl.update(true)
  _ipo-tight.update(true)
  // 各パートを1ページずつ描画。2枚目以降は改ページで新しい横向きページに載せる。
  for (i, p) in parts.enumerate() {
    if i > 0 { pagebreak(weak: true) }
    stack(dir: ttb, spacing: 0pt, num-block(i, p), body-block(p))
  }
  // IPO 本体を抜けたので、周囲の見出しレベル字下げ・箇条書き設定を元に戻す。
  _ipo-tight.update(false)
  _in-tbl.update(false)
  set page(flipped: false)
}

// ============================================================
//  【6】callout（.callout-note 等）のアイコンを HTML 版に寄せる
//
//  Quarto が Typst に渡すアイコンは HTML 版と絵柄が違い、とくに
//    note      → fa-info        = 丸の無い裸の "i"
//    important → fa-exclamation = 裸の "!"（実体は ASCII の U+0021）
//  が「ただの文字」に見えて浮く。HTML 側は丸付き（ⓘ / 丸に !）なので、
//  丸付きの字形へ差し替えて PDF と HTML の見た目を揃える。
//  warning / caution / tip は既定でも HTML とほぼ同じ絵柄なので、
//  塗り（solid）だけ HTML に合わせる。
//  ※ caution の HTML アイコンは三角コーンだが Font Awesome Free に無い
//    （Pro 限定）ため、炎のままとする。
//
//  仕組み: Quarto は
//    #callout(..., icon: fa-info(), icon_color: rgb("#0758E5"), ...)
//  の形で呼ぶ。icon から種別は判らないが icon_color が種別ごとに固有
//  （下の CALLOUT-ICONS のキー = quarto の callouts.lua の kColor*）なので、
//  そこから引き当てて icon だけ差し替え、あとは Quarto 既定の callout に
//  委譲する。ブロック構造を変えないので、相互参照付き callout を分解する
//  Quarto 側の show rule もそのまま動く。
//
//  差し替えの適用は typst-template.typ 側で
//    #let callout = with-html-callout-icons(callout)
//  と1行書いて行う。Quarto 既定の callout は definitions.typ で定義され、
//  別モジュールであるこの lib.typ からは見えないため、ここでは「包む関数」
//  だけを提供し、束ね直しは lib.typ を import した先で行う。
//
//  fontawesome の import を関数の中に置いているのは、この lib.typ 単体では
//  外部パッケージに依存しないでおくため（typst の import は遅延評価で、
//  callout を1つも使わない文書ではパッケージを要求しない）。
// ============================================================
#let with-html-callout-icons(base-callout) = (icon: none, icon_color: black, ..args) => {
  // 取り込む名前は1行に並べる（typst の import リストは行を折り返せない）。
  import "@preview/fontawesome:0.5.0": fa-circle-info, fa-circle-exclamation, fa-triangle-exclamation, fa-fire, fa-lightbulb
  let CALLOUT-ICONS = (
    "#0758e5": fa-circle-info(),          // note
    "#cc1914": fa-circle-exclamation(),   // important
    "#eb9113": fa-triangle-exclamation(), // warning
    "#fc5300": fa-fire(solid: true),      // caution
    "#00a047": fa-lightbulb(solid: true), // tip
  )
  base-callout(
    // icon: false 指定のとき Quarto は icon: none を渡す。そのまま無アイコンにする。
    icon: if icon == none { none } else {
      CALLOUT-ICONS.at(lower(icon_color.to-hex()), default: icon)
    },
    icon_color: icon_color,
    ..args,
  )
}
