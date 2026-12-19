-- The built-in orange-book filter is selected only for plain typst in a
-- book. The DDQ format uses the same Quarto file metadata and keeps its
-- own page rules. The appendix divider precedes the first appendix file.
--
-- 章番号は Typst の見出しカウンタにそのまま数えさせる（2系・3系と同じ通し番号）。
-- 章ファイルの先頭で Quarto の bookItemNumber に合わせ直してはいけない。Quarto は
-- 1ファイル=1章で数えるので、1ファイルに h1 が複数ある（例: index.qmd の前付けに
-- 「# 前付けA」「# 前付けB」「# 前付けC」）と次の章が「2.」に戻り、番号が重複する。
local function heading(el)
  local metadata = quarto.doc.file_metadata()
  local file = metadata and metadata.file
  if el.level ~= 1 or not file then return end
  if file.bookItemType == "appendix" then
    local numbered = tostring(PANDOC_WRITER_OPTIONS.number_sections == true)
    return pandoc.RawBlock("typst", '#show: appendices.with("付録", numbered: ' .. numbered .. ')')
  end
end

local function metadata(meta)
  local xref = meta.crossref or {}
  local lang = meta.lang and pandoc.utils.stringify(meta.lang):match("^%a+")
  if lang then meta["ddq-typst-lang"] = pandoc.MetaString(lang:lower()) end
  meta["ddq-table-title"] = xref["tbl-title"]
    or pandoc.Inlines{pandoc.Str(quarto.doc.language["crossref-tbl-title"] or "Table")}
  if xref["ref-hyperlink"] == false then meta["ddq-hide-reference-links"] = true end
  if not PANDOC_WRITER_OPTIONS.number_sections then meta["ddq-hide-heading-numbers"] = true end

  -- ddq.page-style（ページ様式の .typ。執筆フォルダからのパス）を typst-show.typ に渡す。
  -- 文字列のまま渡すと Typst の書き出しが `_` などをエスケープしてパスが壊れるので、生の
  -- Typst として渡す。Typst の文字列に入れるので、区切りは / にそろえ、" は受け付けない。
  local ddq = meta.ddq
  if type(ddq) == "table" and ddq["page-style"] ~= nil then
    local path = pandoc.utils.stringify(ddq["page-style"]):gsub("\\", "/"):gsub("^/+", "")
    if path:find('"', 1, true) then
      error('[DDQ] ddq.page-style のパスに " は使えません: ' .. path)
    end
    if path ~= "" then
      meta["ddq-page-style"] = pandoc.MetaInlines{pandoc.RawInline("typst", path)}
    end
  end

  -- Quarto leaves these keys out of the metadata when omitted. The page
  -- style (ddq.page-style) decides the paper margins and page numbers.
  for _, key in ipairs({"papersize", "margin", "page-numbering", "columns"}) do
    local value = meta[key]
    if value ~= nil then
      local text = pandoc.utils.stringify(value)
      if not (key == "papersize" and text:lower() == "a4") and not (key == "columns" and text == "1") then
        io.stderr:write("[DDQ] 警告: " .. key ..
          " は発行 PDF のページ様式（A4・余白・ページ番号。ddq.page-style）を優先するため反映されません。\n")
      end
    end
  end
  return meta
end

return quarto.utils.combineFilters({
  quarto.utils.file_metadata_filter(),
  { Meta = metadata, Header = heading },
})
