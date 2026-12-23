/** 記入例を原稿のどこにどう入れるか。VSCode に依存しない。 */

import { isTblFence } from '../tableEditor/formats/tbl/parseTblAttributes';
import { scanFences } from '../tableEditor/markdown-document/findTblBlock';

type Range = { start: number; end: number };

/** `line` 行の `from`〜`to` 桁を `text` に置き換える */
export type Insertion = { line: number; from: number; to: number; text: string };

const isBlank = (line: string | undefined) => line === undefined || line.trim() === '';

/** 閉じているコードブロックの行範囲（フェンスの行を含む） */
function codeBlocks(lines: string[], from: number): Range[] {
  const blocks: Range[] = [];
  for (let i = from; i < lines.length; i++) {
    const fence = /^\s*(`{3,}|~{3,})/.exec(lines[i])?.[1];
    if (!fence) continue;
    const close = new RegExp(`^\\s*\\${fence[0]}{${fence.length},}\\s*$`);
    const end = lines.findIndex((line, n) => n > i && close.test(line));
    if (end < 0) continue;
    blocks.push({ start: i, end });
    i = end;
  }
  return blocks;
}

/** 中に入れると壊れる範囲（YAML の前書き・コードブロック・`.tbl`） */
function closedRanges(lines: string[]): Range[] {
  const ranges: Range[] = [];
  if (/^---\s*$/.test(lines[0] ?? '')) {
    const end = lines.findIndex((line, i) => i > 0 && /^(---|\.\.\.)\s*$/.test(line));
    if (end > 0) ranges.push({ start: 0, end });
  }
  const code = codeBlocks(lines, ranges.length > 0 ? ranges[0].end + 1 : 0);
  ranges.push(...code);
  // コードの中の `:::` を囲みと読まないように伏せる
  const visible = lines.map((line, i) => (code.some((r) => r.start <= i && i <= r.end) ? '' : line));
  const divs = scanFences(visible);
  if (divs.ok) {
    for (const div of divs.blocks) {
      if (isTblFence(div.header)) ranges.push({ start: div.startLine, end: div.endLine });
    }
  }
  return ranges;
}

/**
 * カーソルの行に記入例を入れる。前後には空行を置く（記法の多くが空行を要るため）。
 * 文章・表・コードの途中なら、壊さないようにそのまとまりの後ろへ入れる。
 */
export function planInsertion(lines: string[], cursor: number, source: string): Insertion {
  const ranges = closedRanges(lines);
  const inside = ranges.filter((r) => r.start <= cursor && cursor <= r.end);

  if (inside.length === 0 && isBlank(lines[cursor])) {
    const before = cursor > 0 && !isBlank(lines[cursor - 1]) ? '\n' : '';
    const after = isBlank(lines[cursor + 1]) ? '' : '\n';
    return { line: cursor, from: 0, to: (lines[cursor] ?? '').length, text: before + source + after };
  }

  let last = Math.max(cursor, ...inside.map((r) => r.end));
  const isFence = (line: string) => /^\s*:{3,}/.test(line);
  if (inside.length === 0 && !isFence(lines[cursor])) {
    while (
      !isBlank(lines[last + 1]) &&
      !isFence(lines[last + 1]) &&
      !ranges.some((r) => r.start === last + 1)
    ) {
      last += 1;
    }
  }
  const at = lines[last].length;
  return { line: last, from: at, to: at, text: `\n\n${source}${isBlank(lines[last + 1]) ? '' : '\n'}` };
}

const ID = '(?:fig|tbl|sec|lst|eq|num)-[\\w-]+';

/** 原稿で使っている参照 ID（`{#fig-x}`・`label="tbl-x"`） */
export function definedIds(text: string): string[] {
  return [...text.matchAll(new RegExp(`(?:#|\\blabel="#?)(${ID})`, 'g'))].map((m) => m[1]);
}

/** 記入例が付ける ID が原稿にもうあれば、`-2`・`-3` … を付けて重ならないようにする */
export function withFreshIds(source: string, used: Set<string>): string {
  return definedIds(source).reduce((text, id) => {
    if (!used.has(id)) return text;
    let n = 2;
    while (used.has(`${id}-${n}`)) n += 1;
    return text.replace(new RegExp(`${id}(?![\\w-])`, 'g'), `${id}-${n}`);
  }, source);
}
