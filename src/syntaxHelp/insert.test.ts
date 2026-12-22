import { describe, expect, it } from 'vitest';

import { definedIds, planInsertion, withFreshIds } from './insert';

/** 計画どおりに書き換えた原稿 */
function apply(text: string, cursor: number, source = 'X') {
  const lines = text.split('\n');
  const { line, from, to, text: inserted } = planInsertion(lines, cursor, source);
  lines[line] = lines[line].slice(0, from) + inserted + lines[line].slice(to);
  return lines.join('\n');
}

describe('記入例を入れる場所', () => {
  it('空行ならその行に入れ、前後に空行を 1 つ置く', () => {
    expect(apply('a\n\nb', 1)).toBe('a\n\nX\n\nb');
    expect(apply('a\n\n\n\nb', 2)).toBe('a\n\nX\n\nb');
    expect(apply('', 0)).toBe('X');
    expect(apply('a\n  \n', 1)).toBe('a\n\nX\n');
  });

  it('文章や表の途中なら、そのまとまりの後ろに入れる', () => {
    expect(apply('a\nb\n\nc', 0)).toBe('a\nb\n\nX\n\nc');
    expect(apply('| a |\n|---|\n| 1 |', 1)).toBe('| a |\n|---|\n| 1 |\n\nX');
  });

  it('前書き・コード・.tbl の中なら、閉じた後ろに入れる', () => {
    expect(apply('---\ntitle: t\n\n---\n本文', 2)).toBe('---\ntitle: t\n\n---\n\nX\n\n本文');
    expect(apply('```text\na\n\nb\n```\n\nc', 2)).toBe('```text\na\n\nb\n```\n\nX\n\nc');
    const tbl = '::: {.tbl}\n| a |\n|---|\n| 1 |\n\n| a |\n|---|\n| 2 |\n:::';
    expect(apply(`${tbl}\n本文`, 4)).toBe(`${tbl}\n\nX\n\n本文`);
  });

  it('横向きページや注意書きの中には、そのまま入れる', () => {
    expect(apply('::: {.landscape}\n\n:::', 1)).toBe('::: {.landscape}\n\nX\n\n:::');
    expect(apply('::: {.callout-note}\n本文\n:::', 1)).toBe('::: {.callout-note}\n本文\n\nX\n\n:::');
    expect(apply('::: {.landscape}\n本文\n:::', 0)).toBe('::: {.landscape}\n\nX\n\n本文\n:::');
  });

  it('コードの中の ::: は囲みと読まない', () => {
    expect(apply('```text\n::: {.tbl}\n```\n\na\n\n:::', 3)).toBe('```text\n::: {.tbl}\n```\n\nX\n\na\n\n:::');
  });
});

describe('参照 ID', () => {
  it('見出し・図・表・項目の ID を拾い、参照（@）は拾わない', () => {
    expect(definedIds('## a {#sec-a}\n::: {.tbl label="tbl-b"}\n```{#lst-c .sql}\n@fig-d {#num-e}')).toEqual([
      'sec-a',
      'tbl-b',
      'lst-c',
      'num-e'
    ]);
  });

  it('使われている ID なら番号を付け、同じ記入例の中の参照もそろえる', () => {
    const source = '## a {#sec-perf}\n\n@sec-perf と @sec-perf-x';
    expect(withFreshIds(source, new Set())).toBe(source);
    expect(withFreshIds(source, new Set(['sec-perf']))).toBe('## a {#sec-perf-2}\n\n@sec-perf-2 と @sec-perf-x');
    expect(withFreshIds('{#sec-perf}', new Set(['sec-perf', 'sec-perf-2']))).toBe('{#sec-perf-3}');
  });

  it('参照するだけの記入例は変えない', () => {
    expect(withFreshIds('@tbl-user に示す', new Set(['tbl-user']))).toBe('@tbl-user に示す');
  });
});
