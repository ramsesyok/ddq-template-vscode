/**
 * 起動口（発行・作成・追加が共有する）。
 *
 * 設定の読み取り、同梱のテンプレートの場所、「DDQ」出力チャネル、拡張の終了時の後始末をここに集める。
 * 機能モジュール（build / init / add）は互いの画面を import せず、ここを使う。子プロセスの起動は run.ts。
 */

import * as path from 'node:path';
import * as vscode from 'vscode';

import type { Placed } from '../mechanism';
import { stopAll } from './run';

export type Settings = {
    /** `ddqTemplate.quartoPath`（空なら PATH の quarto） */
    quartoPath: string | undefined;
};

/** 設定 `ddqTemplate.*`。呼ぶたびに読む（変更をすぐ反映するため）。 */
export function settings(): Settings {
    const config = vscode.workspace.getConfiguration('ddqTemplate');
    return { quartoPath: config.get<string>('quartoPath') };
}

let extensionRoot: string | undefined;

/** 同梱のテンプレート（機構ファイルと雛形の原本。`template/`） */
export function templateDir(): string {
    if (!extensionRoot) throw new Error('拡張が起動していません');
    return path.join(extensionRoot, 'template');
}

let output: vscode.OutputChannel | undefined;
/** 拡張の終了処理に入ったか。入った後は出力チャネルにも通知にも触れない */
let closing = false;

/** 拡張の終了処理に入ったか（止めた子プロセスの出力を、捨てたチャネルに書かないため）。 */
export function isClosing(): boolean {
    return closing;
}

export function channel(): vscode.OutputChannel {
    output ??= vscode.window.createOutputChannel('DDQ');
    return output;
}

export async function showError(reason: string) {
    if (closing) return;
    const show = '出力を表示';
    if ((await vscode.window.showErrorMessage(reason, show)) === show) channel().show(true);
}

/** 拡張の起動時に呼ぶ（終了処理の印を戻す）。出力チャネルはこの起動が持ち、終了で捨てる。 */
export function activateLaunch(context: vscode.ExtensionContext): void {
    closing = false;
    extensionRoot = context.extensionUri.fsPath;
    context.subscriptions.push({
        dispose: () => {
            output?.dispose();
            output = undefined;
        }
    });
}

/** 拡張の終了時に呼ぶ。起動中の子プロセス（quarto）を孫ごと止め、以後は出力・通知を出さない。 */
export function deactivateLaunch(): void {
    closing = true;
    stopAll();
}

/** 執筆フォルダ名・リポジトリ名の検査（区切り文字など + Windows で作れない名前）。null なら可。 */
export function validateFolderName(name: string): string | null {
    const trimmed = name.trim();
    if (trimmed === '') return '名前を入れてください。';
    if (trimmed === '.' || trimmed === '..') return '. や .. は使えません。';
    if (/[\\/]/.test(trimmed)) return 'フォルダ名だけを入れてください（区切り文字は使えません）。';
    if (/[<>:"|?*]/.test(trimmed)) return '< > : " | ? * は使えません。';
    if (/[. ]$/.test(trimmed)) return '末尾に . や空白は置けません。';
    return null;
}

/** `root` の中（`root` 自身を含む）にある執筆フォルダ。 */
export function writingFoldersIn(root: string, writingFolders: string[]): string[] {
    const prefix = root.endsWith(path.sep) ? root : root + path.sep;
    return writingFolders.filter((dir) => dir === root || dir.startsWith(prefix));
}

/** 置いたファイルを出力チャネルに書く（init / add） */
export function reportPlacement(title: string, placed: Placed) {
    const out = channel();
    out.appendLine(`\n> ${title}`);
    for (const p of placed.created) out.appendLine(`  作成: ${p}`);
    for (const p of placed.skipped) out.appendLine(`  既にあるので残しました: ${p}`);
}
