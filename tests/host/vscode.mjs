/**
 * 実拡張ホストで使う VSCode を決める（run.mjs・mermaid.mjs・manual.mjs が共有する）。
 *
 * この順に探す:
 *   1. 環境変数 `VSCODE_BIN`
 *   2. インストール済みの VSCode（手元の保守者はこれ。**通信しない**）
 *   3. `@vscode/test-electron` でダウンロード（CI 用。`.vscode-test/` に入る）
 */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

import { downloadAndUnzipVSCode } from '@vscode/test-electron';

export async function resolveVsCode() {
    const candidates = [
        process.env.VSCODE_BIN,
        process.platform === 'win32'
            ? path.join(process.env.LOCALAPPDATA ?? '', 'Programs', 'Microsoft VS Code', 'Code.exe')
            : undefined,
        process.platform === 'win32' ? 'C:\\Program Files\\Microsoft VS Code\\Code.exe' : undefined,
        process.platform === 'darwin'
            ? '/Applications/Visual Studio Code.app/Contents/MacOS/Electron'
            : undefined
    ].filter((p) => typeof p === 'string' && p !== '');
    for (const candidate of candidates) {
        if (fs.existsSync(candidate)) return candidate;
    }
    try {
        const which = process.platform === 'win32' ? 'where' : 'which';
        const found = execFileSync(which, ['code'], { encoding: 'utf8' }).split(/\r?\n/)[0];
        if (found && fs.existsSync(found)) return found;
    } catch {
        /* インストールされていないだけ */
    }
    console.log('インストール済みの VSCode が見つからないので、テスト用の VSCode を取得します…');
    return await downloadAndUnzipVSCode();
}
