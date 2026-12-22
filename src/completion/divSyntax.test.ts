import * as fs from 'node:fs';
import * as path from 'node:path';

import { describe, expect, it } from 'vitest';

import { scanFences } from '../tableEditor/markdown-document/findTblBlock';
import { completeDiv } from './divSyntax';

/** `|` をカーソルとして補完を呼ぶ */
function complete(text: string, automatic = true) {
    const before = text.slice(0, text.indexOf('|')).split('\n');
    const lines = text.replace('|', '').split('\n');
    return completeDiv(lines, before.length - 1, before[before.length - 1].length, automatic);
}
const labels = (text: string, automatic = true) => complete(text, automatic)?.items.map((i) => i.label);

const ALL = ['.tbl', '.tbl .unnumbered', '.ipo', '.landscape'];

/** スニペットの差し込み位置を既定の文字にする */
const expand = (snippet: string) => snippet.replace(/\$\{\d+:([^}]*)\}/g, '$1').replace(/\$\d+/g, '');

describe('ひな形の補完', () => {
    it.each([':::|', '::: |', '::: {|}', '::: {.|}', ':::{.|', '  :::|'])('%s で独自記法をすべて出す', (text) => {
        expect(labels(text)).toEqual(ALL);
    });

    it('打った名前で始まる記法だけを出す（Quarto の callout を隠さない）', () => {
        expect(labels('::: t|')).toEqual(['.tbl', '.tbl .unnumbered']);
        expect(labels('::: {.la|}')).toEqual(['.landscape']);
        expect(labels('::: {.c|}')).toBeUndefined();
        // 名前が空の間の候補は、1 文字目より先（landscape の c）に一致しない
        expect(complete('::: {.|}')?.items.map((i) => i.filterText)).toEqual([
            '::: {.t',
            '::: {.t',
            '::: {.i',
            '::: {.l'
        ]);
    });

    it('`:::` から自動で閉じた括弧までを置き換え、コロンの数を保つ', () => {
        const found = complete('  :::: {.l|}');
        expect(found).toMatchObject({ kind: 'block', start: 2, end: 11 });
        expect(found?.items[0].snippet).toBe(':::: {.landscape}\n\n$1\n\n::::\n$0');
    });

    it.each(['::|', '本文 :::|', '::: {.t|bl caption="x"}', '```markdown\n:::|\n```'])('%s では出さない', (text) => {
        expect(complete(text)).toBeUndefined();
    });

    it('閉じていない div の下の `:::` は、閉じる行なので自動では出さない', () => {
        expect(complete('::: {.callout-note}\n本文\n:::|')).toBeUndefined();
        expect(complete('::: {.landscape}\n::: {.tbl}\n:::|\n:::')).toBeUndefined();
        expect(labels('::: {.landscape}\n:::|', false)).toEqual(ALL);
        expect(labels('::: {.landscape}\n::: {|}')).toEqual(ALL);
    });

    it('閉じてある div の中と下では出す', () => {
        expect(labels('::: {.landscape}\n:::|\n:::')).toEqual(ALL);
        expect(labels('::: {.landscape}\n:::\n\n:::|')).toEqual(ALL);
        expect(labels('```markdown\n::: {.tbl}\n```\n\n:::|')).toEqual(ALL);
    });

    it('入るひな形は fence が対応している', () => {
        for (const item of complete(':::|')?.items ?? []) {
            const scanned = scanFences(expand(item.snippet).split('\n'));
            expect(scanned.ok && scanned.blocks.length, item.label).toBe(1);
        }
    });
});

describe('属性の補完', () => {
    it('クラスに合う属性を出し、書いてあるものは除く', () => {
        expect(labels('::: {.tbl |}')).toEqual([
            'caption',
            'label',
            'tbl-colwidths',
            'merge-cols',
            'breakable-rows',
            '.unnumbered'
        ]);
        expect(labels('::: {.tbl caption="a b" | label="tbl-x"}')).toEqual([
            'tbl-colwidths',
            'merge-cols',
            'breakable-rows',
            '.unnumbered'
        ]);
        expect(labels('::: {.ipo |}')).toEqual(['module', 'caption', 'label']);
    });

    it('打ちかけの語だけを置き換える', () => {
        expect(complete('::: {.tbl mer|}')).toMatchObject({ kind: 'attribute', start: 10, end: 13 });
    });

    it.each(['::: {.tbl caption="受注 |"}', '::: {.landscape |}', '::: {.callout-note |}', '::: {.tbl} |'])(
        '%s では出さない',
        (text) => {
            expect(complete(text)).toBeUndefined();
        }
    );
});

it('補完する記法と属性は、フィルタ（design-doc.lua）が読むものだけ', () => {
    const lua = fs.readFileSync(path.resolve(__dirname, '../../template/design-doc.lua'), 'utf8');
    const names = ['::: {.tbl |}', '::: {.ipo |}', ':::|'].flatMap((t) => labels(t) ?? []);
    for (const name of names.flatMap((n) => n.split(' '))) {
        const known = name.startsWith('.')
            ? lua.includes(`el.classes:includes('${name.slice(1)}')`)
            : lua.includes(`el.attributes['${name}']`) || lua.includes(`el.attributes.${name}`);
        expect(known, name).toBe(true);
    }
});
