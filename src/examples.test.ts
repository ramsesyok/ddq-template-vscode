/**
 * 会社様式の見本（外枠様式 examples/company/・スペック様式 examples/company-spec/）。
 *
 * - 見本の page_styles/<様式>.typ は styles/<様式>/page-style.typ の写しなので、片方だけ直すとずれる。
 *   同じ内容であることを見る（会社様式を直したら見本にも写す）
 * - 会社様式と見本が VSIX に入らないことは src/vsixContents.test.ts が見る
 */

import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

const root = join(__dirname, '..');
const text = (p: string) => readFileSync(join(root, p), 'utf8').replace(/\r\n/g, '\n');
// [見本の執筆フォルダ, 様式]
const EXAMPLES = [
    ['examples/company', 'page_border'],
    ['examples/company-spec', 'spec_border'],
];

describe('会社様式の見本', () => {
    it.each(EXAMPLES)('%s の様式 %s は styles/ の page-style.typ と同じ内容', (dir, name) => {
        expect(text(`${dir}/page_styles/${name}.typ`)).toBe(text(`styles/${name}/page-style.typ`));
    });

    it.each(EXAMPLES)('%s の _quarto.yml は写した様式 %s を選んでいる', (dir, name) => {
        expect(text(`${dir}/_quarto.yml`)).toMatch(new RegExp(`^\\s+page-style:\\s*page_styles/${name}\\.typ\\b`, 'm'));
    });

});
