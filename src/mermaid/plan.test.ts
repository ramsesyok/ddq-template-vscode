import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { expandTabs, mermaidBlocks } from './blocks';
import { cacheKey, isFresh, manifestVersion, manuscripts, mermaidJsVersion, mermaidKey, planMermaid, svgHeader } from './plan';

/**
 * フィルタ（design-doc.lua）と共有する期待値（tests/fixtures/contract/diagrams.json）。
 * コードは Pandoc に原稿を読ませて採ったもの、キーは Python の hashlib で計算したもの。
 */
type Case = {
    name: string;
    engine: string | null;
    config: string | null;
    doc: string;
    codes: string[];
    keys: string[];
};
const contract = JSON.parse(
    fs.readFileSync(path.resolve(__dirname, '../../tests/fixtures/contract/diagrams.json'), 'utf8')
) as {
    version: string;
    mermaid: Case[];
    freshDoc: { doc: string; engine: string; key: string };
    fresh: { name: string; svg: string; keep: boolean; unknownEnv?: boolean; fresh: boolean }[];
};

describe('契約（diagrams.json）', () => {
    for (const c of contract.mermaid) {
        it(`コード: ${c.name}`, () => {
            expect(mermaidBlocks(c.doc)).toEqual(c.codes);
        });
        it(`キー: ${c.name}`, () => {
            const got = c.codes.map((code) =>
                c.engine === null
                    ? mermaidKey(contract.version, c.config ?? '', code)
                    : // エンジンを明示した旧 CLI のキー。拡張は常に auto だが、キーの組み立て方は同じ
                      cacheKey([contract.version, 'mermaid', c.engine, (c.config ?? '').replace(/\r\n/g, '\n'), code])
            );
            expect(got).toEqual(c.keys);
        });
    }

    it('freshDoc のキー', () => {
        const [code] = mermaidBlocks(contract.freshDoc.doc);
        expect(cacheKey([contract.version, 'mermaid', contract.freshDoc.engine, '', code])).toBe(contract.freshDoc.key);
    });

    // keep（DDQ_DIAGRAM_CACHE）といまの環境が分からない場合は、拡張には無い（いつも自分の環境が分かる）
    const here = '<!-- ddq 9.9.9 engine=webview mermaid=1 vscode=1 -->';
    for (const c of contract.fresh.filter((f) => !f.keep && !f.unknownEnv)) {
        it(`照合: ${c.name}`, () => {
            expect(isFresh(c.svg.replace('{{HEADER}}', here), here)).toBe(c.fresh);
        });
    }
});

describe('mermaidBlocks', () => {
    it('Pandoc と同じく取り出す（CRLF・記法説明の内側・{mermaid}・~~~・リストの字下げ・ほかの言語）', () => {
        const t =
            '\uFEFF本文\r\n\r\n```mermaid\r\nflowchart LR\r\n  A --> B\r\n```\r\n\r\n' +
            '````markdown\n```mermaid\nこれは記法の説明\n```\n````\n\n' +
            '```{mermaid}\nsequenceDiagram\n```\n\n~~~{.mermaid}\nstateDiagram-v2\n~~~\n\n' +
            '- 項目\n\n  ```mermaid\n  flowchart TB\n    X --> Y\n  ```\n\n```python\nprint(1)\n```\n';
        expect(mermaidBlocks(t)).toEqual([
            'flowchart LR\n  A --> B',
            'sequenceDiagram',
            'stateDiagram-v2',
            'flowchart TB\n  X --> Y'
        ]);
    });

    it('インラインコード（``` の後ろに ` が続く行）はフェンスにしない', () => {
        expect(mermaidBlocks('```mermaid` は記法\n\n```mermaid\nA\n```\n')).toEqual(['A']);
    });

    it('4 桁以上字下げした ``` はフェンスにしない（字下げのコードブロック）', () => {
        expect(mermaidBlocks('    ```mermaid\n    A\n    ```\n')).toEqual([]);
    });

    it('閉じていないフェンスは数えない', () => {
        expect(mermaidBlocks('```mermaid\nA\n')).toEqual([]);
    });

    it('タブは行頭からの桁で 4 桁目まで広げる（全角も 1 桁）', () => {
        expect(expandTabs('\tA')).toBe('    A');
        expect(expandTabs('ab\tc')).toBe('ab  c');
        expect(expandTabs('利用者\tX')).toBe('利用者 X');
    });
});

describe('キーと版', () => {
    it('cacheKey は旧 CLI と同じ（Python の hashlib で計算した値）', () => {
        expect(cacheKey(['2.4.3', 'mermaid', 'auto', '', 'graph LR'])).toBe('bd6545fcd3bc59e4');
    });

    it('_extension.yml の版はフィルタと同じ読み方（2 行目以降の version: "…"）', () => {
        expect(manifestVersion('title: x\nversion: "0.1.0"\n')).toBe('0.1.0');
        expect(manifestVersion('title: x\r\nversion: "0.1.0"\r\n')).toBe('0.1.0');
        expect(manifestVersion('version: "0.1.0"\n')).toBe('?');
        expect(manifestVersion("title: x\nversion: '0.1.0'\n")).toBe('?');
        expect(manifestVersion('')).toBe('?');
    });

    it('mermaid.min.js の版を先頭のコメントから読む', () => {
        expect(mermaidJsVersion('/*! mermaid 11.16.1 (DOMPurify 3.5.1) */\nvar x')).toBe('11.16.1');
        expect(mermaidJsVersion('var x')).toBe('?');
    });

    it('先頭の 1 行', () => {
        expect(svgHeader({ template: '0.1.0', mermaid: '11.16.1', vscode: '1.150.0' })).toBe(
            '<!-- ddq 0.1.0 engine=webview mermaid=11.16.1 vscode=1.150.0 -->'
        );
    });

    it('照合: 無い・SVG でない・先頭の 1 行が違うものは描き直す', () => {
        const h = '<!-- ddq 0.1.0 engine=webview mermaid=1 vscode=1 -->';
        expect(isFresh(undefined, h)).toBe(false);
        expect(isFresh(`${h}\n`, h)).toBe(false);
        expect(isFresh(`${h}\n<svg/>`, h)).toBe(true);
        expect(isFresh(`${h}\r\n<svg/>`, h)).toBe(true);
        expect(isFresh('<!-- ddq 0.1.0 engine=webview mermaid=1 vscode=2 -->\n<svg/>', h)).toBe(false);
        // 旧 CLI（Edge）で描いたもの
        expect(isFresh('<!-- ddq 4.0.0-beta3 engine=browser mermaid=11.16.1 browser=x fonts=y -->\n<svg/>', h)).toBe(false);
    });
});

describe('planMermaid', () => {
    let dir: string;
    const header = '<!-- ddq 0.1.0 engine=webview mermaid=1 vscode=1 -->';
    const write = (rel: string, text: string) => {
        const p = path.join(dir, rel);
        fs.mkdirSync(path.dirname(p), { recursive: true });
        fs.writeFileSync(p, text);
    };

    beforeEach(() => {
        dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ddq-mermaid-plan-'));
        write('_extensions/ddq/_extension.yml', 'title: DDQ\nversion: "0.1.0"\n');
        write('_extensions/ddq/mermaid-config.json', '{\r\n  "theme": "neutral"\r\n}\r\n');
    });
    afterEach(() => fs.rmSync(dir, { recursive: true, force: true }));

    it('執筆フォルダ配下の .qmd / .md を集め、生成物・依存・Git は見ない', () => {
        for (const rel of ['index.qmd', 'chapters/01/a.QMD', 'notes.md', 'x.txt', '_book/b.qmd', '.quarto/c.qmd', '_freeze/d.qmd', 'node_modules/e.md', '.git/f.md']) {
            write(rel, '');
        }
        expect(manuscripts(dir).map((p) => path.relative(dir, p).replace(/\\/g, '/'))).toEqual([
            'chapters/01/a.QMD',
            'index.qmd',
            'notes.md'
        ]);
    });

    it('同じ図は 1 つにまとめ、キーはフィルタと同じ材料（版・設定の LF・図）で作る', () => {
        write('index.qmd', '```mermaid\nflowchart LR\n  A --> B\n```\n');
        write('chapters/a.qmd', '```mermaid\nflowchart LR\n  A --> B\n```\n\n```mermaid\nsequenceDiagram\n```\n');
        const plan = planMermaid(dir, header);
        expect(plan.jobs.map((j) => j.code)).toEqual(['flowchart LR\n  A --> B', 'sequenceDiagram']);
        const key = mermaidKey('0.1.0', '{\n  "theme": "neutral"\n}\n', 'flowchart LR\n  A --> B');
        expect(plan.jobs[0].key).toBe(key);
        expect(plan.jobs[0].svg).toBe(path.join(dir, 'diagrams', `mmd-${key}.svg`));
        expect(plan.stale).toHaveLength(2);
    });

    it('いまの環境で描いたキャッシュは描き直さない', () => {
        write('index.qmd', '```mermaid\nA\n```\n\n```mermaid\nB\n```\n\n```mermaid\nC\n```\n');
        const [a, b] = planMermaid(dir, header).jobs;
        write(path.relative(dir, a.svg), `${header}\n<svg/>`);
        write(path.relative(dir, b.svg), '<!-- ddq 0.1.0 engine=webview mermaid=0 vscode=1 -->\n<svg/>');
        expect(planMermaid(dir, header).stale.map((j) => j.code)).toEqual(['B', 'C']);
    });

    it('機構ファイルが無ければ、版は ? ・設定は空でキーを作る（フィルタと同じ）', () => {
        fs.rmSync(path.join(dir, '_extensions'), { recursive: true });
        write('index.qmd', '```mermaid\nA\n```\n');
        expect(planMermaid(dir, header).jobs[0].key).toBe(mermaidKey('?', '', 'A'));
    });
});
