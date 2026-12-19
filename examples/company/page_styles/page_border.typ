// ============================================================
//  外枠様式 page_border（DDQ の PDF 用のページ様式。拡張には同梱しない）
//
//  使い方: このファイルを執筆フォルダに写し、_quarto.yml に
//      ddq:
//        page-style: page_styles/page_border.typ   # 執筆フォルダからのパス
//  と書く。外部パッケージ不要 = 完全オフライン。
//
//  様式（再現目標: 旧版の portrait.pdf / landscape.pdf / ipo-landscape.pdf）
//   - 全ページ: 本文を囲む外枠
//   - 右上: 枠付き資料番号（doc-number + doc-revision）+ ページ「n / N」
//   - 横向きページ: 様式ごと 90°回転（縦綴じのまま回して読む配置）
//  表題欄と会社名を付けるスペック様式は spec_border（styles/spec_border/）。
//
//  ページ様式の契約（本体 _extensions/ddq/lib.typ が呼ぶ）:
//    portrait(meta)  → (margin:, background:)   縦ページ
//    landscape(meta) → (margin:, background:)   横ページ（landscape() で囲んだ部分）
//    ipo(meta)       → (margin:, background:, height:)
//                       IPO 図のページ。height は表番号から IPO 枠の下辺までに使える高さ
//  meta は _quarto.yml の ddq: の値（doc-number / doc-revision / company-ja /
//  company-en）と title。開始ページ番号（page-start）は本体が背景の先頭で適用するので、
//  ここで扱わなくてよい。
// ============================================================

// 本体の書体・罫線・様式の文字サイズを使う（変えるなら本体の【1】）。
#import "/_extensions/ddq/lib.typ": JP-SANS, RULE, FURNITURE-SIZE

// ============================================================
//  【1】調整パラメータ
//
//  寸法の考え方（A4 縦 = 210 x 297mm）:
//
//      0                                              210mm
//      ┌──────────────────────────────────────────────┐
//      │        ┌─ FRAME-P-POS.x = 23mm               │
//      │        ↓                                     │
//      │        ┌────────────[資料番号 SD-xxx  1/10]  │ ← 枠の上辺に接地
//      │        │←── FRAME-P-SIZE.width = 178mm ──→│  │   (dy = y - 枠の高さ)
//      │        │                                  │  │
//      │  28mm  │   ← PAGE-P-MARGIN.left = 28mm    │  │  本文は外枠の
//      │ ←───→ │      （枠より 5mm 内側）          │  │  内側 5mm（上下左右）
//      │        │                                  │  │
//      │        │  FRAME-P-SIZE.height = 256mm     │  │
//      │        └──────────────────────────────────┘  │
//      └──────────────────────────────────────────────┘
//
//  縦は上 27mm・下 14mm（297 - 27 - 256）で非対称。
//  左右も非対称で 左 23mm・右 9mm（210 - 23 - 178 = 9）。
//
//  横向き（landscape / ipo）は A4 横 = 297 x 210mm。様式ごと 90°回転する。
//  縦綴じのまま用紙を回して読む配置なので、資料番号を右端に縦置きする。
//
//      0                                                        297mm
//      ┌──────────────────────────────────────────────────────────┐
//      │     ┌─ FRAME-L-POS = (x: 14mm, y: 23mm) 外枠の左上        │
//      │     ↓                                            資  │    │ ← 資料番号は
//      │     ┌──────────────────────────────────────────┐  料  │    │   外枠の右辺に
//      │     │←─ FRAME-L-SIZE.width = 256mm ───────────→│  番  │    │   接して 90°縦置き
//      │     │                                          │  号  │    │   起点 dy =
//      │     │    FRAME-L-SIZE.height = 178mm            │      │    │   上辺 = 外枠上+DOCNUM-L-TOP
//      │     └──────────────────────────────────────────┘      │    │
//      └──────────────────────────────────────────────────────────┘
//
//  資料番号は「外枠の右辺に接する」= FRAME-L-POS.x + FRAME-L-SIZE.width の位置。
//  左右は 14mm・27mm（297 - 14 - 256 = 27）、上下は 23mm・9mm（210 - 23 - 178 = 9）で非対称。
//  これは A4 縦の外枠を時計回りに 90°回転した配置に一致する（左←下, 上←左, 右←上, 下←右）。
//  本文余白は枠より内側で、表向き = PAGE-L-MARGIN、IPO 図 = PAGE-IPO-MARGIN と別値。
// ============================================================

#let FRAME = 0.8pt + black     // 様式の外枠。太さを変えるならここ

// ---- 縦ページ（ポートレート）----
// 本文は外枠の内側 5mm に流し込む（外枠と本文の間隔を上下左右で 5mm に統一）。
//   左 = 外枠左23 + 5 = 28 / 右 = 210 - (外枠右201 - 5) = 14
//   上 = 外枠上27 + 5 = 32 / 下 = 297 - (外枠下283 - 5) = 19
#let PAGE-P-MARGIN = (left: 28mm, right: 14mm, top: 32mm, bottom: 19mm)  // 本文の余白
#let FRAME-P-POS = (x: 23mm, y: 27mm)                    // 外枠の左上
#let FRAME-P-SIZE = (width: 178mm, height: 256mm)        // 外枠の大きさ

// ---- 資料番号の欄（見た目は縦横で共通、寸法・位置は縦横で分離）----
#let DOCNUM-INSET = (x: 3.5mm, y: 1.65mm) // 資料番号枠の内側の余白（y が枠の高さを決める）
#let DOCNUM-SIZE = 14pt                   // 枠内の文字サイズ（これも枠の高さに効く）
// 上記の組合せで枠の高さ（A4横では幅）は約 7mm（Yu Gothic 実測）。
#let DOCNUM-PAGE-GAP = 5mm                // 資料枠とページ番号 n / N の間隔
//   ↑ これを増やすとページ番号欄が外枠の縁側へ寄る（外枠との隙間が縮む）。
#let DOCNUM-PAGE-DIGITS = 4               // ページ番号 n / N の想定最大桁数
#let DOCNUM-PAGE-WIDTH = 20mm             // ページ番号欄の幅（右寄せ・固定幅）。
// 欄を固定幅＋右寄せにし、総数 N を DIGITS 桁ぶんの幅へ右空白詰め（数字幅の空白）する
// ことで "/" の位置と欄の右端を安定させ、"/" と総数の間隔も一定にする。
// 欄の右端は資料枠のすぐ右で外枠内に収まる。
// 資料枠の幅・位置（縦横で独立して調整できるよう分離）:
#let DOCNUM-P-WIDTH = 45mm                // A4縦: 資料枠の幅
#let DOCNUM-P-LEFT  = 105mm               // A4縦: 外枠の左端から資料枠の左端まで
// A4横: 資料枠は 90°回転して置くので、この「幅」は用紙上では高さ方向になる。
// 45mm = A4縦の DOCNUM-P-WIDTH と一致 → 縦を 90°回転した姿にそろう。
#let DOCNUM-L-WIDTH = 45mm                // A4横: 資料枠の幅（回転後は高さ）

// ---- 横ページ（landscape / IPO 共通の様式）----
#let FRAME-L-POS = (x: 14mm, y: 23mm)
#let FRAME-L-SIZE = (width: 256mm, height: 178mm)
#let DOCNUM-L-TOP = 105mm   // 外枠の上端から資料枠の上端まで（回転後の上辺位置）

// ---- 横ページの本文余白 ----
// landscape も外枠の内側 5mm に統一（A4縦の PAGE-P-MARGIN を時計回りに 90°回転した値）。
//   左 = 外枠左14 + 5 = 19 / 右 = 297 - (外枠右270 - 5) = 32
//   上 = 外枠上23 + 5 = 28 / 下 = 210 - (外枠下201 - 5) = 14
//   （left←下, top←左, right←上, bottom←右 の対応で縦と一致）
// IPO は枠いっぱいを使う別値（PAGE-IPO-MARGIN）で、ここは変更しない。
#let PAGE-L-MARGIN = (left: 19mm, right: 32mm, top: 28mm, bottom: 14mm)
// IPO は表示領域を広く取るため左右を外枠の内側 3mm まで詰める（上は 5mm）。
// 左右は fr 列で本文幅に追従するのでここで決まるが、下辺（表の下端）は
// IPO-BODY-ROW（固定高さ）で決まる → 下の隙間は IPO-BOTTOM-GAP 側で調整する。
// bottom は表の下辺をクリップしないための余白（隙間量そのものは決めない）。
//   左 = 外枠左14 + 3 = 17 / 右 = 297 - (外枠右270 - 3) = 30 / 上 = 外枠上23 + 5 = 28
#let PAGE-IPO-MARGIN = (left: 17mm, right: 30mm, top: 28mm, bottom: 9mm)

// IPO 図の表の下辺は、外枠の下辺から IPO-BOTTOM-GAP だけ内側に来るようにする
// （本体は ipo(meta).height から本体の高さを逆算する）。
#let IPO-BOTTOM-GAP = 3mm   // 外枠の下辺と IPO 枠の下辺の隙間

// ============================================================
//  【2】様式パーツ（資料番号の欄）
// ============================================================

// 数字の後ろに数字幅の空白（U+2007）を足して指定桁ぶんの幅に揃える（右空白詰め）。
// ASCII 空白と違い Typst で連続空白が畳まれず、tabular 数字と組めば
// 「/」と総数の間隔が桁数によらず一定になる（総数は「/」直後に左寄せ）。
#let _pad-num(n, digits) = {
  let s = str(n)
  s + "\u{2007}" * calc.max(0, digits - s.len())
}

// ---- 資料番号の欄 + ページ番号 n / N ----
// 縦ページでは右上に水平、横ページでは右端に 90°回転して置かれる。
// 中身は同じなのでこの1つを使い回す。ラベル文字は付けず、番号だけを枠内に置く。
//   [SD-2026-001]  3 / 10
//    └─ 枠あり ─┘  └ 枠なし
// ページ番号欄は固定幅＋右寄せ。総数 N を DOCNUM-PAGE-DIGITS 桁ぶんへ右空白詰めし、
// tabular 数字にすることで "/" の位置・"/" と総数の間隔を安定させる（4桁まで対応）。
// 総ページ数は counter(page).final() で組版後に確定するため context が要る。
#let _pagenum-box() = context {
  set text(font: JP-SANS, size: FURNITURE-SIZE)
  let total = counter(page).final().first()
  box(width: DOCNUM-PAGE-WIDTH, inset: (y: DOCNUM-INSET.y),
    align(right, text(number-width: "tabular")[
      #counter(page).display("1") / #_pad-num(total, DOCNUM-PAGE-DIGITS)
    ]))
}

#let _docnum-strip(doc-number, box-width: auto) = stack(dir: ltr, spacing: DOCNUM-PAGE-GAP,
  box(width: box-width, stroke: RULE, inset: DOCNUM-INSET,
    align(center, text(font: JP-SANS, size: DOCNUM-SIZE)[#doc-number])),
  // ページ番号は枠外。固定幅の欄に右寄せ。
  _pagenum-box(),
)

// ============================================================
//  【3】ページ様式の契約
// ============================================================

// 縦ページ。外枠と資料番号は「背景」層に描く。本文の流し込みに影響させないため。
// 資料番号は枠の下辺が外枠の上辺に接地するよう measure() で高さを測って引く
// （文字サイズや inset を変えても接地が保たれる）。
#let portrait(meta) = (
  margin: PAGE-P-MARGIN,
  background: context {
    place(top + left, dx: FRAME-P-POS.x, dy: FRAME-P-POS.y,
      rect(width: FRAME-P-SIZE.width, height: FRAME-P-SIZE.height, stroke: FRAME))
    // 資料番号（番号 + 改訂記号）+ ページ番号を外枠の左端から DOCNUM-P-LEFT、上辺に接地。
    let strip = _docnum-strip(meta.doc-number + meta.doc-revision, box-width: DOCNUM-P-WIDTH)
    let h = measure(strip).height
    place(top + left, dx: FRAME-P-POS.x + DOCNUM-P-LEFT, dy: FRAME-P-POS.y - h, strip)
  },
)

// ---- 横向きページの様式（枠・資料番号を 90°回転で配置） ----
// 縦綴じのまま用紙を回して読む配置なので、資料番号を右端に縦置きする。
// 資料番号の枠は外枠の右辺に接する（原紙準拠）ため、x は
// 「外枠の左端 + 外枠の幅」で求める。外枠を動かせば資料番号も追従する。
#let _side-furniture(meta) = {
  place(top + left, dx: FRAME-L-POS.x, dy: FRAME-L-POS.y,
    rect(width: FRAME-L-SIZE.width, height: FRAME-L-SIZE.height, stroke: FRAME))
  place(top + left, dx: FRAME-L-POS.x + FRAME-L-SIZE.width,
    dy: FRAME-L-POS.y + DOCNUM-L-TOP,
    rotate(90deg, reflow: true,
      _docnum-strip(meta.doc-number + meta.doc-revision, box-width: DOCNUM-L-WIDTH)))
}

// 横ページ（A4 横）。様式ごと 90°回転して描く。
#let landscape(meta) = (
  margin: PAGE-L-MARGIN,
  background: _side-furniture(meta),
)

// IPO 図のページ。表示領域を広く取るため余白は横ページより詰める（PAGE-IPO-MARGIN）。
// height は「表の下辺が外枠の下辺から IPO-BOTTOM-GAP だけ内側に来る」高さ。上マージンを
// 変えても下の隙間は保たれる（PAGE-IPO-MARGIN.bottom は下辺をクリップしないための余白）。
#let ipo(meta) = (
  margin: PAGE-IPO-MARGIN,
  background: _side-furniture(meta),
  height: FRAME-L-POS.y + FRAME-L-SIZE.height - IPO-BOTTOM-GAP - PAGE-IPO-MARGIN.top,
)
