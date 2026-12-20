/**
 * ライセンス表示（THIRD-PARTY-NOTICES.md）が入力に対して古くないこと。
 *
 * tools/third_party.py は、作ったときの入力（同梱の mermaid.min.js・その束ね方の lock と bundled.json・
 * ルートの package-lock.json）のハッシュを先頭に書く。ここで同じ規則（改行を LF にそろえた SHA-1）で
 * 計算し直し、違えば落とす（mermaid や React の版を変えたのに表示を作り直していない）。
 */

import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

const root = join(__dirname, '..');

/** 先頭の `<!-- ddq-third-party inputs: パス=ハッシュ … -->` */
function recordedInputs(notices: string): Map<string, string> {
    const m = /<!-- ddq-third-party inputs: (.*?) -->/.exec(notices);
    if (!m) throw new Error('THIRD-PARTY-NOTICES.md に入力のハッシュがありません');
    return new Map(m[1].split(' ').map((pair) => pair.split('=') as [string, string]));
}

function inputHash(file: string): string {
    const lf = Buffer.from(readFileSync(file).toString('binary').replace(/\r\n/g, '\n'), 'binary');
    return createHash('sha1').update(lf).digest('hex');
}

describe('THIRD-PARTY-NOTICES.md', () => {
    const notices = readFileSync(join(root, 'THIRD-PARTY-NOTICES.md'), 'utf8');
    const recorded = recordedInputs(notices);

    it('Cytoscape の LICENSE を収録し、更新用スクリプトを除外する', () => {
        expect(notices).toMatch(/対象: cytoscape [\d.]+（LICENSE）/);
        expect(notices.includes('license-update.mjs')).toBe(false);
    });

    it('作ったときの入力は 4 つ（同梱の mermaid・その lock と bundled.json・ルートの lock）', () => {
        expect([...recorded.keys()].sort()).toEqual([
            'package-lock.json',
            'template/vendor/mermaid.min.js',
            'tools/mermaid-bundle/bundled.json',
            'tools/mermaid-bundle/package-lock.json'
        ]);
    });

    it.each([
        'package-lock.json',
        'template/vendor/mermaid.min.js',
        'tools/mermaid-bundle/bundled.json',
        'tools/mermaid-bundle/package-lock.json'
    ])('%s が変わっていない（変えたら python tools/third_party.py で作り直す）', (rel) => {
        expect(inputHash(join(root, rel)), rel).toBe(recorded.get(rel));
    });
});
