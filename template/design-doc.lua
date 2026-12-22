-- ============================================================
--  設計書様式用 Quarto/Pandoc フィルタ（typst 出力用）
--  執筆者が qmd で使える記法を lib.typ の様式機能に対応付ける:
--   1) ```mermaid フェンス → 出力先で振る舞いを変える:
--        - PDF(typst) と 配布 HTML(MERMAID_SVG=1) … 拡張が描いたキャッシュ
--          diagrams/mmd-<内容ハッシュ>.svg を画像として置く。フィルタは描かない
--          （描くのは VSCode 拡張の Webview。docs/pure-extension-study.md §5）。
--          キャッシュが無ければエラーで止め、拡張の「PDF を作成」を案内する。
--        - 執筆者プレビュー HTML(既定) … Quarto 同梱 mermaid でクライアント描画
--   2) ::: {.landscape} div → #landscape[...]（横向きページ）
--   3) ::: {.ipo} div → #ipo(...)（IPO図。最初の見出し = 機能名 / 処理名、
--      入力/処理/出力（Input/Process/Output 可）の見出しで3列に分割）
--   4) ::: {.tbl} div → 統一テーブル（採番・分割・セル結合・列幅・相互参照）
-- ============================================================

-- book プロジェクトでは、フィルタ実行時の CWD が「いま処理している章ファイルの
-- ディレクトリ」になる（章の階層ごとに変わる）。したがって相対パスは使えず、
-- 執筆フォルダ（プロジェクトルート）の絶対パスが要る。環境変数に依存せず自力で
-- 求めるので、VSCode の Quarto 拡張や素の `quarto render` でもそのまま動く。
--   ROOT  … 執筆フォルダ（プロジェクトルート）。図の出力先 diagrams/ の親。
-- 解決の優先順位:
--   ROOT: DOC_ROOT env → quarto.project.directory → QUARTO_PROJECT_DIR env → '.'
local function _norm(p) return (p or ''):gsub('\\', '/'):gsub('/+$', '') end
local ROOT = _norm(os.getenv('DOC_ROOT'))
if ROOT == '' then ROOT = _norm(quarto and quarto.project and quarto.project.directory) end
if ROOT == '' then ROOT = _norm(os.getenv('QUARTO_PROJECT_DIR')) end
if ROOT == '' then ROOT = '.' end
-- **Windows では ROOT が ANSI コードページ（日本語環境なら CP932）のバイト列で届く**
-- quarto.project.directory も環境変数も Pandoc の Lua（C の getenv）を経由するため、
-- UTF-8 ではなく ANSI コードページに変換された状態で渡る（実測）。一方 Quarto は
-- io.open などを「UTF-8 → ANSI」変換つきでラップしているので、そのまま渡すと二重変換
-- になり `cannot encode character` で失敗する。UTF-8 として不正なら QUARTO_WIN_CODEPAGE
--（Quarto が渡す）で UTF-8 に戻し、以後は UTF-8 で統一する。
-- ANSI コードページに無い文字（絵文字・U+301C 波ダッシュ・é など）は getenv の時点で
-- '?' に潰れて復元できないが、それらは Quarto 自身の io.open ラップも扱えないので
-- テンプレート側では救わない（利用マニュアル 2 章「パスに使える文字」）。
if pandoc.system.os == 'mingw32' and utf8.len(ROOT) == nil then
  local cp = 'CP' .. (os.getenv('QUARTO_WIN_CODEPAGE') or '1252')
  local ok, decoded = pcall(pandoc.text.fromencoding, ROOT, cp)
  if ok then ROOT = decoded end
end
local DIAG = ROOT .. '/diagrams'
local ASSETS = ROOT .. '/_extensions/ddq'
local IS_TYPST = FORMAT == 'typst'
local custom_tables = {}
local crossref_options = {}

-- SVG の実体は DIAG（絶対パス）に置くが、AST に載せるパスは章ファイルからの
-- 相対でなければ Quarto が解決できない。CWD の深さぶん ../ を積む。
local function diag_rel()
  local cwd = (pandoc.system.get_working_directory() or ''):gsub('\\', '/')
  if cwd:sub(1, #ROOT) ~= ROOT then return 'diagrams' end
  local up = ''
  for _ in cwd:sub(#ROOT + 1):gsub('^/', ''):gmatch('[^/]+') do up = up .. '../' end
  return up .. 'diagrams'
end

local function file_exists(p)
  local f = io.open(p, 'r')
  if f then f:close(); return true end
  return false
end

local function read_file(p)
  local f = io.open(p, 'r')
  if not f then return nil end
  local s = f:read('*a')
  f:close()
  return s
end

-- mermaid の設定（テーマ・htmlLabels・フォント）の単一ソース。
-- DDQ 拡張内の mermaid-config.json（拡張が機構ファイルとして置く）。
-- SVG 化（VSCode 拡張の Webview）とプレビューのクライアント描画の**両方**がこれを読むので、
-- 執筆者が見る図と発行版の図の設定が食い違わない。無ければ nil を返し、
-- プレビューは Quarto 既定のまま描く。
local function mermaid_conf_path()
  local here = ASSETS .. '/mermaid-config.json'
  if file_exists(here) then return here end
  return nil
end

-- 図のキャッシュ（diagrams/mmd-<key>.svg）のキー。
-- 図のソースだけでなく、出来上がりを変えうるものをすべて混ぜる:
--   テンプレートの版（フィルタ・拡張・mermaid.js の版を代表する）と、設定。
--   どれかが変われば別のファイル名になり、古い絵を使い回さない。
-- 16 桁（64 bit）にするのは、文書内の図の数で偶然の衝突を無視できるようにするため。
-- 描く側（拡張）も同じキーを求める。期待値は tests/fixtures/contract/diagrams.json。
local manifest = read_file(ASSETS .. '/_extension.yml') or ''
local VERSION = manifest:match('\nversion: "([^"]+)"') or '?'

local function cache_key(...)
  local parts = { VERSION, ... }
  return pandoc.utils.sha1(table.concat(parts, '\n\0\n')):sub(1, 16)
end

-- キャッシュの SVG が使えるか。存在だけでなく、中身が SVG であること
-- （書きかけ・空のファイルを使い回さない）。
local function cached_svg(p)
  local f = io.open(p, 'rb')
  if not f then return false end
  local head = f:read(4096) or ''
  f:close()
  return head:find('<svg', 1, true) ~= nil
end

-- 1 図分のキャッシュの置き場所。
-- キーの 3 番目は描画エンジン（旧 DDQ_MERMAID_ENGINE）の名残で、常に 'auto'。
-- 既存のキャッシュ名を変えないために残している。
-- 設定は改行を LF にそろえてから混ぜる（文字モードの io.open が CRLF を LF にするのは Windows
-- だけなので。描く側の拡張も LF にそろえる）。
-- 描いた端末の環境（mermaid・VSCode の版）は SVG の先頭コメントにあり、照合と描き直しは
-- 描く側の拡張が行う。フィルタは照合しない。
local function mermaid_target(code)
  local conf = mermaid_conf_path()
  local conf_text = conf and (read_file(conf) or '') or ''
  local hash = cache_key('mermaid', 'auto', (conf_text:gsub('\r\n', '\n')), code)
  return {
    svg = DIAG .. '/mmd-' .. hash .. '.svg',
    rel = diag_rel() .. '/mmd-' .. hash .. '.svg',
  }
end

-- 発行時（PDF・配布 HTML）の mermaid。キャッシュを読むだけで、描かない。
local function render_mermaid(code)
  local t = mermaid_target(code)
  if cached_svg(t.svg) then return t.rel, t.svg end
  error('mermaid の図が描かれていません（キャッシュ ' .. t.svg .. ' がありません）。' ..
    '\n  VSCode の DDQ 拡張の「PDF を作成」「HTML を作成」から実行してください' ..
    '（拡張が図を描いてから Quarto を呼びます）。' ..
    '\n  素の quarto render では、拡張が描いていない図を PDF・配布 HTML にできません。' ..
    '\n  図の先頭: ' .. (code:match('^[^\n]*') or ''))
end

-- 図の幅。mermaid は図の中身に応じた自然な大きさを SVG に書く（viewBox と
-- style="max-width: NNNpx"）。これを無視して一律の幅で貼ると、箱が数個だけの図が
-- 本文幅いっぱいまで拡大され、文字だけ巨大になる（ブラウザ描画＝執筆者プレビューは
-- SVG 自身の max-width で自然な大きさに止まるので、見た目が食い違う）。
-- そこで自然な大きさを渡す。本文幅（ページ様式で変わる）に収める上限は、本文幅を
-- 知っている Typst 側が掛ける（lib.typ の FIG-* と show image）。
local FIG_W_PCT = 90
-- mermaid が SVG に書く座標は CSS px。紙面 mm へは 96dpi で換算する
-- （＝ブラウザで 100% 表示したときの実寸と PDF が一致する）。
local FIG_MM_PER_PX = 25.4 / 96

-- SVG の自然な大きさ（幅, 高さ）。viewBox → width/height 属性の順に見る。
-- 読めなければ nil（呼び出し側は従来どおり 90% にフォールバックする）。
local function svg_size(path)
  local head = nil
  local f = io.open(path, 'r')
  if f then head = f:read(2048); f:close() end
  if not head then return nil end
  local w, h = head:match('viewBox%s*=%s*"%s*[%d%.%-]+%s+[%d%.%-]+%s+([%d%.]+)%s+([%d%.]+)')
  if not w then
    w = head:match('<svg[^>]-%swidth%s*=%s*"([%d%.]+)')
    h = head:match('<svg[^>]-%sheight%s*=%s*"([%d%.]+)')
  end
  w, h = tonumber(w or ''), tonumber(h or '')
  if not w or not h or w <= 0 or h <= 0 then return nil end
  return w, h
end

-- 図に付ける width 属性。
--   typst … 自然幅の mm（例 '52.30mm'）。lib.typ が本文幅の 90%（縦長の図はさらに
--           絞る）を超えないように縮める。
--   html  … 自然幅の px（例 '607px'）。% にすると HTML の本文幅（既定 1560px）は
--           A4 の本文幅（168mm ≒ 635px）よりずっと広いため、同じ % でも紙より
--           大きく描かれてしまう。px で出せば執筆者プレビューのクライアント描画と
--           一致し、広すぎる図は design-doc.css の max-width が抑える。
local function fig_width(path)
  local w, h = svg_size(path)
  if not w then return FIG_W_PCT .. '%' end
  if FORMAT ~= 'typst' then return string.format('%.0fpx', w) end
  return string.format('%.2fmm', w * FIG_MM_PER_PX)
end

-- mermaid をベクター SVG にするのは PDF(typst) と、配布 HTML（拡張の「HTML を作成」が
-- MERMAID_SVG=1 を渡す）。図を PDF と一致させ、Quarto の figure 採番に載せるため。
-- 既定の HTML（＝執筆者の quarto preview）はクライアント描画にする。
local WANT_SVG = (FORMAT == 'typst') or (os.getenv('MERMAID_SVG') == '1')

-- クライアント描画用に、Quarto 同梱の mermaid ランタイム（native ```{mermaid} と
-- 同じ mermaid.min.js / init / css）を一度だけ注入する。QUARTO_SHARE_PATH は
-- Quarto が render 時にフィルタへ渡す。init は pre.mermaid-js を拾って SVG 化する。
local mermaid_runtime_injected = false
local function inject_mermaid_runtime()
  if mermaid_runtime_injected then return end
  mermaid_runtime_injected = true
  local base = _norm(os.getenv('QUARTO_SHARE_PATH')) .. '/formats/html/mermaid/'
  quarto.doc.add_html_dependency({
    name = 'quarto-diagram',
    scripts = { base .. 'mermaid.min.js', base .. 'mermaid-init.js' },
    stylesheets = { base .. 'mermaid.css' },
  })
  -- 発行版（拡張が描いた SVG）と同じ設定でブラウザにも描かせる。
  -- mermaid-init.js は読み込まれた時点で mermaid.initialize() を呼び、Quarto 既定の
  -- テーマ CSS を当ててしまうので、そのあと（after-body）で同じ設定を渡し直す。
  -- 実際の描画は window の load で走るため、上書き後の設定が効く。
  local conf_path = mermaid_conf_path()
  local conf = conf_path and read_file(conf_path)
  if conf then
    quarto.doc.include_text('after-body',
      '<script>\n' ..
      'if (window.mermaid) { mermaid.initialize(Object.assign({ startOnLoad: false }, ' ..
      conf .. ')); }\n' ..
      '</script>')
  end
end

function CodeBlock(el)
  if el.classes:includes('mermaid') then
    if WANT_SVG then
      local rel, abs = render_mermaid(el.text)
      local img = pandoc.Image({}, rel, '',
        pandoc.Attr('', {}, { { 'width', fig_width(abs) } }))
      return pandoc.Para({ img })
    end
    -- 執筆者プレビュー: Quarto native と同じ <pre class="mermaid mermaid-js"> を出す。
    inject_mermaid_runtime()
    return pandoc.RawBlock('html',
      '<pre class="mermaid mermaid-js">\n' .. el.text .. '\n</pre>')
  end
end

-- ============================================================
--  セル結合（.tbl の merge-cols 属性）: 縦に連続する同じ値のセルを rowspan で結合する。
--
--  結合するのは「その列が上の行と同じ値」かつ「（階層上の）左側の列が結合済み」の
--  ときだけ。大分類→中分類→小分類の階層に一致し、「必須」列の ○ が偶然
--  続いただけ、のような意図しない結合を防ぐ。
--
--  対象列は merge-cols 属性で決める:
--    ::: {.tbl merge-cols="2,3"}   （2列目=大分類, 3列目=中分類。1列目の連番は除外）
--    ::: {.tbl merge-cols="all"}   （全列を左から順に階層とみなす）
--  指定した列だけが対象で、指定順が階層の左→右になる（対象外の列は結合されず、
--  連鎖も断たない）。分割（空行区切りで複数の表）でも同じ属性が各パートに効く。
--
--  キャプション行の属性（: cap {#tbl-x}）は Quarto 本体が先に消費してしまい
--  pre-quarto フィルタでも Table に届かないため、.landscape / .ipo と同じく
--  div で囲む方式にしている。
-- ============================================================

-- 既に結合のある表・行ごとに列数が違う表は触らない（安全側に倒す）
local function is_plain_grid(rows, ncol)
  for _, row in ipairs(rows) do
    if #row.cells ~= ncol then return false end
    for _, c in ipairs(row.cells) do
      if c.row_span ~= 1 or c.col_span ~= 1 then return false end
    end
  end
  return true
end

-- merge-cols 属性（"2,3" のような列番号の並び）を 1 始まりの列リストへ。
-- 空・不正は nil（＝既定動作: 全列 1..ncol を左から階層とみなす）を返す。
local function parse_merge_cols(s)
  if s == nil or s == '' then return nil end
  local cols = {}
  for num in s:gmatch('%d+') do cols[#cols + 1] = tonumber(num) end
  if #cols == 0 then return nil end
  return cols
end

-- .tbl の列幅は比率として扱い、全列で本文幅を使う。
local function parse_widths(value, columns)
  local ok, widths = pcall(pandoc.json.decode, value)
  if not ok or type(widths) ~= 'table' or #widths ~= columns then return end
  local total = 0
  local has_auto = false
  for i = 1, columns do
    local width = widths[i]
    if type(width) ~= 'number' or not (width >= 0 and width <= 100) then return end
    total = total + width
    if width == 0 then has_auto = true end
  end
  if total == 0 then return end
  -- 0 は Quarto と同じ自動幅。指定列の合計を 100% にすると自動幅の列に余白が残らない。
  local divisor = has_auto and math.max(total, 100) or total
  for i, width in ipairs(widths) do widths[i] = width / divisor end
  return widths
end

local function table_row_groups(tbl)
  local groups = { tbl.head.rows }
  for _, body in ipairs(tbl.bodies) do
    groups[#groups + 1] = body.head
    groups[#groups + 1] = body.body
  end
  groups[#groups + 1] = tbl.foot.rows
  return groups
end

-- 幅の指定がない場合は全パートのセルから列幅を見積もる。
local function auto_table_widths(parts, columns)
  local widths = {}
  for i = 1, columns do widths[i] = 4 end
  for _, tbl in ipairs(parts) do
    for _, rows in ipairs(table_row_groups(tbl)) do
      for _, row in ipairs(rows) do
        local span = 0
        for _, cell in ipairs(row.cells) do span = span + cell.col_span end
        -- 上の行から続く rowspan がある行では、セルの列位置を数えない。
        if span == columns then
          local col = 1
          for _, cell in ipairs(row.cells) do
            if cell.col_span == 1 then
              local width = 0
              for _, cp in utf8.codes(pandoc.utils.stringify(cell.contents)) do
                width = width + (cp > 0x2E7F and 2 or 1)
              end
              widths[col] = math.max(widths[col], math.min(width, 40))
            end
            col = col + cell.col_span
          end
        end
      end
    end
  end
  local total = 0
  for _, width in ipairs(widths) do total = total + width end
  for i, width in ipairs(widths) do widths[i] = width / total end
  return widths
end

local function apply_table_widths(tbl, widths, explicit)
  for i, width in ipairs(widths) do
    tbl.colspecs[i] = { tbl.colspecs[i][1], width > 0 and width or nil }
  end
  -- 自動幅には Quarto の文書全体の既定値を適用できるようにする。
  if not explicit then return end
  -- Quarto は結合セルのある表を処理しない。結合のない表では true を渡し、
  -- ここで決めた明示幅が文書全体の既定値で上書きされるのを防ぐ。
  for _, rows in ipairs(table_row_groups(tbl)) do
    if not is_plain_grid(rows, #widths) then return end
  end
  tbl.attributes['tbl-colwidths'] = 'true'
end

-- cols: 結合対象列（1始まり・階層の左→右順）。nil なら全列 1..ncol（従来動作）。
local function merge_body(rows, cols)
  local n = #rows
  if n == 0 then return end
  local ncol = #rows[1].cells
  if not is_plain_grid(rows, ncol) then return end

  -- 結合対象列 eligible と、その「階層内で直前の対象列」prevcol を決める。
  -- 既定（cols==nil）は全列を左から順に階層とみなすため prevcol[c] = c-1（従来と一致）。
  -- merge-cols 指定時は、指定された列だけが対象で、指定順が階層の左→右になる。
  -- 例 {2,3}: 2列目は単独判定で結合、3列目は「2列目が結合済み」のときだけ結合。
  -- 1列目（連番など）や対象外の末尾列（必須・説明など）は結合されず、連鎖も断たない。
  local eligible = {}
  local prevcol = {}
  do
    local order = cols
    if order == nil then
      order = {}
      for c = 1, ncol do order[c] = c end
    end
    local prev = nil
    for _, c in ipairs(order) do
      if c >= 1 and c <= ncol and not eligible[c] then
        eligible[c] = true
        prevcol[c] = prev
        prev = c
      end
    end
  end

  -- セル内容を文字列化（書式の違いは無視し、見た目のテキストで判定する）
  local txt = {}
  for i = 1, n do
    txt[i] = {}
    for c = 1, ncol do
      txt[i][c] = pandoc.utils.stringify(pandoc.Div(rows[i].cells[c].contents))
    end
  end

  -- merged[i][c] = 行 i の列 c を上の行に吸収するか
  local merged = {}
  for i = 1, n do
    merged[i] = {}
    for c = 1, ncol do
      local p = prevcol[c]
      merged[i][c] = eligible[c]
        and i > 1
        and txt[i][c] ~= ''            -- 空セルは結合しない
        and txt[i][c] == txt[i - 1][c]
        and (p == nil or merged[i][p])  -- 階層上位（直前の対象列）が結合済みのときだけ
    end
  end

  -- 行を組み直す（吸収された位置のセルは取り除く必要がある）
  for i = 1, n do
    local cells = {}
    for c = 1, ncol do
      if not merged[i][c] then
        local span, k = 1, i + 1
        while k <= n and merged[k][c] do span = span + 1; k = k + 1 end
        local cell = rows[i].cells[c]
        cell.row_span = span
        cells[#cells + 1] = cell
      end
    end
    rows[i].cells = pandoc.List(cells)
  end
end

local COLKEY = {
  ['入力'] = 'input', ['input'] = 'input',
  ['処理'] = 'process', ['process'] = 'process',
  ['出力'] = 'output', ['output'] = 'output',
}

-- 日本語を含む文字列に string.lower や %s・%w を使わない。pandoc は LC_CTYPE を
-- 利用者のロケールにするので、Lua の大小変換と文字クラスはバイト単位でロケールに従う。
-- 英語版 Windows（CP1252）では UTF-8 の途中のバイトが書き換わる・空白とみなされる
-- （「入力」の 0x8A が Š として小文字化される、0xA0 が %s に当たる）。
-- ASCII だけを小文字にする。
local function ascii_lower(s)
  return (s:gsub('[A-Z]', function(c) return string.char(c:byte() + 32) end))
end

-- HTML 出力では typst の生ブロックは捨てられてしまうため、
-- .landscape / .ipo は div 構造として組み立てる（執筆者の記法は変えない）。
local IS_HTML = FORMAT == 'html'

local function html_div(cls, blocks)
  return pandoc.Div(blocks, pandoc.Attr('', { cls }))
end

local function html_cell(cls, text)
  return html_div(cls, { pandoc.Plain({ pandoc.Str(text) }) })
end

local function html_escape(value)
  return value:gsub('&', '&amp;'):gsub('<', '&lt;'):gsub('>', '&gt;'):gsub('"', '&quot;')
end

local function split_caption(text, ref, i, total)
  local first = i == 1 and ' data-split-first="true"' or ''
  local dref = (i == 1 and ref) and (' data-ref="' .. html_escape(ref) .. '"') or ''
  local title = crossref_options['tbl-title'] or quarto.doc.language['crossref-tbl-title'] or 'Table'
  local delim = crossref_options['title-delim'] or '　'
  return pandoc.RawBlock('html', '<div class="split-caption"' .. first .. dref ..
    ' data-part="' .. i .. '" data-total="' .. total .. '"' ..
    ' data-ddq-title="' .. html_escape(pandoc.utils.stringify(title)) ..
    '" data-ddq-delim="' .. html_escape(pandoc.utils.stringify(delim)) .. '">' ..
    html_escape(text) .. '</div>')
end

-- Register the group's real label in Quarto's book index so standard
-- references retain their prefix, link options, and chapter path.
local function html_table_target(ref, caption)
  local target = quarto.FloatRefTarget({
    identifier = ref,
    type = 'Table',
    classes = {'ddq-table-anchor'},
    content = pandoc.Blocks({}),
    caption_long = pandoc.Blocks({pandoc.Plain({pandoc.Str(caption)})}),
  })
  return target
end

function Div(el)
  -- 統一テーブル: .tbl。1つのクラスで通常表・分割・セル結合・列幅・相互参照を賄う。
  if el.classes:includes('tbl') then
    -- ::: {.tbl caption="…" label="tbl-x" tbl-colwidths="[…]" merge-cols="…"} … 1つ以上のパイプ表 … :::
    --   ・表が1つ … 通常表（caption/label が無ければ採番もしない素の表）
    --   ・表が複数（空行区切り）… 分割表（同じ番号＋「（i／M）」）
    --   ・merge-cols="2,3"（or "all"）… セル結合
    --   ・tbl-colwidths="[…]" … 列幅の明示指定
    --   ・breakable-rows="true" … PDF で行の途中の改ページを許す（既定は割らない）
    --
    -- PDF では表が改ページで割れたとき、typst 側（lib.typ の _tbl-auto）が自動で
    -- 「（i／n）」（i=何ページ目, n=総ページ数）を付ける。執筆者が分割位置を決める
    -- 必要はない。手動分割（表を複数書く）は改ページ位置の指定として残しており、
    -- そのときも PDF の i／n はパート横断のページ通番になる。
    -- HTML は改ページが無いので、手動分割のパート数 M で「（i／M）」を付ける。
    -- 列幅は全パート横断で統一する。
    --
    -- なぜクラス div（#tbl- を付けない）か:
    --   Quarto は #tbl- 付きの表を、ユーザ Lua フィルタより前に独自ノード
    --   （FloatRefTarget）へ変換してしまい、ここへは届かない。そこで ipo/landscape と
    --   同じくクラス div で受け、採番も自前で行う（ipo と同じ流儀）。
    --   反面 Quarto の図表フロートに載らないため、相互参照は Quarto の crossref では
    --   解決できない。そこで label="tbl-x" で参照 id を受け取り、自前チャネルで解決する:
    --     typst … 採番位置に <sn-tbl-x> ラベルを置き、参照側（Cite）は #_xref に置換
    --             （lib.typ の _xref がこの location で図表カウンタを読み同じ番号を出す）。
    --     HTML … 先頭パートに data-ref を付け、番号は postprocess-html.js が numberOf に
    --            登録して参照アンカーを解決する。
    local parts = {}
    for _, b in ipairs(el.content) do
      if b.t == 'Table' then parts[#parts + 1] = b end
    end
    local M = #parts
    if M == 0 then return el.content end
    local caption = el.attributes.caption or ''

    -- 警告メッセージで表を特定する手がかり。caption 優先、無ければ label、
    -- どちらも無ければ先頭表の先頭セルのテキストを使う（どの .tbl か探せるように）。
    local hint = 'caption/label なし'
    if caption ~= '' then
      hint = 'caption="' .. caption .. '"'
    elseif el.attributes.label then
      hint = 'label="' .. el.attributes.label .. '"'
    else
      local t = parts[1]
      local row = (t.head and t.head.rows[1]) or (t.bodies[1] and t.bodies[1].body[1])
      if row and #row.cells > 0 then
        local fc = pandoc.utils.stringify(pandoc.Div(row.cells[1].contents))
        if fc ~= '' then hint = '先頭セル「' .. fc .. '」' end
      end
    end

    -- 参照 id（label="tbl-x"）。本文では @tbl-x で参照するので tbl- 始まりを要求する。
    -- 図の #fig-x に引きずられて label="#tbl-x" と # を付けてしまっても通るよう、
    -- 先頭の # は落とす（label は属性値なので # は本来不要。慣れの取りこぼしを防ぐ）。
    local ref = el.attributes.label
    if ref ~= nil then ref = ref:gsub('^#+', '') end
    if ref ~= nil and not ref:match('^tbl%-') then
      io.stderr:write('[design-doc] 警告: .tbl（' .. hint .. '）の label="' .. ref ..
        '" は tbl- で始まりません。相互参照を無効にします。\n')
      ref = nil
    end

    -- .unnumbered: 表番号を付けずキャプションだけ出す。カウンタは進めない。
    local no_number = el.classes:includes('unnumbered')
    if no_number and ref then
      io.stderr:write('[design-doc] 警告: .tbl（' .. hint .. '）は .unnumbered なので番号が付きません。' ..
        'label="' .. ref .. '"（@' .. ref .. ' 参照）は無効です。\n')
      ref = nil
    end

    -- 結合するか＆対象列。merge-cols 属性で発火する。
    --   merge-cols="2,3" … 2,3列目を階層結合／ merge-cols="all" … 全列を左から結合。
    local do_merge, mcols = false, nil
    local mcols_attr = el.attributes['merge-cols']
    if mcols_attr and mcols_attr ~= '' then
      if mcols_attr == 'all' then
        do_merge, mcols = true, nil
      else
        mcols = parse_merge_cols(mcols_attr)
        if mcols then
          do_merge = true
        else
          io.stderr:write('[design-doc] 警告: .tbl（' .. hint .. '）の merge-cols="' .. mcols_attr ..
            '" を解釈できません。結合しません。\n')
        end
      end
    end

    local widths_attr = el.attributes['tbl-colwidths']
    local columns = #parts[1].colspecs
    local same_columns = columns > 0
    for _, tbl in ipairs(parts) do
      if #tbl.colspecs ~= columns then same_columns = false end
    end
    local explicit_widths = same_columns and widths_attr and parse_widths(widths_attr, columns) or nil
    if widths_attr and not explicit_widths then
      io.stderr:write('[design-doc] 警告: .tbl（' .. hint ..
        '）の tbl-colwidths は列数分の有効な数値配列を指定してください。\n')
    end
    local widths = explicit_widths or (same_columns and auto_table_widths(parts, columns))

    -- 各パートで指定された列を rowspan 結合する。
    if do_merge then
      for _, t in ipairs(parts) do
        for _, b in ipairs(t.bodies) do merge_body(b.body, mcols) end
      end
    end
    if widths then
      for _, tbl in ipairs(parts) do apply_table_widths(tbl, widths, explicit_widths ~= nil) end
    end

    -- HTML のキャプション後ろに付く「（i／M）」。M==1 のときは付けない（通常の1枚表）。
    -- 表番号の後ろは「キャプション（i／M）」の順（例: 表 2.1-1　ユーザ属性一覧（1／3））。
    -- PDF では付けない: 何ページ目かは組んでみないと分からないので、typst 側の
    -- _tbl-auto がページ数から「（i／n）」を付ける（手動分割もページ通番になる）。
    local function suffix(i)
      if M < 2 then return '' end
      return '（' .. i .. '／' .. M .. '）'
    end
    -- typst 文字列（"…"）へ入れるキャプションのエスケープ。
    local tcap = caption:gsub('\\', '\\\\'):gsub('"', '\\"')

    -- caption も label も無い1枚表は採番しない（幅・結合だけ適用した素の表にする）。
    -- 分割（M>1）や caption/label があるものは採番する。
    local numbered = (M > 1) or (caption ~= '') or (ref ~= nil)
    if not numbered then
      return pandoc.Blocks(parts)
    end

    -- breakable-rows="true": PDF で行の途中の改ページを許す（既定は行を割らない）。
    -- 1ページに収まらないほど高いセルがあるときの逃げ道（割らないと紙面から溢れる）。
    local br_attr = el.attributes['breakable-rows']
    local breakable_rows = (br_attr == 'true' or br_attr == 'yes')
    if br_attr and not breakable_rows and br_attr ~= 'false' and br_attr ~= 'no' then
      io.stderr:write('[design-doc] 警告: .tbl（' .. hint .. '）の breakable-rows="' .. br_attr ..
        '" は true/false で指定してください。false 扱いにします。\n')
    end

    local out = pandoc.Blocks({})
    for i = 1, M do
      if IS_HTML then
        if no_number then
          -- 番号なし: 「表 章-連番」を付けず、キャプション（＋分割なら（i／M））だけを出す。
          -- postprocess は data-unnumbered="true" を見て前置・連番消費をスキップする。
          -- キャプションが空なら表だけ出す。
          local shown = caption .. suffix(i)
          if shown ~= '' then
            local body = shown:gsub('&', '&amp;'):gsub('<', '&lt;'):gsub('>', '&gt;')
            out:insert(pandoc.RawBlock('html',
              '<div class="split-caption" data-unnumbered="true">' .. body .. '</div>'))
          end
        else
          if i == 1 and ref then out:insert(html_table_target(ref, caption)) end
          out:insert(split_caption(caption .. suffix(i), ref, i, M))
        end
        out:insert(parts[i])
      else
        -- PDF: 表を #_tbl-auto[…] で包む（lib.typ）。キャプションは表のヘッダ行として
        -- 表の中に入り、改ページのたびに列見出しと一緒に繰り返される。何ページに
        -- またがったかは typst 側がページ位置から求め、2ページ以上なら「（i／n）」を付ける。
        -- 手動分割（M>1）は各パートの間に改ページを置き、first で始めた表グループを
        -- 後続パートも共有してパート横断のページ通番にする。
        if i > 1 then out:insert(pandoc.RawBlock('typst', '#pagebreak(weak: true)')) end
        if not no_number and i == 1 then
          -- 先頭で採番カウンタを1つ進め、全パート（全ページ）が同じ番号を表示する。
          -- 採番位置（step 済み・以降このグループでは step しない）に参照ラベルを置く。
          -- _xref がこの location で図表カウンタを読み、キャプションと同じ番号を解決する。
          out:insert(pandoc.RawBlock('typst', '#ddq-step-table()'))
          if ref then
            out:insert(pandoc.RawBlock('typst', '#metadata(none)#label("sn-' .. ref .. '")'))
          end
        end
        if no_number and caption == '' then
          -- 番号なし・キャプションなし: 付けるものが無いので表だけ出す。
          out:insert(parts[i])
        else
          out:insert(pandoc.RawBlock('typst', '#_tbl-auto(cap: "' .. tcap .. '", numbered: ' ..
            tostring(not no_number) .. ', first: ' .. tostring(i == 1) .. ', last: ' ..
            tostring(i == M) .. ', breakable-rows: ' .. tostring(breakable_rows) .. ')['))
          out:insert(parts[i])
          out:insert(pandoc.RawBlock('typst', ']'))
        end
      end
    end
    return out
  end

  if el.classes:includes('landscape') then
    -- HTML は紙面が無いので横向きにする意味がない。div のまま残し、
    -- 幅広の表は CSS 側で横スクロールさせる。
    if IS_HTML then return el end
    local out = pandoc.Blocks({ pandoc.RawBlock('typst', '#landscape[') })
    out:extend(el.content)
    out:insert(pandoc.RawBlock('typst', ']'))
    return out
  end

  if el.classes:includes('ipo') then
    -- 記法（div 属性で指定。機能名/処理名/タイトルを別々に扱う）:
    --   ::: {.ipo module="受注管理" caption="受注処理の流れ" label="tbl-x"}
    --   ## 受注登録              ← 見出し = 処理名
    --   ### 入力 … / ### 処理 … / ### 出力 …
    -- 機能名 = module 属性、処理名 = 最初の見出し、タイトル = caption 属性。
    -- module 省略時は旧記法として見出しを「機能名 / 処理名」で分割する（後方互換）。
    --
    -- 分割（複数パート）: 入力/処理/出力 の見出しセットが繰り返し現れたら、各セットを
    --   1パートとして扱い、同じ表番号を共有しつつキャプションに「（i／M）」を付ける
    --   （表の分割 .tbl と同じ流儀）。パートは {{< include >}} でファイル分割してもよい
    --   （Quarto が Lua フィルタより前に展開するため、フィルタからは透過）。
    -- 相互参照: label="tbl-x" を付けると本文 @tbl-x で参照できる。採番・参照解決は
    --   .tbl（自前採番の表）と同じ自前チャネル（typst=<sn-tbl-x>+#_xref／HTML=data-ref）。
    local cap = el.attributes.caption or ''
    local func = el.attributes.module
    local hasModule = (func ~= nil)
    if not hasModule then func = '' end
    local proc = ''
    local titleSeen = false

    -- 入力/処理/出力 の1セット = 1パート。「内容のある現パート」の後に入力見出しが
    -- 再度来たら次パートを開始する（include で分けてもベタ書きでも結果は同じ）。
    local parts = {}
    local function new_part()
      return {
        input = pandoc.Blocks({}), process = pandoc.Blocks({}),
        output = pandoc.Blocks({}), filled = false,
      }
    end
    local part = new_part()
    local cur = nil
    for _, b in ipairs(el.content) do
      if b.t == 'Header' then
        local txt = pandoc.utils.stringify(b.content):gsub('／', '/')
        local key = COLKEY[ascii_lower(txt)]
        if key then
          if key == 'input' and part.filled then
            parts[#parts + 1] = part                    -- 前パートを確定し次パートへ
            part = new_part()
          end
          cur = key
        elseif not titleSeen then
          if hasModule then
            proc = txt                                  -- 新記法: 見出し = 処理名
          else
            func = txt:match('^(.-)[ \t]*/') or txt     -- 旧記法: 見出しを分割
            proc = txt:match('/[ \t]*(.*)$') or ''      -- （%s は使わない。ascii_lower の注記）
          end
          titleSeen = true
        end
      elseif cur then
        part[cur]:insert(b)
        part.filled = true
      end
    end
    if part.filled then parts[#parts + 1] = part end
    local M = #parts
    if M == 0 then return el.content end                -- 入出力の無い .ipo は素通し

    -- 参照 id（label="tbl-x"）。@tbl-x で参照するので tbl- 始まりを要求する（.tbl と同じ）。
    -- label="#tbl-x" のように # を付けてしまっても通るよう、先頭の # は落とす（.tbl と同じ）。
    local hint = (cap ~= '' and 'caption="' .. cap .. '"')
      or (el.attributes.module and 'module="' .. el.attributes.module .. '"')
      or (proc ~= '' and '処理名「' .. proc .. '」') or 'IPO'
    local ref = el.attributes.label
    if ref ~= nil then ref = ref:gsub('^#+', '') end
    if ref ~= nil and not ref:match('^tbl%-') then
      io.stderr:write('[design-doc] 警告: .ipo（' .. hint .. '）の label="' .. ref ..
        '" は tbl- で始まりません。相互参照を無効にします。\n')
      ref = nil
    end

    -- キャプション後ろに付く「（i／M）」。M==1（分割しない）のときは付けない。
    local function suffix(i)
      if M < 2 then return '' end
      return '（' .. i .. '／' .. M .. '）'
    end

    -- HTML: パートごとに「採番キャプション div + IPO 定型枠 div」を出す。表番号は
    --   postprocess-html.js が本文の表と同じ連番で採番して前置する（.tbl と同じ経路）。
    --   先頭パートに data-split-first、ref があれば id（参照リンクの飛び先）と data-ref
    --   （番号を numberOf に登録）を付ける。M==1 でも採番する（PDF は常に採番＝挙動を揃え、
    --   IPO を含む文書で PDF/HTML の表番号がずれる従来の不整合も解消する）。
    if IS_HTML then
      local out = pandoc.Blocks({})
      for i = 1, M do
        if i == 1 and ref then out:insert(html_table_target(ref, cap)) end
        out:insert(split_caption(cap .. suffix(i), ref, i, M))
        out:insert(pandoc.Div({
          pandoc.Div({
            html_cell('ipo-title-label', '機能名'),
            html_cell('ipo-title-value', func),
            html_cell('ipo-title-label', '処理名'),
            html_cell('ipo-title-value', proc),
          }, pandoc.Attr('', { 'ipo-title' })),
          pandoc.Div({
            html_cell('ipo-head', '入力'),
            html_cell('ipo-head', '処理'),
            html_cell('ipo-head', '出力'),
            html_div('ipo-col', parts[i].input),
            html_div('ipo-col', parts[i].process),
            html_div('ipo-col', parts[i].output),
          }, pandoc.Attr('', { 'ipo-frame' })),
        }, pandoc.Attr('', { 'ipo' })))
      end
      return out
    end

    -- 列の中身が図1枚だけなら欄いっぱいに収める（Typst のみ）。パートごとに適用。
    for _, p in ipairs(parts) do
      for _, k in ipairs({ 'input', 'process', 'output' }) do
        local blocks = p[k]
        if #blocks == 1 and blocks[1].t == 'Para' and #blocks[1].content == 1
            and blocks[1].content[1].t == 'Image' then
          p[k] = pandoc.Blocks({ pandoc.RawBlock('typst',
            '#align(center, image("' .. blocks[1].content[1].src ..
            '", width: 100%, height: 138mm, fit: "contain"))') })
        end
      end
    end

    -- typst 文字列（"…"）へ入れる値のエスケープ。
    local function tstr(s) return (s or ''):gsub('\\', '\\\\'):gsub('"', '\\"') end
    local function tcap(i) return tstr(cap .. suffix(i)) end

    -- #ipo(...) を組む。parts = ((input:[…], process:[…], output:[…], cap:"…（i／M）"), …)。
    -- 先頭パートで表番号を1回だけ step し、全パートが同じ番号を表示する（採番と <sn-ref>
    -- ラベル配置は lib.typ の ipo() が行う。パート間は改ページ、全体で横向き1様式。
    local refarg = ref and ('  ref: "' .. ref .. '",\n') or ''
    local out = pandoc.Blocks({ pandoc.RawBlock('typst',
      '#ipo(\n  function-name: "' .. tstr(func) ..
      '",\n  process-name: "' .. tstr(proc) .. '",\n' .. refarg .. '  parts: (') })
    for i = 1, M do
      out:insert(pandoc.RawBlock('typst', '\n    (input: ['))
      out:extend(parts[i].input)
      out:insert(pandoc.RawBlock('typst', '],\n     process: ['))
      out:extend(parts[i].process)
      out:insert(pandoc.RawBlock('typst', '],\n     output: ['))
      out:extend(parts[i].output)
      out:insert(pandoc.RawBlock('typst', '],\n     cap: "' .. tcap(i) .. '"),'))
    end
    out:insert(pandoc.RawBlock('typst', '\n  ),\n)'))
    return out
  end

end

-- ============================================================
--  セル先頭のリストを #block[…] で囲む（typst 出力のみ）。
--
--  Pandoc の typst 出力は、セルの最初のブロックだけを `[` の直後（＝行の途中）に置き、
--  2つ目以降の行は自前のインデントで書く。そのためセルの先頭にリストがあると
--  1項目目だけ桁が飛び抜けて大きくなり、typst は続く項目を「字下げが浅くなった」と
--  読んで入れ子を平坦化してしまう（果物 > りんご が兄弟になる）。HTML は AST から
--  直接組むので正しく、PDF だけが崩れる。
--
--  リストを Div（typst では #block[…]）で囲むと、リストは `[` の次の行から始まり
--  全行が同じ基準で書かれるので、桁ずれが起きない。入れ子でないリストでも見た目は
--  変わらないため、条件分岐せず一律に適用する（挙動を1つに保つ）。
-- ============================================================
local function wrap_leading_list(rows)
  for _, row in ipairs(rows) do
    for _, cell in ipairs(row.cells) do
      local first = cell.contents[1]
      if first and (first.t == 'BulletList' or first.t == 'OrderedList') then
        cell.contents = pandoc.Blocks({ pandoc.Div(cell.contents) })
      end
    end
  end
end

function Table(t)
  if not IS_TYPST then return end
  wrap_leading_list(t.head.rows)
  for _, body in ipairs(t.bodies) do wrap_leading_list(body.body) end
  return t
end

-- ============================================================
--  番号付きリストの項目への参照（@num-x）
--
--  書き方: 項目の（最初の段落の）末尾に {#num-x} を書き、本文で @num-x と参照する。
--    3. 測定値を記録する。 {#num-proc-3}
--    手順 @num-proc-3 で記録した値を報告する。   → PDF「手順 (3) で」/ HTML「手順 3 で」
--  表示は参照先の項目の記号そのもの（自分の段だけ。親の番号は付けない）。PDF は深さで
--  (1)→①→(ア)→a)→(a)（ddq.list-numbering で変えられる）、HTML は 1, 2, 3…（ブラウザの番号）。
--
--  Pandoc は見出しと違ってリスト項目の {#…} を属性として読まず、ただの文字（Str）として
--  渡す。そこで項目の最初の段落の末尾の文字をつなげて {#num-…} に合うかを見て取り除き、
--  項目の先頭に参照先の印を置く:
--    typst … #metadata((depth: 深さ, n: 番号))<num-x>。参照は lib.typ の #_num-ref が
--            この印を query して記号を作る（綴り違いでも組版を止めず赤い「?」）。
--    HTML … <span id="num-x" data-num-label="番号">。参照は <a class="quarto-xref"> で出し、
--            別の章ファイルの項目は postprocess-html.js が全ページを見て番号と href を直す。
--  Quarto の crossref は図表と見出ししか扱わないので、表（@tbl-）と同じく自前で解決する。
--  深さは番号付きリストの入れ子だけを数える（箇条書き（-）を挟んでも段は進まない。
--  typst の enum の数え方と同じ）。番号は「始まりの番号 + 何番目か」。
--
--  あわせて PDF の「途中の番号から始まるリスト」（3. から書いたリスト）を直す。Pandoc は
--  start ≠ 1 のリストに #set enum(numbering: "1.", start: 3) を付けるため、記号が (3) でなく
--  「3.」になっていた（参照の (3) と食い違う）。start を Pandoc に渡さず、自前の
--  #set enum(start: 3) で包んで記号を細別番号のままにする。set は入れ子のリストにも
--  効いてしまうので、包んだリストの直下の入れ子は自分の start で包み直す。
-- ============================================================
local num_labels = {}          -- id -> 表示（HTML 用。typst は lib.typ が作る）
local num_seen = {}            -- id -> true（重複の検出）
-- 段落末尾の {#num-…} を取り除き、id を返す（無ければ nil）。inl は Inlines（その場で直す）。
local function take_num_marker(inl)
  local acc = ''
  for k = #inl, 1, -1 do
    local x = inl[k]
    if x.t == 'Str' then acc = x.text .. acc
    elseif x.t == 'Space' or x.t == 'SoftBreak' then acc = ' ' .. acc
    else return nil end
    local pre, id = acc:match('^(.-)%s*{#(num%-[%w_%-]+)%s*}%s*$')
    if id then
      for _ = #inl, k, -1 do inl:remove() end
      if pre ~= '' then inl:insert(pandoc.Str(pre)) end
      while #inl > 0 and (inl[#inl].t == 'Space' or inl[#inl].t == 'SoftBreak') do inl:remove() end
      return id
    end
    if acc:find('{', 1, true) then return nil end
  end
  return nil
end

local mark_num_lists

-- 1 つの番号付きリストを処理して返す。depth = このリストの段（1 始まり）。
-- wrapped = 祖先のリストを #set enum(start: …) で包んだか（typst のみ意味を持つ）。
local function mark_num_list(list, depth, wrapped)
  local start = list.listAttributes.start or 1
  local own_wrap = IS_TYPST and (start ~= 1 or wrapped)
  local items = pandoc.List()
  for i, item in ipairs(list.content) do
    local blocks = pandoc.Blocks(item)
    local first = blocks[1]
    if first and (first.t == 'Plain' or first.t == 'Para') then
      local inl = first.content
      local id = take_num_marker(inl)
      if id then
        local n = start + i - 1
        if num_seen[id] then
          io.stderr:write('[design-doc] 警告: 番号付きリストの {#' .. id .. '} が2回以上あります。' ..
            '参照は最初の項目を指します\n')
        else
          num_seen[id] = true
          num_labels[id] = tostring(n)
          if IS_TYPST then
            inl:insert(1, pandoc.RawInline('typst', string.format(
              '#metadata((depth: %d, n: %d))<%s>', depth, n, id)))
          else
            inl:insert(1, pandoc.Span({}, { id = id, ['data-num-label'] = tostring(n) }))
          end
        end
        first.content = inl
        blocks[1] = first
      end
    end
    items:insert(mark_num_lists(blocks, depth, own_wrap))
  end
  list.content = items
  if not own_wrap then return list end
  -- typst: start を Pandoc に渡さず（渡すと記号が「3.」になる）、自前の set で包む。
  list.listAttributes = pandoc.ListAttributes(1, list.listAttributes.style, list.listAttributes.delimiter)
  return pandoc.Div({ pandoc.RawBlock('typst', '#set enum(start: ' .. start .. ')'), list })
end

-- blocks の中の（いちばん外側の）番号付きリストを処理する。表のセル・callout・div の中も
-- たどる（topdown で降り、見つけたリストの中は mark_num_list が深さを進めてたどる）。
mark_num_lists = function(blocks, depth, wrapped)
  return blocks:walk({
    traverse = 'topdown',
    OrderedList = function(l) return mark_num_list(l, depth + 1, wrapped), false end,
  })
end

local function mark_num_items(doc)
  doc.blocks = mark_num_lists(doc.blocks, 0, false)
  return doc
end

-- @num-x の参照。typst は lib.typ の _num-ref（無ければ赤い「?」）、HTML は自前アンカー
-- （同じ章ファイルの項目なら番号を入れる。別ファイルの項目は postprocess-html.js が直す）。
local function num_ref(id)
  if IS_TYPST then
    if not num_seen[id] then
      io.stderr:write('[design-doc] 警告: @' .. id .. ' の参照先（番号付きリストの {#' .. id ..
        '}）が見つかりません\n')
    end
    return pandoc.RawInline('typst', '#_num-ref("' .. id .. '")')
  end
  if crossref_options['ref-hyperlink'] == false then
    return pandoc.RawInline('html', '<span data-ddq-ref="' .. html_escape(id) .. '">' ..
      (num_labels[id] or '?') .. '</span>')
  end
  return pandoc.RawInline('html', '<a href="#' .. id .. '" class="quarto-xref">' ..
    (num_labels[id] or '?') .. '</a>')
end

-- Standard Quarto references are left to its resolver. Typst's split
-- tables and IPO groups have their own location, collected before Cite.
function Cite(el)
  if #el.citations ~= 1 then return end
  local cite = el.citations[1]
  local id = cite.id
  if id:match('^num%-') then return num_ref(id) end
  if IS_TYPST and custom_tables[id] then
    local prefix = cite.mode == pandoc.SuppressAuthor and pandoc.Inlines{}
      or (#cite.prefix > 0 and cite.prefix or crossref_options['tbl-prefix']
        or pandoc.Inlines{pandoc.Str(quarto.doc.language['crossref-tbl-prefix']
          or quarto.doc.language['crossref-tbl-title'] or 'Table')})
    local rendered = pandoc.write(pandoc.Pandoc({pandoc.Plain(prefix)}), 'typst'):gsub('[\r\n]+$', '')
    return pandoc.RawInline('typst', '#_xref("' .. id .. '", supplement: [' .. rendered .. '])')
  end
end

-- ============================================================
--  セル内・段落内の改行 <br> / <br/> を、フォーマット非依存の LineBreak にする。
--
--  Pandoc は生 HTML の <br> を typst 出力では捨てるため、そのままだと HTML では
--  改行するが PDF(typst) では改行しない。LineBreak に変換すると typst=linebreak /
--  HTML=<br> の両方に描画され、パイプ表・グリッド表のどちらのセルでも効く。
-- ============================================================
function RawInline(el)
  if el.format == 'html' and el.text:match('^<[bB][rR]%s*/?>$') then
    return pandoc.LineBreak()
  end
end

-- ============================================================
--  章ファイルに h1 が無いとき Quarto book が補う「空の h1」を捨てる。
--
--  Quarto は章ファイルの先頭 h1 を章題として扱い、無ければ空の見出し（`= `）を
--  先頭に足す。PDF ではそれが採番されて「1.」だけの行になり、以降の章番号が
--  1つずれる（目次より前に見出しの無い改正履歴だけを置いたときに起きる）。
-- ============================================================
function Header(el)
  if el.level == 1 and #el.content == 0 then
    return {}
  end
end

-- ============================================================
--  目次（toc: true）を前付け（index.qmd）の後ろに置く（PDF のみ）
--
--  並びを「（表紙）→ index.qmd → 目次 → 本文」にする。Typst の design-doc() は
--  本文の前に目次を出すので、そのままだと「目次 → index.qmd → 本文」になる。
--
--  境目の見つけ方: Quarto の book は1冊に繋いだ原稿の各章ファイルの先頭に
--  `<!-- quarto-file-metadata: <base64 JSON> -->` を挟む（JSON に bookItemFile が
--  入る）。index.qmd の次に来るこの印の直前が「前付けの終わり」である。
--  章の h1 を数える方式は採らない。index.qmd に見出しが無いとき Quarto が補う空の
--  h1 は上の Header() が消すので、h1 の数え方では境目が1章ずれる。
--
--  ここで置いたときは メタデータ toc-placed を立て、typst-show.typ 経由で
--  design-doc() に先頭の目次を出させない（2つ出さない）。
--  原稿に ```{=typst} #design-toc() ``` が既にあれば、そちらの位置を尊重して
--  自動では置かない（このときも先頭の目次は止める）。
--  index.qmd の後ろに章が無い（前付けだけの文書）とき、および _quarto.yml で
--  toc-position: top としたときは何もせず、従来どおり先頭（表紙の次）に出す。
-- ============================================================
local function file_metadata(el)
  if el.t ~= 'RawBlock' or el.format ~= 'html' then return nil end
  local b64 = el.text:match('^<!%-%- quarto%-file%-metadata: ([A-Za-z0-9+/=]+) %-%->')
  if not b64 then return nil end
  local ok, meta = pcall(function() return pandoc.json.decode(quarto.base64.decode(b64)) end)
  if ok and type(meta) == 'table' then return meta end
  return nil
end

function Pandoc(doc)
  if FORMAT ~= 'typst' then return nil end
  if not (PANDOC_WRITER_OPTIONS and PANDOC_WRITER_OPTIONS.table_of_contents) then return nil end
  -- toc-position: top なら従来どおり先頭（表紙の次・前付けの前）に出す。
  local ddq = doc.meta.ddq or {}
  local pos = ddq['toc-position'] and pandoc.utils.stringify(ddq['toc-position'])
  if pos == 'top' then return nil end

  local manual = false
  doc.blocks:walk({
    RawBlock = function(el)
      if el.format == 'typst' and el.text:find('#design%-toc%(') then manual = true end
    end,
  })
  if manual then
    doc.meta['toc-placed'] = true
    return doc
  end

  local index_at, next_at = nil, nil
  for i, b in ipairs(doc.blocks) do
    local m = file_metadata(b)
    if m then
      if index_at then next_at = i; break end
      if m.bookItemFile == 'index.qmd' or m.bookItemFile == 'index.md' then index_at = i end
    end
  end
  if not index_at then return nil end
  next_at = next_at or #doc.blocks + 1

  local title = doc.meta['toc-title'] and pandoc.utils.stringify(doc.meta['toc-title']) or '目 次'
  local depth = PANDOC_WRITER_OPTIONS.toc_depth or 3
  local esc = title:gsub('\\', '\\\\'):gsub('"', '\\"')
  doc.blocks:insert(next_at, pandoc.RawBlock('typst', string.format(
    '#pagebreak(weak: true)\n#design-toc(title: "%s", depth: %d)', esc, depth)))
  doc.meta['toc-placed'] = true
  return doc
end

-- ddq.list-numbering（番号付きリストの 1〜5 段目の書式）を確かめて typst-show.typ に渡す。
-- Typst の numbering は書式の誤りを黙って別の記号にすることがある（"Item 1" は先頭の I を
-- 番号とみなして I, II になる）。そこで「記号 1 つ＋かっこ・句読点」だけを通す。HTML の記号は
-- 変わらないが、執筆者の確認でも誤りに気づけるように、検査は HTML でも行う。
local LIST_SYMBOLS = { '1', '①', 'ア', 'イ', 'あ', 'い', '一', 'a', 'A', 'i', 'I' }
local LIST_AFFIXES = '()（）[]［］〔〕「」.．,、-:'
local function only_affixes(s)
  for _, cp in utf8.codes(s) do
    if not LIST_AFFIXES:find(utf8.char(cp), 1, true) then return false end
  end
  return true
end

local function valid_list_pattern(s)
  -- 引用符の無い 1. は YAML の数値になり「1」で届く。書いたとおりに出ないので、飾りの無い 1 は通さない
  if s == '1' then return false end
  for _, symbol in ipairs(LIST_SYMBOLS) do
    local from, to = s:find(symbol, 1, true)
    if from and only_affixes(s:sub(1, from - 1)) and only_affixes(s:sub(to + 1)) then return true end
  end
  return false
end

local function list_numbering(meta)
  local value = pandoc.utils.type(meta.ddq) == 'table' and meta.ddq['list-numbering'] or nil
  if value == nil then return end
  local function fail(reason)
    -- Quarto は error() を表示用に差し替えていて、発行が止まらない。ここで終了させる。
    io.stderr:write('[DDQ] ddq.list-numbering ' .. reason ..
      '\n  例: list-numbering: ["(1)", "①", "(ア)", "a)", "(a)"]\n')
    os.exit(1)
  end
  if pandoc.utils.type(value) ~= 'List' then fail('には、1〜5 段目の書式を [ ] の中に 5 つ並べてください。') end
  if #value ~= 5 then
    fail('には、1〜5 段目の書式を 5 つ並べてください（いまは ' .. #value .. ' つです）。')
  end
  local patterns = {}
  for level, item in ipairs(value) do
    local kind = pandoc.utils.type(item)
    local text = (kind == 'Inlines' or kind == 'string') and pandoc.utils.stringify(item) or ''
    if not valid_list_pattern(text) then
      fail('の ' .. level .. ' 段目「' .. text .. '」は使えません。' .. table.concat(LIST_SYMBOLS, ' ') ..
        ' のどれか 1 つをかっこ・句読点で飾り、引用符で囲んでください。')
    end
    patterns[level] = '"' .. text .. '"'
  end
  meta['ddq-list-numbering'] = pandoc.MetaInlines{
    pandoc.RawInline('typst', '(' .. table.concat(patterns, ', ') .. ')')}
end

-- ============================================================
--  フィルタの順序: 文書全体の下準備 → 各要素の変換
--
--  上の要素ごとの関数（CodeBlock・Div など）はグローバルに定義しているが、グローバルの
--  フィルタでは文書全体（Pandoc）が最後に回るので、文書全体を先に見られない。そこで
--  段を分けて返す: 1 段目で相互参照の設定と採番する表を集め、2 段目以降で要素ごとに変換する。
--  2 段目は、定義されたグローバル関数を要素名で集めて作る（関数を足したときに書き漏らさない）。
-- ============================================================
local function prepare(doc)
  list_numbering(doc.meta)
  crossref_options = doc.meta.crossref or pandoc.MetaMap({})
  if IS_HTML then
    -- These three categories use DDQ's decimal sequence. The HTML
    -- post-quarto filter gives their caption renderer a placeholder.
    for _, kind in ipairs({'fig', 'tbl', 'lst'}) do
      crossref_options[kind .. '-labels'] = pandoc.MetaString('arabic')
    end
    doc.meta.crossref = crossref_options
  end
  doc:walk({
    Div = function(el)
      if IS_TYPST and (el.classes:includes('tbl') or el.classes:includes('ipo')) then
        local id = (el.attributes.label or ''):gsub('^#+', '')
        if id:match('^tbl%-') and not el.classes:includes('unnumbered') then
          custom_tables[id] = true
        end
      end
    end,
  })
  return doc
end

local ELEMENT_FILTERS = {
  -- 文書・リスト
  'Pandoc', 'Meta', 'Blocks', 'Inlines', 'Block', 'Inline',
  -- ブロック要素
  'BlockQuote', 'BulletList', 'CodeBlock', 'DefinitionList', 'Div', 'Figure', 'Header',
  'HorizontalRule', 'LineBlock', 'OrderedList', 'Para', 'Plain', 'RawBlock', 'Table',
  -- インライン要素
  'Cite', 'Code', 'Emph', 'Image', 'LineBreak', 'Link', 'Math', 'Note', 'Quoted', 'RawInline',
  'SmallCaps', 'SoftBreak', 'Space', 'Span', 'Str', 'Strikeout', 'Strong', 'Subscript',
  'Superscript', 'Underline',
}
local element_filter = {}
for _, name in ipairs(ELEMENT_FILTERS) do
  if type(_ENV[name]) == 'function' then element_filter[name] = _ENV[name] end
end

-- 番号付きリストの {#num-x} は、参照（Cite）を置き換える 2 段目より前に集めておく
-- （2 段目の Cite が番号を引けるように。表のセル内のリストも .tbl の組み立て前に拾う）。
return { { Pandoc = prepare }, { Pandoc = mark_num_items }, element_filter }
