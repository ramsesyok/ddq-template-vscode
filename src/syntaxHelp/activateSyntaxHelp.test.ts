/** 記法ヘルプのパネルと原稿への挿入。VSCode は差し替え、執筆フォルダは本物のファイルで作る。 */

import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

type Message = { type: string; id?: string; message?: string; error?: boolean };

const state = {
  open: undefined as (() => void) | undefined,
  activeChanged: undefined as ((editor: unknown) => void) | undefined,
  panels: [] as ReturnType<typeof makePanel>[],
  active: undefined as unknown,
  visible: [] as unknown[],
  shown: [] as unknown[],
  documents: [] as unknown[],
  clipboard: ''
};

function makePanel() {
  const panel = {
    posted: [] as Message[],
    receive: undefined as ((m: Message) => Promise<void>) | undefined,
    closed: undefined as (() => void) | undefined,
    reveal: vi.fn(),
    dispose: () => panel.closed?.(),
    onDidDispose: (cb: () => void) => (panel.closed = cb),
    webview: {
      html: '',
      cspSource: 'csp',
      asWebviewUri: (u: unknown) => u,
      postMessage: async (m: Message) => panel.posted.push(m),
      onDidReceiveMessage: (cb: (m: Message) => Promise<void>) => (panel.receive = cb)
    }
  };
  return panel;
}

vi.mock('vscode', () => {
  class Position {
    constructor(
      public line: number,
      public character: number
    ) {}
  }
  class Range {
    constructor(
      public line: number,
      public from: number,
      public endLine: number,
      public to: number
    ) {}
  }
  class Selection {
    constructor(
      public anchor: Position,
      public active: Position
    ) {}
  }
  return {
    Position,
    Range,
    Selection,
    ViewColumn: { Beside: -2, One: 1 },
    Uri: { joinPath: (...parts: unknown[]) => parts.join('/'), file: (fsPath: string) => ({ fsPath }) },
    env: { clipboard: { writeText: async (text: string) => (state.clipboard = text) } },
    commands: {
      registerCommand: (_id: string, cb: () => void) => {
        state.open = cb;
        return { dispose() {} };
      }
    },
    workspace: {
      fs: { stat: async (uri: { fsPath: string }) => fs.statSync(uri.fsPath) },
      get textDocuments() {
        return state.documents;
      }
    },
    window: {
      get activeTextEditor() {
        return state.active;
      },
      get visibleTextEditors() {
        return state.visible;
      },
      onDidChangeActiveTextEditor: (cb: (editor: unknown) => void) => {
        state.activeChanged = cb;
        return { dispose() {} };
      },
      createWebviewPanel: () => {
        const panel = makePanel();
        state.panels.push(panel);
        return panel;
      },
      showTextDocument: async (document: { editor: unknown }) => {
        state.shown.push(document);
        return document.editor;
      }
    }
  };
});

import { activateSyntaxHelp } from './activateSyntaxHelp';
import { SYNTAX_ITEMS } from './items';

let folder: string;
let context: { subscriptions: { dispose(): void }[]; extensionUri: string };

function write(rel: string, text: string) {
  const file = path.join(folder, rel);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, text);
  return file;
}

/** 開いている原稿。edit で本当に書き換わる */
function makeEditor(file: string, text: string, line: number) {
  const document = {
    lines: text.split('\n'),
    uri: { fsPath: file, scheme: 'file' },
    isClosed: false,
    getText: () => document.lines.join('\n'),
    lineAt: (n: number) => ({ text: document.lines[n] }),
    editor: undefined as unknown
  };
  const editor = {
    document,
    viewColumn: 1,
    selection: { active: { line, character: 0 } },
    revealRange: vi.fn(),
    edit: async (
      change: (b: { replace(r: { line: number; from: number; to: number }, t: string): void }) => void
    ) => {
      change({
        replace: (r, t) => {
          const old = document.lines[r.line];
          document.lines.splice(r.line, 1, ...(old.slice(0, r.from) + t + old.slice(r.to)).split('\n'));
        }
      });
      return true;
    }
  };
  document.editor = editor;
  state.documents.push(document);
  state.visible.push(editor);
  return editor;
}

function openPanel() {
  state.open!();
  // パネルにフォーカスが移ると、開いているエディタは無しになる
  state.active = undefined;
  state.activeChanged!(undefined);
  return state.panels.at(-1)!;
}

const source = (id: string) => SYNTAX_ITEMS.find((i) => i.id === id)!.source;

beforeEach(() => {
  Object.assign(state, { panels: [], active: undefined, visible: [], shown: [], documents: [], clipboard: '' });
  folder = fs.mkdtempSync(path.join(os.tmpdir(), 'ddq-help-'));
  write('_quarto.yml', 'project:\n  type: ddq\n');
  write('_extensions/ddq/_extension.yml', 'version: 0.1.0\n');
  context = { subscriptions: [], extensionUri: 'ext' };
  activateSyntaxHelp(context as never);
});

afterEach(() => fs.rmSync(folder, { recursive: true, force: true }));

describe('記法ヘルプ', () => {
  it('パネルにフォーカスが移ったあとも、最後に開いていた原稿のカーソルの位置へ挿入する', async () => {
    const editor = makeEditor(path.join(folder, 'a.qmd'), '本文\n\n続き', 1);
    state.active = editor;
    const panel = openPanel();
    await panel.receive!({ type: 'insert', id: 'bold' });
    expect(editor.document.getText()).toBe(`本文\n\n${source('bold')}\n\n続き`);
    expect(editor.selection.active).toMatchObject({ line: 2, character: source('bold').length });
    expect(panel.posted).toEqual([{ type: 'status', message: 'a.qmd に挿入しました。' }]);
    expect(state.shown).toEqual([editor.document]);
  });

  it('別の章で使っている参照 ID とも、保存していない編集とも重ならない', async () => {
    write('chapters/01/index.qmd', '::: {.tbl label="tbl-user"}');
    const other = write('chapters/02/index.qmd', '');
    makeEditor(other, '{#tbl-user-2}', 0);
    const editor = makeEditor(path.join(folder, 'a.qmd'), '', 0);
    state.active = editor;
    await openPanel().receive!({ type: 'insert', id: 'tbl' });
    expect(editor.document.getText()).toContain('label="tbl-user-3"');
  });

  it('原稿以外を最後に触っていても、その前の原稿へ入れる', async () => {
    const editor = makeEditor(path.join(folder, 'a.qmd'), '', 0);
    state.activeChanged!(editor);
    state.activeChanged!(makeEditor(path.join(folder, '_quarto.yml'), '', 0));
    await openPanel().receive!({ type: 'insert', id: 'bold' });
    expect(editor.document.getText()).toBe(source('bold'));
  });

  it('原稿を開いていない・閉じたときは、何もせず案内する', async () => {
    const panel = openPanel();
    await panel.receive!({ type: 'insert', id: 'bold' });
    expect(panel.posted.at(-1)).toMatchObject({ error: true, message: expect.stringContaining('原稿') });

    const editor = makeEditor(path.join(folder, 'a.qmd'), '', 0);
    state.activeChanged!(editor);
    editor.document.isClosed = true;
    await panel.receive!({ type: 'insert', id: 'bold' });
    expect(panel.posted.at(-1)).toMatchObject({ error: true });
    expect(editor.document.getText()).toBe('');
  });

  it('コピーは記入例をクリップボードへ入れる。知らない項目は無視する', async () => {
    const panel = openPanel();
    await panel.receive!({ type: 'copy', id: 'tbl' });
    expect(state.clipboard).toBe(source('tbl'));
    await panel.receive!({ type: 'insert', id: 'unknown' });
    expect(panel.posted).toHaveLength(1);
  });

  it('パネルは 1 枚を使い回し、閉じたら開き直せる', () => {
    const panel = openPanel();
    openPanel();
    expect(state.panels).toHaveLength(1);
    expect(panel.reveal).toHaveBeenCalledOnce();
    panel.dispose();
    openPanel();
    expect(state.panels).toHaveLength(2);
  });
});
