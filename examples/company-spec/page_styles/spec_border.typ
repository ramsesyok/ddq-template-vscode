// ============================================================
//  スペック様式 spec_border（DDQ の PDF 用のページ様式。拡張には同梱しない）
//
//  使い方: このファイルを執筆フォルダに写し、_quarto.yml に
//      ddq:
//        page-style: page_styles/spec_border.typ   # 執筆フォルダからのパス
//  と書く。外部パッケージ不要 = 完全オフライン。
//
//  様式
//   - 全ページ: 本文を囲む外枠（外枠様式 page_border と同じ位置・大きさ）
//   - 外枠の上部（内側）: 表題欄（スペック/SPECIFICATION・スペック番号・改訂符号）
//   - 表題欄の右上: ページ「n / N」
//   - 外枠の下: 会社名（company-ja / company-en の 2 行）
//   - 横向きページ: 様式ごと 90°回転（縦綴じのまま回して読む配置）
//  資料番号の枠だけを付ける外枠様式は page_border（styles/page_border/）。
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
//  外枠の位置・大きさと本文の余白の考え方は page_border と同じ（寸法の図はそちら）。
//  縦（A4 縦 = 210 x 297mm）:
//
//      0                                              210mm
//      ┌──────────────────────────────────────────────┐
//      │        ┌─ FRAME-P-POS = (x: 23mm, y: 27mm)    │
//      │        ↓                         [1 / 10]     │ ← ページ番号は表題欄の上
//      │        ┌──────────────┬────────┬──────────┐  │
//      │        │ スペック      │番号ラベル│ 番号     │  │ ← 表題欄（2 行 × SPEC-ROW）
//      │        │ SPECIFICATION│改訂ラベル│ 改訂符号 │  │
//      │        ├──────────────┴────────┴──────────┤  │
//      │        │  本文（表題欄の下 SPEC-GAP から）   │  │
//      │        └──────────────────────────────────┘  │
//      │                  会社名（日本語）              │ ← 外枠の下 SPEC-COMPANY-GAP
//      │                  会社名（英語）                │
//      └──────────────────────────────────────────────┘
//
//  横（landscape / ipo）は縦を時計回りに 90°回転した配置。表題欄は外枠の右側の帯、
//  ページ番号はその右の余白、会社名は左の余白に置く。
// ============================================================

// 表題欄の書体。MS Gothic を既定にし、無い環境では本文の書体系に落ちる。
#let SPEC-HEAD-FONT = ("MS Gothic", "Yu Gothic", "MS PGothic")
#let FRAME = 0.8pt + black     // 様式の外枠。太さを変えるならここ

// ---- 縦ページ（ポートレート）----
// 本文は外枠の内側 5mm に流し込む。上だけは表題欄の下（portrait() で計算）。
#let PAGE-P-MARGIN = (left: 28mm, right: 14mm, top: 32mm, bottom: 19mm)  // 本文の余白
#let FRAME-P-POS = (x: 23mm, y: 27mm)                    // 外枠の左上
#let FRAME-P-SIZE = (width: 178mm, height: 256mm)        // 外枠の大きさ

// ---- 横ページ（landscape / IPO 共通の様式）----
#let FRAME-L-POS = (x: 14mm, y: 23mm)
#let FRAME-L-SIZE = (width: 256mm, height: 178mm)
// 本文の余白。右は表題欄の帯（2 * SPEC-ROW）のぶんを landscape() / ipo() で足す。
#let PAGE-L-MARGIN = (left: 19mm, right: 32mm, top: 28mm, bottom: 14mm)
// IPO は表示領域を広く取るため左右を外枠の内側 3mm まで詰める（上は 5mm）。
// bottom は表の下辺をクリップしないための余白（隙間量は IPO-BOTTOM-GAP で決まる）。
#let PAGE-IPO-MARGIN = (left: 17mm, right: 30mm, top: 28mm, bottom: 9mm)
#let IPO-BOTTOM-GAP = 3mm   // 外枠の下辺と IPO 枠の下辺の隙間

// ---- 表題欄 ----
// 左＝スペック/SPECIFICATION（固定）、中央＝ラベル（固定）、
// 右＝スペック番号(doc-number) と 改訂符号(doc-revision) を別セルに表示。左列は残り幅。
#let SPEC-ROW = 7mm             // 表題欄の各行の高さ
#let SPEC-LEADING = 0.55em      // 「スペック/SPECIFICATION」の行間（2行が重ならない値。14mm 内に収まる）
#let SPEC-LABEL-LEADING = 0.25em // 中央ラベル（スペック番号/SPEC NO.・改訂符号/REV LTR）の2行の行間。7mm 枠に被らないよう詰める
#let SPEC-LABEL-W = 25mm        // 中央ラベル列の幅（スペック番号/改訂符号）
#let SPEC-VALUE-W = 45mm        // 右の値列の幅
#let SPEC-VALUE-SIZE = 14pt     // 右の値（スペック番号・改訂符号）の文字サイズ
#let SPEC-TITLE-SIZE = 22pt     // 「スペック」の文字サイズ
#let SPEC-SUB-SIZE = 18pt       // 「SPECIFICATION」の文字サイズ
#let SPEC-LABEL-SIZE = 9pt      // 中央ラベル（スペック番号/SPEC NO. 等）の文字サイズ
#let SPEC-GAP = 5mm             // 表題欄と本文の間隔（本文の上マージンに加算）

// ---- ページ番号 n / N ----
#let PAGENUM-WIDTH = 20mm       // ページ番号欄の幅（右寄せ・固定幅）
#let PAGENUM-DIGITS = 4         // ページ番号 n / N の想定最大桁数
#let PAGENUM-INSET-Y = 1.65mm   // ページ番号欄の上下の余白
#let PAGENUM-P-LEFT = 155mm     // A4縦: 外枠の左端からページ番号欄の左端まで

// ---- 会社名（外枠の下）----
#let SPEC-COMPANY-SIZE = 10.5pt // 会社名（日/英とも）の文字サイズ
#let SPEC-COMPANY-GAP = 3mm     // 外枠の下辺から会社名までの間隔
#let SPEC-COMPANY-LEADING = 0.3em // 日本語会社名と英語会社名の行間（詰めると英語が上に寄る）

// ============================================================
//  【2】様式パーツ（ページ番号・表題欄・会社名）
// ============================================================

// 数字の後ろに数字幅の空白（U+2007）を足して指定桁ぶんの幅に揃える（右空白詰め）。
// ASCII 空白と違い Typst で連続空白が畳まれず、tabular 数字と組めば
// 「/」と総数の間隔が桁数によらず一定になる（総数は「/」直後に左寄せ）。
#let _pad-num(n, digits) = {
  let s = str(n)
  s + "\u{2007}" * calc.max(0, digits - s.len())
}

// ページ番号 n / N の欄（固定幅・右寄せ）。総ページ数は counter(page).final() で
// 組版後に確定するため context が要る。
#let _pagenum-box() = context {
  set text(font: JP-SANS, size: FURNITURE-SIZE)
  let total = counter(page).final().first()
  box(width: PAGENUM-WIDTH, inset: (y: PAGENUM-INSET-Y),
    align(right, text(number-width: "tabular")[
      #counter(page).display("1") / #_pad-num(total, PAGENUM-DIGITS)
    ]))
}

// ---- 表題欄（全ページ上部・幅いっぱい）----
// width は外枠の幅（縦）／高さ（横・回転後）。左列は残り幅。
#let _spec-title-block(doc-number, doc-revision, width) = {
  // 行ボックスと行間を詰めて 2行を 7mm/14mm に収める。書体は表題欄専用（MS Gothic）。
  set text(font: SPEC-HEAD-FONT, top-edge: "cap-height", bottom-edge: "baseline")
  set par(leading: SPEC-LEADING)
  let left-w = width - SPEC-LABEL-W - SPEC-VALUE-W
  // 中央ラベルの2行は、タイトル(スペック/SPECIFICATION)より行間を詰めて 7mm 枠に収める。
  let lbl(a, b) = { set par(leading: SPEC-LABEL-LEADING); text(size: SPEC-LABEL-SIZE)[#a\ #b] }
  // table ではなく grid で組む。表題欄は「様式の部品」であって表データではないうえ、
  // ここは set page(background:) の中＝レイアウト中に何度も評価される場所なので、
  // 本文用の show table（セル内リストの字下げを外すため state を更新する）を
  // 巻き込むと state が自分自身を更新し続けて "layout did not converge" になる。
  // grid は罫線・inset・整列をすべて明示しているので見た目は table と同じ。
  grid(
    columns: (left-w, SPEC-LABEL-W, SPEC-VALUE-W),
    rows: (SPEC-ROW, SPEC-ROW),
    stroke: RULE, inset: (x: 1.5mm, y: 0pt), align: center + horizon,
    grid.cell(rowspan: 2, {
      text(size: SPEC-TITLE-SIZE)[スペック]
      linebreak()
      text(size: SPEC-SUB-SIZE)[SPECIFICATION]
    }),
    lbl[スペック番号][SPEC NO.], text(size: SPEC-VALUE-SIZE)[#doc-number],
    lbl[改訂符号][REV LTR],     text(size: SPEC-VALUE-SIZE)[#doc-revision],
  )
}

// ---- 会社名（日本語→英語、指定幅の中央に2行）----
// 縦は外枠の下（幅=ページ幅）、横/IPO は左余白に 90°回転で置く。
#let _spec-footer(company-ja, company-en, width) = block(width: width, align(center, {
  set text(font: JP-SANS, size: SPEC-COMPANY-SIZE)
  set par(leading: SPEC-COMPANY-LEADING)
  text(company-ja); linebreak(); text(company-en)
}))

// ============================================================
//  【3】ページ様式の契約
// ============================================================

// 縦ページ。外枠・表題欄・会社名は「背景」層に描く。本文の流し込みに影響させないため。
// 本文の上マージンは表題欄（2行）と SPEC-GAP のぶん下げる。
#let portrait(meta) = (
  margin: (left: PAGE-P-MARGIN.left, right: PAGE-P-MARGIN.right,
           top: FRAME-P-POS.y + 2 * SPEC-ROW + SPEC-GAP, bottom: PAGE-P-MARGIN.bottom),
  background: context {
    place(top + left, dx: FRAME-P-POS.x, dy: FRAME-P-POS.y,
      rect(width: FRAME-P-SIZE.width, height: FRAME-P-SIZE.height, stroke: FRAME))
    // 表題欄を外枠の上部（内側）に幅いっぱいで置く。
    place(top + left, dx: FRAME-P-POS.x, dy: FRAME-P-POS.y,
      _spec-title-block(meta.doc-number, meta.doc-revision, FRAME-P-SIZE.width))
    // ページ番号は表題欄の上・右側。下端を外枠の上辺の 1mm 上にそろえる。
    let pg = _pagenum-box()
    let ph = measure(pg).height
    place(top + left, dx: FRAME-P-POS.x + PAGENUM-P-LEFT, dy: FRAME-P-POS.y - ph - 1mm, pg)
    // 会社名を外枠の下・ページ中央に。日本語（上）→ 英語（下）。
    place(top + left, dx: 0mm,
      dy: FRAME-P-POS.y + FRAME-P-SIZE.height + SPEC-COMPANY-GAP,
      _spec-footer(meta.company-ja, meta.company-en, 100%))
  },
)

// ---- 横向きページの様式（縦を 90°回転した配置） ----
#let _side-furniture(meta) = context {
  place(top + left, dx: FRAME-L-POS.x, dy: FRAME-L-POS.y,
    rect(width: FRAME-L-SIZE.width, height: FRAME-L-SIZE.height, stroke: FRAME))
  // 表題欄を外枠の右側の帯（幅 = 表題欄の高さ 2*SPEC-ROW）に 90°回転で置く。
  // 帯は外枠の高さいっぱい（＝縦様式の幅いっぱいを回転したもの）。
  place(top + left,
    dx: FRAME-L-POS.x + FRAME-L-SIZE.width - 2 * SPEC-ROW,
    dy: FRAME-L-POS.y,
    rotate(90deg, reflow: true,
      _spec-title-block(meta.doc-number, meta.doc-revision, FRAME-L-SIZE.height)))
  // ページ番号（回転）。表題欄の右（右余白）・下寄りに置く。
  place(top + left,
    dx: FRAME-L-POS.x + FRAME-L-SIZE.width + 1mm,
    dy: FRAME-L-POS.y + FRAME-L-SIZE.height - PAGENUM-WIDTH - 2mm,
    rotate(90deg, reflow: true, _pagenum-box()))
  // 会社名を左余白に 90°回転で、ページ中央（縦）に置く（縦様式を回転した形）。
  let ft = _spec-footer(meta.company-ja, meta.company-en, 210mm)
  let ftw = measure(ft).height   // 回転前の高さ = 回転後の帯の幅
  place(top + left, dx: (FRAME-L-POS.x - ftw) / 2, dy: 0mm,
    rotate(90deg, reflow: true, ft))
}

// 横ページ（A4 横）。右側に表題欄の帯が入るので本文の右余白を広げる。
#let landscape(meta) = (
  margin: (..PAGE-L-MARGIN, right: PAGE-L-MARGIN.right + 2 * SPEC-ROW),
  background: _side-furniture(meta),
)

// IPO 図のページ。height は「表の下辺が外枠の下辺から IPO-BOTTOM-GAP だけ内側に来る」高さ。
#let ipo(meta) = (
  margin: (..PAGE-IPO-MARGIN, right: PAGE-IPO-MARGIN.right + 2 * SPEC-ROW),
  background: _side-furniture(meta),
  height: FRAME-L-POS.y + FRAME-L-SIZE.height - IPO-BOTTOM-GAP - PAGE-IPO-MARGIN.top,
)
