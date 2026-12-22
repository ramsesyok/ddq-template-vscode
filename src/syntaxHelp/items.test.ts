/** 記法の一覧。記入例を本物の pandoc と template/design-doc.lua（PDF の経路）に通す。 */

import { spawnSync } from 'node:child_process';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';

import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { planMermaid } from '../mermaid/plan';
import { findPandoc } from '../testing/pandoc';
import { CATEGORIES, SYNTAX_ITEMS, type SyntaxItem } from './items';
import { searchItems } from './search';

const item = (id: string) => SYNTAX_ITEMS.find((i) => i.id === id)!;

describe('記法の一覧', () => {
  it('ID が重ならず、どの分類にも項目があり、どの項目も早見表に載る', () => {
    expect(new Set(SYNTAX_ITEMS.map((i) => i.id)).size).toBe(SYNTAX_ITEMS.length);
    for (const c of CATEGORIES) expect(SYNTAX_ITEMS.some((i) => i.category === c.id)).toBe(true);
    expect(SYNTAX_ITEMS.filter((i) => i.cheat.length === 0)).toEqual([]);
  });
});

describe('検索', () => {
  const ids = (query: string) => searchItems(query, 'all').map((i) => i.id);

  it('記法の名前を知らなくても、やりたいことの言葉で見つかる', () => {
    expect(ids('結合')).toEqual(['tbl-merge', 'grid-header']);
    expect(ids('改ページ')).toEqual(expect.arrayContaining(['pagebreak', 'tbl-split']));
    expect(ids('merge-cols')).toContain('tbl-merge');
  });

  it('全角・大文字を区別せず、空白で区切った言葉をすべて含むものに絞る', () => {
    expect(ids('ＩＰＯ')).toEqual(ids('ipo'));
    expect(ids('ipo 分割')).toEqual(['ipo-split']);
    expect(ids('どこにも無い言葉')).toEqual([]);
  });

  it('探していないときは分類で絞り、探しているあいだは全部から探す', () => {
    expect(searchItems(' ', 'figure').every((i) => i.category === 'figure')).toBe(true);
    expect(searchItems('', 'all')).toHaveLength(SYNTAX_ITEMS.length);
    expect(searchItems('ipo', 'figure').map((i) => i.id)).toContain('ipo');
  });
});

const pandoc = findPandoc();

describe.skipIf(!pandoc)('記入例と実際の変換（pandoc が無い環境ではスキップ）', () => {
  let folder: string;

  beforeAll(() => {
    folder = fs.mkdtempSync(path.join(os.tmpdir(), 'ddq-syntax-'));
    const template = path.join(__dirname, '..', '..', 'template');
    const ext = path.join(folder, '_extensions', 'ddq');
    fs.mkdirSync(ext, { recursive: true });
    for (const name of ['_extension.yml', 'design-doc.lua', 'mermaid-config.json']) {
      fs.copyFileSync(path.join(template, name), path.join(ext, name));
    }
    // mermaid は拡張が描いた SVG を読むだけなので、同じ名前の仮の SVG を置く
    fs.writeFileSync(path.join(folder, 'all.qmd'), SYNTAX_ITEMS.map((i) => i.source).join('\n\n'));
    fs.mkdirSync(path.join(folder, 'diagrams'));
    for (const job of planMermaid(folder, '').jobs) {
      fs.writeFileSync(job.svg, '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 50"></svg>');
    }
  });

  afterAll(() => fs.rmSync(folder, { recursive: true, force: true }));

  function convert(source: string) {
    const r = spawnSync(
      pandoc!,
      ['-f', 'markdown', '-t', 'typst', '--lua-filter=_extensions/ddq/design-doc.lua'],
      { cwd: folder, input: `${source}\n`, encoding: 'utf8' }
    );
    return { status: r.status, warnings: r.stderr, typst: r.stdout };
  }

  it.each(SYNTAX_ITEMS.map((i): [string, SyntaxItem] => [i.title, i]))('%s', (_title, i) => {
    const r = convert(i.source);
    expect(r).toMatchObject({ status: 0, warnings: '' });
    expect(r.typst.trim()).not.toBe('');
    // 囲みとして読めていれば `:::` は残らない
    expect(r.typst).not.toContain(':::');
  });

  it('独自記法はテンプレートの部品になる', () => {
    expect(convert(item('tbl').source).typst).toContain('#_tbl-auto(cap: "ユーザ属性"');
    expect(convert(item('tbl-breakable').source).typst).toContain('breakable-rows: true');
    expect(convert(item('tbl-unnumbered').source).typst).toContain('numbered: false');
    expect(convert(item('tbl-split').source).typst.match(/#_tbl-auto\(/g)).toHaveLength(2);
    expect(convert(item('ipo').source).typst).toContain('process-name: "受注登録"');
    expect(convert(item('ipo-split').source).typst.match(/\(input: \[/g)).toHaveLength(2);
    expect(convert(item('landscape').source).typst).toContain('#landscape[');
    expect(convert(item('xref-list-item').source).typst).toContain('#_num-ref("num-record")');
    expect(convert(item('design-toc').source).typst).toContain('#design-toc()');
  });

  it('誤った記入例なら警告が出る（この検査が素通りしていないこと）', () => {
    expect(convert(item('tbl').source.replace('tbl-user', 'user')).warnings).toContain('警告');
  });
});
