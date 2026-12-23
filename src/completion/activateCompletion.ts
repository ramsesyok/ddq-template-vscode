/**
 * 原稿で `:::` を打ったときに DDQ の独自記法を補完する（候補の中身は divSyntax.ts）。
 *
 * - .qmd の言語 ID は Quarto 拡張の有無で変わる（あれば quarto、無ければ plaintext）ので、拡張子で登録する。
 *   言語 ID での登録と優先順位は同じなので、Quarto 拡張の候補（callout など）は消えずに並ぶ
 * - Markdown の `:::` はほかの道具も使うので、執筆フォルダの中のファイルにだけ出す
 */

import * as path from 'node:path';
import * as vscode from 'vscode';

import { isWritingFolder, nearestWritingFolder } from '../folders';
import { splitLines } from '../tableEditor/markdown-document/splitLines';
import { completeDiv } from './divSyntax';

const SELECTOR: vscode.DocumentSelector = [
    { scheme: 'file', pattern: '**/*.qmd' },
    { scheme: 'file', pattern: '**/*.md' }
];

export function activateCompletion(context: vscode.ExtensionContext) {
    context.subscriptions.push(
        vscode.languages.registerCompletionItemProvider(SELECTOR, { provideCompletionItems }, ':', ' ', '{', '.')
    );
}

async function provideCompletionItems(
    document: vscode.TextDocument,
    position: vscode.Position,
    _token: vscode.CancellationToken,
    context: vscode.CompletionContext
): Promise<vscode.CompletionItem[] | undefined> {
    // 空白を打つたびに呼ばれるので、div の行でなければすぐ戻る
    if (!/^\s*:{3,}/.test(document.lineAt(position.line).text)) return undefined;
    const automatic = context.triggerKind === vscode.CompletionTriggerKind.TriggerCharacter;
    const found = completeDiv(splitLines(document.getText()), position.line, position.character, automatic);
    if (!found) return undefined;
    if (!(await nearestWritingFolder(path.dirname(document.uri.fsPath), isWritingFolder))) return undefined;

    const range = new vscode.Range(position.line, found.start, position.line, found.end);
    return found.items.map((c, i) => {
        const item = new vscode.CompletionItem(
            { label: c.label, description: c.detail },
            found.kind === 'block' ? vscode.CompletionItemKind.Snippet : vscode.CompletionItemKind.Property
        );
        item.detail = c.detail;
        item.documentation = new vscode.MarkdownString(c.documentation);
        item.insertText = new vscode.SnippetString(c.snippet);
        item.filterText = c.filterText;
        item.sortText = `0-ddq-${i}`;
        item.range = range;
        return item;
    });
}
