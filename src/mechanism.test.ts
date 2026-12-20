import { execFileSync } from 'node:child_process';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import {
    EXTENSION_DIR,
    MECHANISM_FILES,
    bundledManifest,
    bundledVersion,
    checkFolderPath,
    checkMechanism,
    folderVersionOf,
    initRepository,
    invalidWritingFolderName,
    populate,
    pruneDiagramCache,
    updateMechanism
} from './mechanism';

/** 同梱のテンプレート（リポジトリの template/ をそのまま使う） */
const templateDir = path.resolve(__dirname, '..', 'template');
const version = bundledVersion(templateDir);

let dir: string;
const write = (rel: string, text = '') => {
    const p = path.join(dir, rel);
    fs.mkdirSync(path.dirname(p), { recursive: true });
    fs.writeFileSync(p, text);
};
const read = (rel: string) => fs.readFileSync(path.join(dir, rel), 'utf8');

beforeEach(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ddq-mechanism-'));
});
afterEach(() => fs.rmSync(dir, { recursive: true, force: true }));

describe('同梱のテンプレート', () => {
    it('_extension.yml に版を埋める（フィルタが読む形 \\nversion: "…"）', () => {
        const manifest = bundledManifest(templateDir);
        expect(manifest).not.toContain('@DDQ_VERSION@');
        expect(manifest).toContain(`\nversion: "${version}"`);
    });

    it('機構ファイルはすべて同梱されている', () => {
        for (const name of MECHANISM_FILES) expect(fs.existsSync(path.join(templateDir, name)), name).toBe(true);
    });

    it('版の読み方（引用あり・なし・単引用）', () => {
        expect(folderVersionOf('title: x\nversion: "0.1.0"\n')).toBe('0.1.0');
        expect(folderVersionOf("version: '4.0.0-beta3'")).toBe('4.0.0-beta3');
        expect(folderVersionOf('version: 2.4.6 # 版\n')).toBe('2.4.6');
        expect(folderVersionOf('title: x\n')).toBeUndefined();
    });
});

describe('updateMechanism', () => {
    beforeEach(() => write('_quarto.yml', 'project:\n  type: ddq\n'));

    it('機構にリポジトリの MIT ライセンス全文を配置する', () => {
        updateMechanism(dir, templateDir);
        const license = fs.readFileSync(path.resolve(templateDir, '..', 'LICENSE'), 'utf8');
        expect(read(path.join(EXTENSION_DIR, 'LICENSE.txt')).replace(/\r\n/g, '\n')).toBe(license.replace(/\r\n/g, '\n'));
    });

    it('機構ファイルと版を置く。旧版の plantuml-config.puml は消す', () => {
        write(path.join(EXTENSION_DIR, 'plantuml-config.puml'), '@startuml');
        const r = updateMechanism(dir, templateDir);
        expect(r).toEqual({ from: undefined, to: version, pruned: 0 });
        for (const name of MECHANISM_FILES) {
            expect(read(path.join(EXTENSION_DIR, name))).toBe(fs.readFileSync(path.join(templateDir, name), 'utf8'));
        }
        expect(read(path.join(EXTENSION_DIR, '_extension.yml'))).toBe(bundledManifest(templateDir));
        expect(fs.existsSync(path.join(dir, EXTENSION_DIR, 'plantuml-config.puml'))).toBe(false);
        expect(checkMechanism(dir, templateDir).kind).toBe('current');
    });

    it('版が変わったら図のキャッシュ（mmd-* / puml-*）だけを捨てる。同じ版の修復では捨てない', () => {
        write(path.join(EXTENSION_DIR, '_extension.yml'), 'version: "0.0.1"\n');
        for (const f of ['mmd-0123456789abcdef.svg', 'puml-fedcba9876543210.svg', 'mmd-overview.mmd', 'mmd-overview.svg', 'puml-note.svg', 'order-flow.mmd', 'order-flow.svg']) write(path.join('diagrams', f), '<svg/>');
        expect(updateMechanism(dir, templateDir)).toEqual({ from: '0.0.1', to: version, pruned: 2 });
        expect(fs.readdirSync(path.join(dir, 'diagrams')).sort()).toEqual(['mmd-overview.mmd', 'mmd-overview.svg', 'order-flow.mmd', 'order-flow.svg', 'puml-note.svg']);

        write(path.join('diagrams', 'mmd-abcdef0123456789.svg'), '<svg/>');
        expect(updateMechanism(dir, templateDir).pruned).toBe(0);
        expect(fs.existsSync(path.join(dir, 'diagrams', 'mmd-abcdef0123456789.svg'))).toBe(true);
    });

    it('フィルタが欠けていても、新しい版の機構と残存ファイルを保つ', () => {
        write(path.join(EXTENSION_DIR, '_extension.yml'), 'version: "99.0.0"');
        write(path.join(EXTENSION_DIR, 'lib.typ'), '// 新しい版');
        expect(() => updateMechanism(dir, templateDir)).toThrow(/99\.0\.0/);
        expect(read(path.join(EXTENSION_DIR, '_extension.yml'))).toBe('version: "99.0.0"');
        expect(read(path.join(EXTENSION_DIR, 'lib.typ'))).toBe('// 新しい版');
        expect(fs.existsSync(path.join(dir, EXTENSION_DIR, 'design-doc.lua'))).toBe(false);
    });

    it('執筆フォルダでなければ書かない', () => {
        fs.rmSync(path.join(dir, '_quarto.yml'));
        expect(() => updateMechanism(dir, templateDir)).toThrow(/_quarto.yml がありません/);
        expect(fs.existsSync(path.join(dir, EXTENSION_DIR))).toBe(false);
    });

    it('diagrams/ が無ければキャッシュの削除は 0', () => {
        expect(pruneDiagramCache(dir)).toBe(0);
    });
});

describe('checkMechanism', () => {
    beforeEach(() => {
        write('_quarto.yml', 'project:\n  type: ddq\n');
        updateMechanism(dir, templateDir);
    });
    const setVersion = (v: string) => write(path.join(EXTENSION_DIR, '_extension.yml'), `title: DDQ\nversion: "${v}"\n`);

    it('同じ版・同じ中身は current（改行が CRLF になっていても同じとみなす）', () => {
        const lua = path.join(EXTENSION_DIR, 'design-doc.lua');
        write(lua, read(lua).replace(/\n/g, '\r\n'));
        expect(checkMechanism(dir, templateDir)).toEqual({ kind: 'current', folderVersion: version, bundled: version });
    });

    it('同じ版で中身が違えば modified', () => {
        write(path.join(EXTENSION_DIR, 'lib.typ'), '// 手で直した');
        expect(checkMechanism(dir, templateDir).kind).toBe('modified');
    });

    it('版の新旧（pre は正式版より前）と、比べられない版', () => {
        setVersion('0.0.1');
        expect(checkMechanism(dir, templateDir).kind).toBe('older');
        setVersion('99.0.0');
        expect(checkMechanism(dir, templateDir).kind).toBe('newer');
        setVersion('abc');
        expect(checkMechanism(dir, templateDir).kind).toBe('unknown');
    });

    it('旧 CLI 版の機構（フィルタが DDQ_BIN を読む）は版によらず legacy', () => {
        setVersion('4.0.0-beta3');
        write(path.join(EXTENSION_DIR, 'design-doc.lua'), "local DDQ = os.getenv('DDQ_BIN')\n");
        expect(checkMechanism(dir, templateDir)).toEqual({ kind: 'legacy', folderVersion: '4.0.0-beta3', bundled: version });
    });

    it('版ファイルかフィルタが無ければ missing', () => {
        fs.rmSync(path.join(dir, EXTENSION_DIR, 'design-doc.lua'));
        expect(checkMechanism(dir, templateDir).kind).toBe('missing');
        fs.rmSync(path.join(dir, EXTENSION_DIR, '_extension.yml'));
        expect(checkMechanism(dir, templateDir).kind).toBe('missing');
    });
});

describe('populate / initRepository', () => {
    it('雛形は無いものだけ置き、原稿を上書きしない。_quarto.yaml があれば _quarto.yml を置かない', () => {
        write('docs/_quarto.yaml', 'project:\n  type: ddq\n');
        write('docs/index.qmd', '# 書いた原稿');
        const placed = populate(path.join(dir, 'docs'), templateDir);
        expect(placed.skipped).toEqual(['index.qmd']);
        expect(placed.created).toContain('chapters/01/index.qmd');
        expect(read('docs/index.qmd')).toBe('# 書いた原稿');
        expect(fs.existsSync(path.join(dir, 'docs', '_quarto.yml'))).toBe(false);
        expect(checkMechanism(path.join(dir, 'docs'), templateDir).kind).toBe('current');
    });

    it('雛形の Git 除外規則は本文のキャッシュだけを除き、静的図を追跡できる', () => {
        initRepository(dir, 'order', templateDir);
        const git = (...args: string[]) => execFileSync('git', args, { cwd: dir, encoding: 'utf8' }).trim();
        git('init', '--quiet');
        const cache = 'order/diagrams/mmd-0123456789abcdef.svg';
        const ignored = git('check-ignore', '--', cache, 'order/diagrams/mmd-overview.svg',
            'order/diagrams/mmd-overview.mmd', 'order/diagrams/mmd-0123456789abcdef.mmd',
            'order/diagrams/mmd-0123456789abcdeg.svg', 'order/diagrams/mmd-0123456789abcde.svg',
            'order/diagrams/mmd-0123456789abcdef0.svg');
        expect(ignored).toBe(cache);
    });

    it('リポジトリ直下のファイル（ドット始まりに付け替え）と README の執筆フォルダ名', () => {
        const placed = initRepository(dir, 'order', templateDir);
        for (const f of ['.gitignore', '.gitattributes', '.vscode/settings.json', '.vscode/extensions.json', 'README.md']) {
            expect(placed.created, f).toContain(f);
        }
        expect(read('README.md')).toContain('order/_extensions/ddq/');
        expect(read('README.md')).not.toContain('{{CONTENT_DIR}}');
        expect(placed.created).toContain('order/_quarto.yml');
        expect(checkMechanism(path.join(dir, 'order'), templateDir).kind).toBe('current');

        // もう一度実行しても何も上書きしない
        write('README.md', '人が書いた');
        const again = initRepository(dir, 'order', templateDir);
        expect(again.created).toEqual([]);
        expect(read('README.md')).toBe('人が書いた');
    });

    it('執筆フォルダ名に区切り文字・. ・.. は使えない', () => {
        for (const bad of ['', 'a/b', 'a\\b', '.', '..']) expect(invalidWritingFolderName(bad), bad).not.toBeNull();
        expect(invalidWritingFolderName('docs')).toBeNull();
        expect(() => initRepository(dir, '..', templateDir)).toThrow(/不正/);
    });
});

describe('checkFolderPath', () => {
    it('制御文字はどの OS でも止める', () => {
        expect(checkFolderPath('/work/a\tb', 'linux')).toMatch(/制御文字/);
        expect(checkFolderPath('/work/設計書', 'linux')).toBeNull();
    });

    it('Windows では 200 文字を超えるパスを止める', () => {
        expect(checkFolderPath(`C:\\${'a'.repeat(197)}`, 'win32')).toBeNull();
        expect(checkFolderPath(`C:\\${'a'.repeat(198)}`, 'win32')).toMatch(/長すぎます（201 文字/);
    });

    it('Windows ではどのコードページにも無いよくある文字を止め、日本語・全角チルダ・アクセント付き文字は通す', () => {
        expect(checkFolderPath('C:\\work\\設計書～第1版×', 'win32')).toBeNull();
        // CP1252 の環境（CI）では Übung が使える。CP932 では Quarto のエラーに任せる
        expect(checkFolderPath('C:\\work\\Übung café', 'win32')).toBeNull();
        expect(checkFolderPath('C:\\work\\a〜b', 'win32')).toMatch(/'〜' \(U\+301C\)/);
        expect(checkFolderPath('C:\\work\\📄', 'win32')).toMatch(/U\+1F4C4/);
        // Windows 以外は UTF-8 のまま渡るので止めない
        expect(checkFolderPath('/work/a〜b', 'linux')).toBeNull();
    });
});
