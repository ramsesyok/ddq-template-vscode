/**
 * 記法ヘルプ。原稿の横にパネルを開き、選んだ記入例を原稿のカーソルの位置へ入れる。
 *
 * パネルを触っているあいだは activeTextEditor が無くなるので、最後に開いていた原稿を覚えておく。
 * Webview からは項目の ID だけを受け取り、入れる本文は拡張側の一覧（items.ts）から取る。
 */

import * as path from 'node:path';
import { promises as fs } from 'node:fs';
import * as vscode from 'vscode';

import { isWritingFolder, nearestWritingFolder } from '../folders';
import { manuscripts } from '../mermaid/plan';
import { noteReady, webviewHtml, webviewOptions } from '../webviewHtml';
import { definedIds, planInsertion, withFreshIds } from './insert';
import { SYNTAX_ITEMS } from './items';
import type { FromSyntaxHelp, ToSyntaxHelp } from './messages';

const TITLE = 'DDQ 記法ヘルプ';

export function activateSyntaxHelp(context: vscode.ExtensionContext) {
  let panel: vscode.WebviewPanel | undefined;
  let manuscript: vscode.TextDocument | undefined;

  const remember = (editor: vscode.TextEditor | undefined) => {
    if (editor && isManuscript(editor.document)) manuscript = editor.document;
  };
  remember(vscode.window.activeTextEditor);

  const open = () => {
    remember(vscode.window.activeTextEditor);
    if (panel) {
      panel.reveal(undefined, true);
      return;
    }
    const opened = vscode.window.createWebviewPanel(
      'ddqTemplate.syntaxHelp',
      TITLE,
      { viewColumn: vscode.ViewColumn.Beside, preserveFocus: true },
      webviewOptions(context.extensionUri, 'syntaxHelp')
    );
    panel = opened;
    opened.webview.html = webviewHtml(opened.webview, context.extensionUri, 'syntaxHelp', { title: TITLE });
    opened.onDidDispose(() => {
      if (panel === opened) panel = undefined;
    });
    opened.webview.onDidReceiveMessage(async (message: FromSyntaxHelp) => {
      if (message.type === 'ready') {
        noteReady('syntaxHelp');
        return;
      }
      const item = SYNTAX_ITEMS.find((i) => i.id === message.id);
      if (!item) return;
      let status: ToSyntaxHelp;
      try {
        if (message.type === 'copy') {
          await vscode.env.clipboard.writeText(item.source);
          status = { type: 'status', message: 'コピーしました。' };
        } else {
          status = await insert(manuscript, item.source);
        }
      } catch (e) {
        status = { type: 'status', message: `できませんでした: ${e instanceof Error ? e.message : e}`, error: true };
      }
      // 待っているあいだに閉じたパネルへは送らない
      if (panel === opened) void opened.webview.postMessage(status);
    });
  };

  context.subscriptions.push(
    vscode.window.onDidChangeActiveTextEditor(remember),
    vscode.commands.registerCommand('ddqTemplate.openSyntaxHelp', open),
    { dispose: () => panel?.dispose() }
  );
}

function isManuscript(document: vscode.TextDocument): boolean {
  return /\.(qmd|md)$/i.test(document.uri.fsPath);
}

async function insert(document: vscode.TextDocument | undefined, source: string): Promise<ToSyntaxHelp> {
  if (!document || document.isClosed) {
    return { type: 'status', message: '挿入先の原稿（.qmd / .md）を開いて、入れたい場所にカーソルを置いてください。', error: true };
  }
  const used = await usedIds(document);
  const editor =
    vscode.window.visibleTextEditors.find((e) => e.document === document) ??
    (await vscode.window.showTextDocument(document, vscode.ViewColumn.One));

  // 行の計算から書き込みまでのあいだに待たない（原稿の行がずれないように）
  const lines = document.getText().split(/\r?\n/);
  const plan = planInsertion(lines, editor.selection.active.line, withFreshIds(source, used));
  const range = new vscode.Range(plan.line, plan.from, plan.line, plan.to);
  if (!(await editor.edit((edit) => edit.replace(range, plan.text)))) {
    return { type: 'status', message: '原稿に書き込めませんでした。', error: true };
  }

  // 続けて入れられるよう、入れたものの最後の行にカーソルを置く
  const inserted = plan.text.replace(/\n+$/, '').split('\n');
  const line = plan.line + inserted.length - 1;
  const end = new vscode.Position(line, document.lineAt(line).text.length);
  editor.selection = new vscode.Selection(end, end);
  editor.revealRange(new vscode.Range(plan.line, 0, line, 0));
  await vscode.window.showTextDocument(document, editor.viewColumn);
  return { type: 'status', message: `${path.basename(document.uri.fsPath)} に挿入しました。` };
}

/** 同じ文書（執筆フォルダ）の原稿で使っている参照 ID。章をまたいでも番号の参照先は 1 つなので、全部を見る */
async function usedIds(document: vscode.TextDocument): Promise<Set<string>> {
  const used = new Set(definedIds(document.getText()));
  if (document.uri.scheme !== 'file') return used;
  const folder = await nearestWritingFolder(path.dirname(document.uri.fsPath), isWritingFolder);
  if (!folder) return used;
  const opened = new Map(vscode.workspace.textDocuments.map((d) => [d.uri.fsPath, d]));
  for (const file of manuscripts(folder)) {
    // 保存していない編集も数える
    const text = opened.get(file)?.getText() ?? (await fs.readFile(file, 'utf8').catch(() => ''));
    for (const id of definedIds(text)) used.add(id);
  }
  return used;
}
