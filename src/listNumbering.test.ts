import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';

/**
 * `ddq.list-numbering`（番号付きリストの記号）の検査。
 *
 * YAML と pandoc を通ったあとの値を確かめるので（引用符の無い `1.` は `1` になる、など）、
 * 本物の pandoc で `template/design-doc.lua` を動かす。pandoc が無ければ飛ばし、CI は REQUIRE_PANDOC=1 で禁じる。
 */
const candidates = process.env.PANDOC ? [process.env.PANDOC] : ['pandoc', 'C:/Program Files/Quarto/bin/tools/pandoc.exe'];
const pandoc = candidates.find((c) => spawnSync(c, ['--version']).status === 0);
if (!pandoc && process.env.REQUIRE_PANDOC) throw new Error('REQUIRE_PANDOC が指定されていますが pandoc が見つかりません。');

const dir = mkdtempSync(join(tmpdir(), 'ddq-list-'));
afterAll(() => rmSync(dir, { recursive: true, force: true }));
const template = join(dir, 'value.tpl');
writeFileSync(template, '$ddq-list-numbering$\n');

/** `ddq:` の下の 1 行を渡し、typst-show.typ に渡る値と終了コードを得る */
function run(line: string, to = 'typst') {
    const file = join(dir, 'doc.md');
    writeFileSync(file, `---\nddq:\n  doc-number: X\n  ${line}\n---\n\n1. 項目\n`);
    const filter = resolve(__dirname, '../template/design-doc.lua');
    const r = spawnSync(pandoc!, [file, '-t', to, '--template', template, '--lua-filter', filter], { encoding: 'utf8' });
    return { status: r.status, value: r.stdout.trim(), message: r.stderr };
}

describe.skipIf(!pandoc)('ddq.list-numbering', () => {
    it('省くと何も渡さない（lib.typ の既定になる）', () => {
        expect(run('cover: false')).toMatchObject({ status: 0, value: '' });
    });

    it.each([
        ['["(1)", "①", "(ア)", "a)", "(a)"]', '("(1)", "①", "(ア)", "a)", "(a)")'],
        ['["1.", "（イ）", "[い]", "一、", "(I)"]', '("1.", "（イ）", "[い]", "一、", "(I)")'],
        ['["1-", "あ:", "A.", "i)", "ア"]', '("1-", "あ:", "A.", "i)", "ア")']
    ])('%s を Typst の配列にする', (given, expected) => {
        expect(run(`list-numbering: ${given}`)).toMatchObject({ status: 0, value: expected });
    });

    it.each([
        ['3 つだけ', '["1.", "(1)", "(ア)"]', 'いまは 3 つです'],
        ['6 つ', '["1.", "(1)", "(ア)", "a)", "(a)", "i)"]', 'いまは 6 つです'],
        ['配列でない', '"(1)"', '[ ] の中に 5 つ'],
        ['引用符の無い 1.', '[1., (1), ア, a), (a)]', '1 段目「1」'],
        ['引用符の無い [1]', '["(1)", [1], ア, a), (a)]', '2 段目「」'],
        ['空', '["(1)", "", "(ア)", "a)", "(a)"]', '2 段目「」'],
        ['番号の記号が 2 つ', '["1.1", "①", "(ア)", "a)", "(a)"]', '1 段目「1.1」'],
        ['文字入り（Typst は I を番号とみなす）', '["(1)", "①", "Item 1", "a)", "(a)"]', '3 段目「Item 1」'],
        ['全角数字', '["(1)", "①", "(ア)", "a)", "(１)"]', '5 段目「(１)」'],
        ['Typst の文字列を閉じる', `['(1)", x: "', "①", "(ア)", "a)", "(a)"]`, '1 段目']
    ])('誤りは理由を示して止める: %s', (_name, given, message) => {
        const r = run(`list-numbering: ${given}`);
        expect(r.status).not.toBe(0);
        expect(r.message).toContain('[DDQ] ddq.list-numbering');
        expect(r.message).toContain(message);
    });

    it('HTML でも誤りを止める', () => {
        expect(run('list-numbering: ["(1)"]', 'html').status).not.toBe(0);
    });
});
