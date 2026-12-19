/**
 * 会社様式の見本（examples/company/）。
 *
 * - 見本の page_styles/page-style.typ は styles/company/page-style.typ の写しなので、片方だけ直すとずれる。
 *   同じ内容であることを見る（会社様式を直したら見本にも写す）
 * - 会社様式は Marketplace に載せない（AGENTS.md）。VSIX に入るファイルの一覧（vsce ls）に、
 *   styles/ と examples/company/ のファイルが無いことを見る
 */

import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

const root = join(__dirname, '..');
const text = (p: string) => readFileSync(join(root, p), 'utf8').replace(/\r\n/g, '\n');

describe('会社様式の見本', () => {
    it('見本の様式は styles/company/page-style.typ と同じ内容', () => {
        expect(text('examples/company/page_styles/page-style.typ')).toBe(text('styles/company/page-style.typ'));
    });

    it('見本の _quarto.yml は写した様式を選んでいる', () => {
        expect(text('examples/company/_quarto.yml')).toMatch(/^\s+page-style:\s*page_styles\/page-style\.typ\b/m);
    });

    it('会社様式と見本は VSIX に入らない', () => {
        const vsce = join(root, 'node_modules', '@vscode', 'vsce', 'vsce');
        const r = spawnSync(process.execPath, [vsce, 'ls'], { cwd: root, encoding: 'utf8' });
        expect(r.status, r.stderr).toBe(0);
        const files = r.stdout.split(/\r?\n/).filter(Boolean);
        expect(files).toContain('template/page-style-plain.typ'); // 一覧が取れていること
        expect(files.filter((f) => f.startsWith('styles/') || f.startsWith('examples/company/'))).toEqual([]);
    }, 60_000);
});
