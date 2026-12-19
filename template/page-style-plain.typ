// ============================================================
//  既定のページ様式（枠なし）  DDQ の PDF 用
//
//  本文を囲む枠は描かず、ページの上に資料番号（doc-number + doc-revision。空なら出さない）、
//  下の中央にページ番号「n / N」だけを置く。横ページ・IPO 図のページも同じ（回転しない）。
//
//  ページ様式の契約（本体 lib.typ の design-doc() / landscape() / ipo() が呼ぶ）:
//    portrait(meta)  → (margin:, background:)   縦ページ（A4 縦）
//    landscape(meta) → (margin:, background:)   横ページ（A4 横。landscape() で囲んだ部分）
//    ipo(meta)       → (margin:, background:, height:)
//                       IPO 図のページ（A4 横）。height は表番号から IPO 枠の下辺までに使える高さ
//  meta は (title:, doc-number:, doc-revision:, spec:, company-ja:, company-en:)。
//  _quarto.yml の ddq: の値で、使うかどうかは様式が決める（この様式は doc-number / doc-revision だけ）。
//  開始ページ番号（ddq.page-start）は本体が背景の先頭で適用するので、様式では扱わない。
//
//  差し替えるには、同じ 3 つの関数を持つ .typ を執筆フォルダに置き、_quarto.yml に
//      ddq:
//        page-style: page-style.typ      # 執筆フォルダからのパス
//  と書く。このファイルを写して書き換えるのが早い。本体を import するなら
//  #import "/_extensions/ddq/lib.typ": JP-SANS のように名前を絞る（このファイルは本体から
//  import されるので、本体を import しない）。
// ============================================================

// 様式の文字。本体の JP-SANS・FURNITURE-SIZE と同じ値（本体を import しないので写してある）。
#let SANS = ("Meiryo UI", "Yu Gothic", "MS PGothic")
#let SIZE = 9pt

// 余白。縦は綴じ代のぶん左を広く取る（本文幅 165mm）。
#let PORTRAIT-MARGIN = (left: 25mm, right: 20mm, top: 25mm, bottom: 25mm)
#let LANDSCAPE-MARGIN = (left: 20mm, right: 20mm, top: 20mm, bottom: 20mm)
// IPO 図は表示領域を広く取る。
#let IPO-MARGIN = (left: 15mm, right: 15mm, top: 18mm, bottom: 15mm)
#let IPO-BOTTOM-GAP = 3mm   // IPO 枠の下辺と下余白の間
// 資料番号・ページ番号を置く位置（用紙の上端・下端から）
#let HEAD-Y = 12mm
#let FOOT-Y = 12mm

// 資料番号（右上）とページ番号（下の中央）。総ページ数は組版後に決まるので context。
#let _furniture(meta, margin) = context {
  set text(font: SANS, size: SIZE)
  let id = meta.at("doc-number", default: "") + meta.at("doc-revision", default: "")
  if id != "" {
    place(top + right, dx: -margin.right, dy: HEAD-Y, id)
  }
  let total = counter(page).final().first()
  place(bottom + center, dy: -FOOT-Y,
    text(number-width: "tabular")[#counter(page).display("1") / #total])
}

#let portrait(meta) = (
  margin: PORTRAIT-MARGIN,
  background: _furniture(meta, PORTRAIT-MARGIN),
)

#let landscape(meta) = (
  margin: LANDSCAPE-MARGIN,
  background: _furniture(meta, LANDSCAPE-MARGIN),
)

#let ipo(meta) = (
  margin: IPO-MARGIN,
  background: _furniture(meta, IPO-MARGIN),
  height: 210mm - IPO-MARGIN.top - IPO-MARGIN.bottom - IPO-BOTTOM-GAP,
)
