/**
 * VSIX に入るファイル（vsce ls）。
 *
 * - 入れるもの: 拡張本体と Webview のバンドル、同梱のテンプレート（機構・雛形・mermaid.min.js）、
 *   README・CHANGELOG・LICENSE・THIRD-PARTY-NOTICES.md
 * - 入れないもの: 会社様式（styles/。Marketplace に載せない。AGENTS.md）、見本の執筆フォルダ（examples/）、
 *   開発用の道具（tools/・scripts/・tests/）、ソース（src/）、利用マニュアル（docs/）、ソースマップ
 */

import { spawnSync } from 'node:child_process';
import { join } from 'node:path';

import { beforeAll, describe, expect, it } from 'vitest';
import manifest from '../package.json';

const root = join(__dirname, '..');
let files: string[] = [];

beforeAll(() => {
    const vsce = join(root, 'node_modules', '@vscode', 'vsce', 'vsce');
    const r = spawnSync(process.execPath, [vsce, 'ls'], { cwd: root, encoding: 'utf8' });
    expect(r.status, r.stderr).toBe(0);
    files = r.stdout.split(/\r?\n/).filter(Boolean);
}, 60_000);

describe('VSIX に入るファイル', () => {
    it('仮想ワークスペースでの実行を配布マニフェストで無効にする', () => {
        expect(manifest.capabilities).toMatchObject({ virtualWorkspaces: { supported: false } });
    });

    it.each([
        'package.json',
        'README.md',
        'CHANGELOG.md',
        'LICENSE',
        'THIRD-PARTY-NOTICES.md',
        'template/VERSION',
        'template/LICENSE.txt',
        'template/page-style-plain.typ',
        'template/vendor/mermaid.min.js'
    ])('%s が入る', (file) => {
        expect(files).toContain(file);
    });

    it.each(['styles/', 'examples/', 'tools/', 'scripts/', 'tests/', 'src/', 'docs/', 'sample/', 'node_modules/'])(
        '%s は入らない',
        (dir) => {
            expect(files.filter((f) => f.startsWith(dir))).toEqual([]);
        }
    );

    it('ソースマップは入らない', () => {
        expect(files.filter((f) => f.endsWith('.map'))).toEqual([]);
    });
});
