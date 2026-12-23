/**
 * @vitest-environment jsdom
 */
/** 記法ヘルプの画面。どの項目も開けて、検索・分類・挿入・コピーが拡張に届くことを見る。 */

import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { SYNTAX_ITEMS } from '../items';
import type { FromSyntaxHelp } from '../messages';
import { SyntaxHelp } from './SyntaxHelp';

const posted: FromSyntaxHelp[] = [];
let saved: unknown;

vi.mock('./vscodeApi', () => ({
  vscode: () => ({
    postMessage: (m: FromSyntaxHelp) => posted.push(m),
    getState: () => saved,
    setState: (s: unknown) => (saved = s)
  })
}));

let container: HTMLDivElement;
let root: Root;

function mount() {
  container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
  act(() => root.render(<SyntaxHelp />));
}

function button(text: string) {
  const found = [...container.querySelectorAll('button')].find((b) => b.textContent!.includes(text));
  if (!found) throw new Error(`ボタン「${text}」が無い`);
  return found;
}

const click = (text: string) => act(() => button(text).click());
const titles = () => [...container.querySelectorAll('.title')].map((t) => t.textContent);

function search(text: string) {
  const input = container.querySelector('input')!;
  act(() => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, text);
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
}

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  posted.length = 0;
  saved = undefined;
  mount();
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

describe('記法ヘルプの画面', () => {
  it('起動すると ready を送り、全項目をやりたいことの名前で並べる', () => {
    expect(posted).toEqual([{ type: 'ready' }]);
    expect(titles()).toEqual(SYNTAX_ITEMS.map((i) => i.title));
    expect(container.querySelectorAll('.badge')).toHaveLength(SYNTAX_ITEMS.filter((i) => i.kind === 'ddq').length);
  });

  it.each(SYNTAX_ITEMS.map((i) => [i.title, i] as const))('「%s」を開くと、できあがりと書き方が出る', (title, item) => {
    const row = [...container.querySelectorAll('h2 button')].find(
      (b) => b.querySelector('.title')!.textContent === title
    ) as HTMLButtonElement;
    act(() => row.click());
    expect(container.querySelector('.preview')!.textContent).not.toBe('');
    expect(container.querySelector('.source')!.textContent).toBe(item.source);
    expect(container.querySelector('.detail p')!.textContent).toBe(item.note);
  });

  it('結合した表の見本は、セルが結合されている', () => {
    click('同じ値のセルを縦にまとめる');
    expect([...container.querySelectorAll('td')].map((c) => c.rowSpan)).toEqual([3, 2, 1, 1, 1, 1]);
  });

  it('分類と検索で絞り込み、当てはまらなければ案内する', () => {
    click('IPO 図・横向き');
    expect(titles()).toEqual(['IPO 図を作る', 'IPO 図を複数ページに分ける', '横向きのページにする']);
    search('結合');
    expect(titles()).toEqual(['同じ値のセルを縦にまとめる', '見出しを 2 段にする']);
    search('どこにも無い言葉');
    expect(container.textContent).toContain('当てはまる書き方がありません');
    click('すべて');
    expect(titles()).toHaveLength(SYNTAX_ITEMS.length);
  });

  it('挿入とコピーは項目の ID を送り、拡張からの返事を出す', () => {
    click('文字を太くする');
    click('原稿に挿入');
    click('コピー');
    expect(posted.slice(1)).toEqual([
      { type: 'insert', id: 'bold' },
      { type: 'copy', id: 'bold' }
    ]);
    act(() => {
      window.dispatchEvent(
        new MessageEvent('message', { data: { type: 'status', message: '開いてください', error: true } })
      );
    });
    expect(container.querySelector('[role=status]')!.textContent).toBe('開いてください');
    expect(container.querySelector('.status.error')).not.toBeNull();
  });

  it('隠して開き直しても、見ていたところに戻る', () => {
    click('図');
    click('画像を貼る');
    act(() => root.unmount());
    container.remove();
    mount();
    expect(titles()).toHaveLength(3);
    expect(container.querySelector('.source')!.textContent).toContain('![システム構成]');
  });
});
