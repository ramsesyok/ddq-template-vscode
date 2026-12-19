// ============================================================
//  会社様式のページ様式（DDQ の PDF 用。拡張には同梱しない）
//
//  使い方: このファイルを執筆フォルダの直下に置き、_quarto.yml に
//      ddq:
//        page-style: page-style.typ
//  と書く。外部パッケージ不要 = 完全オフライン。
//
//  様式（再現目標: 旧版の portrait.pdf / landscape.pdf / ipo-landscape.pdf）
//   - 全ページ: 本文を囲む外枠
//   - 右上: 枠付き資料番号 + ページ「n / N」
//   - 横向きページ: 様式ごと 90°回転（縦綴じのまま回して読む配置）
//   - spec: true … スペック様式（全ページ上部に表題欄、外枠の下に会社名）
//
//  ページ様式の契約（本体 _extensions/ddq/lib.typ が呼ぶ）:
//    portrait(meta)  → (margin:, background:)   縦ページ
//    landscape(meta) → (margin:, background:)   横ページ（landscape() で囲んだ部分）
//    ipo(meta)       → (margin:, background:, height:)
//                       IPO 図のページ。height は表番号から IPO 枠の下辺までに使える高さ
//  meta は _quarto.yml の ddq: の値（doc-number / doc-revision / spec / company-ja /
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

// spec: true の表題欄（ヘッダ領域）の書体。MS Gothic を既定にし、無い環境では本文の書体系に落ちる。
#let SPEC-HEAD-FONT = ("MS Gothic", "Yu Gothic", "MS PGothic")
#let FRAME = 0.8pt + black     // 様式の外枠。太さを変えるならここ

// ---- 縦ページ（ポートレート）----
// 本文は外枠の内側 5mm に流し込む（外枠と本文の間隔を上下左右で 5mm に統一）。
//   左 = 外枠左23 + 5 = 28 / 右 = 210 - (外枠右201 - 5) = 14
//   上 = 外枠上27 + 5 = 32 / 下 = 297 - (外枠下283 - 5) = 19
#let PAGE-P-MARGIN = (left: 28mm, right: 14mm, top: 32mm, bottom: 19mm)  // 本文の余白
#let FRAME-P-POS = (x: 23mm, y: 27mm)                    // 外枠の左上（上端を 20→27mm に下げた）
#let FRAME-P-SIZE = (width: 178mm, height: 256mm)        // 外枠の大きさ（高さ 268→256mm、12mm 縮小）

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

// ---- スペック様式（spec: true）の表題欄 ----
// 全ページ上部に表題欄を出す。左＝スペック/SPECIFICATION（固定）、中央＝ラベル（固定）、
// 右＝スペック番号(doc-number) と 改訂符号(doc-revision) を別セルに表示。
// 各行の高さ・右の値列幅は資料番号枠と同じ。左列は残り幅。A4横/IPO では 90°回転する。
#let SPEC-ROW = 7mm             // 表題欄の各行の高さ（資料番号枠と同じ）
#let SPEC-LEADING = 0.55em      // 表題欄「スペック/SPECIFICATION」の行間（2行が重ならない値。14mm 内に収まる）
#let SPEC-LABEL-LEADING = 0.25em // 中央ラベル（スペック番号/SPEC NO.・改訂符号/REV LTR）の2行の行間。7mm 枠に被らないよう詰める
#let SPEC-LABEL-W = 25mm        // 中央ラベル列の幅（スペック番号/改訂符号）
#let SPEC-VALUE-W = 45mm        // 右の値列の幅（資料番号枠と同じ）
#let SPEC-TITLE-SIZE = 22pt     // 「スペック」の文字サイズ
#let SPEC-SUB-SIZE = 18pt       // 「SPECIFICATION」の文字サイズ
#let SPEC-LABEL-SIZE = 9pt      // 中央ラベル（スペック番号/SPEC NO. 等）の文字サイズ
#let SPEC-GAP = 5mm             // 表題欄と本文の間隔（本文の上マージンに加算）
#let SPEC-COMPANY-SIZE = 10.5pt // スペック様式フッターの会社名（日/英とも）の文字サイズ
#let SPEC-COMPANY-GAP = 3mm     // 外枠の下辺から会社名フッターまでの間隔
#let SPEC-COMPANY-LEADING = 0.3em // 日本語会社名と英語会社名の行間（詰めると英語が上に寄る）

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
//  【2】様式パーツ（外枠・資料番号・スペック表題欄）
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
// ページ番号 n / N の欄（固定幅・右寄せ）。資料番号欄・スペック様式で共用する。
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

// ---- スペック様式の表題欄（spec: true。全ページ上部・幅いっぱい）----
// 左＝スペック/SPECIFICATION（固定・2行結合）、中央＝固定ラベル、右＝番号・改訂符号。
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
    lbl[スペック番号][SPEC NO.], text(size: DOCNUM-SIZE)[#doc-number],
    lbl[改訂符号][REV LTR],     text(size: DOCNUM-SIZE)[#doc-revision],
  )
}

// ---- スペック様式のフッター（会社名。日本語→英語、指定幅の中央に2行）----
// width の中央に配置する。縦は外枠の下（幅=ページ幅）、横/IPO は左余白に 90°回転で置く。
#let _spec-footer(company-ja, company-en, width) = block(width: width, align(center, {
  set text(font: JP-SANS, size: SPEC-COMPANY-SIZE)
  set par(leading: SPEC-COMPANY-LEADING)
  text(company-ja); linebreak(); text(company-en)
}))

// Retain each numbered ancestor. An unnumbered sibling clears the

// ============================================================
//  【3】ページ様式の契約
// ============================================================

// 縦ページ。外枠と資料番号（またはスペック表題欄）は「背景」層に描く。本文の流し込みに
// 影響させないため。通常様式の資料番号は枠の下辺が外枠の上辺に接地するよう
// measure() で高さを測って引く（文字サイズや inset を変えても接地が保たれる）。
#let portrait(meta) = (
  // スペック様式は表題欄（2行）のぶん本文の上マージンを下げる。
  margin: if meta.spec {
    (left: PAGE-P-MARGIN.left, right: PAGE-P-MARGIN.right,
     top: FRAME-P-POS.y + 2 * SPEC-ROW + SPEC-GAP, bottom: PAGE-P-MARGIN.bottom)
  } else { PAGE-P-MARGIN },
  background: context {
    // 外枠はどちらの様式でも描く。
    place(top + left, dx: FRAME-P-POS.x, dy: FRAME-P-POS.y,
      rect(width: FRAME-P-SIZE.width, height: FRAME-P-SIZE.height, stroke: FRAME))
    if meta.spec {
      // 表題欄を外枠の上部（内側）に幅いっぱいで置く。
      place(top + left, dx: FRAME-P-POS.x, dy: FRAME-P-POS.y,
        _spec-title-block(meta.doc-number, meta.doc-revision, FRAME-P-SIZE.width))
      // ページ番号は表題欄の上・右側（横位置は通常様式と同じ、上にスライド）。
      let pg = _pagenum-box()
      let ph = measure(pg).height
      place(top + left,
        dx: FRAME-P-POS.x + DOCNUM-P-LEFT + DOCNUM-P-WIDTH + DOCNUM-PAGE-GAP,
        dy: FRAME-P-POS.y - ph - 1mm, pg)
      // フッター: 会社名を外枠の下・ページ中央に。日本語（上）→ 英語（下）。
      place(top + left, dx: 0mm,
        dy: FRAME-P-POS.y + FRAME-P-SIZE.height + SPEC-COMPANY-GAP,
        _spec-footer(meta.company-ja, meta.company-en, 100%))
    } else {
      // 通常様式: 資料番号（番号 + 改訂記号）+ ページ番号を外枠の左端から DOCNUM-P-LEFT、上辺に接地。
      let strip = _docnum-strip(meta.doc-number + meta.doc-revision, box-width: DOCNUM-P-WIDTH)
      let h = measure(strip).height
      place(top + left, dx: FRAME-P-POS.x + DOCNUM-P-LEFT, dy: FRAME-P-POS.y - h, strip)
    }
  },
)


// ---- 横向きページの様式（枠・資料番号を 90°回転で配置） ----
// 縦綴じのまま用紙を回して読む配置なので、資料番号を右端に縦置きする。
// 資料番号の枠は外枠の右辺に接する（原紙準拠）ため、x は
// 「外枠の左端 + 外枠の幅」で求める。外枠を動かせば資料番号も追従する。
#let _side-furniture(meta) = context {
  // 外枠はどちらの様式でも描く。
  place(top + left, dx: FRAME-L-POS.x, dy: FRAME-L-POS.y,
    rect(width: FRAME-L-SIZE.width, height: FRAME-L-SIZE.height, stroke: FRAME))
  if meta.spec {
    // スペック様式: 表題欄を外枠の右側の帯（幅 = 表題欄の高さ 2*SPEC-ROW）に 90°回転で置く。
    // 帯は外枠の高さいっぱい（＝縦様式の幅いっぱいを回転したもの）。
    place(top + left,
      dx: FRAME-L-POS.x + FRAME-L-SIZE.width - 2 * SPEC-ROW,
      dy: FRAME-L-POS.y,
      rotate(90deg, reflow: true,
        _spec-title-block(meta.doc-number, meta.doc-revision, FRAME-L-SIZE.height)))
    // ページ番号（回転）。表題欄の右（右余白）・下寄りに置く。
    place(top + left,
      dx: FRAME-L-POS.x + FRAME-L-SIZE.width + 1mm,
      dy: FRAME-L-POS.y + FRAME-L-SIZE.height - DOCNUM-PAGE-WIDTH - 2mm,
      rotate(90deg, reflow: true, _pagenum-box()))
    // フッター（会社名）を左余白に 90°回転で、ページ中央（縦）に置く（縦様式を回転した形）。
    let ft = _spec-footer(meta.company-ja, meta.company-en, 210mm)
    let ftw = measure(ft).height   // 回転前の高さ = 回転後の帯の幅
    place(top + left, dx: (FRAME-L-POS.x - ftw) / 2, dy: 0mm,
      rotate(90deg, reflow: true, ft))
  } else {
    // 通常様式: 資料番号（番号+改訂記号）+ ページ番号を外枠の右辺に 90°回転で置く。
    place(top + left, dx: FRAME-L-POS.x + FRAME-L-SIZE.width,
      dy: FRAME-L-POS.y + DOCNUM-L-TOP,
      rotate(90deg, reflow: true,
        _docnum-strip(meta.doc-number + meta.doc-revision, box-width: DOCNUM-L-WIDTH)))
  }
}

// スペック様式では右側に表題欄の帯（幅 2*SPEC-ROW）が入るので本文の右余白を広げる。
#let _extra-right(meta) = if meta.spec { 2 * SPEC-ROW } else { 0mm }

// 横ページ（A4 横）。様式ごと 90°回転して描く。
#let landscape(meta) = (
  margin: (..PAGE-L-MARGIN, right: PAGE-L-MARGIN.right + _extra-right(meta)),
  background: _side-furniture(meta),
)

// IPO 図のページ。表示領域を広く取るため余白は横ページより詰める（PAGE-IPO-MARGIN）。
// height は「表の下辺が外枠の下辺から IPO-BOTTOM-GAP だけ内側に来る」高さ。上マージンを
// 変えても下の隙間は保たれる（PAGE-IPO-MARGIN.bottom は下辺をクリップしないための余白）。
#let ipo(meta) = (
  margin: (..PAGE-IPO-MARGIN, right: PAGE-IPO-MARGIN.right + _extra-right(meta)),
  background: _side-furniture(meta),
  height: FRAME-L-POS.y + FRAME-L-SIZE.height - IPO-BOTTOM-GAP - PAGE-IPO-MARGIN.top,
)
