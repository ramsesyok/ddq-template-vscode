/**
 * 執筆フォルダの機構（`_extensions/ddq/`）と雛形（docs/pure-extension-study.md §4・§7）。旧 CLI の
 * `ddq init` / `ddq add` / `ddq update` と、発行前の照合（`setup.rs`）を拡張に移したもの。VSCode に依存しない。
 *
 * - 原本は拡張に同梱した `template/`（「拡張の版 ＝ テンプレートの版」。src/version.test.ts が照合する）
 * - 雛形は「無いものだけ置く」（何度実行しても原稿を消さない。同時に置こうとしても上書きしない新規作成）
 * - 機構ファイルは常に上書きし、版を持つ `_extension.yml` を最後に書く。版が変わったら図のキャッシュを捨てる
 *   （途中で失敗しても版は前のまま残り、もう一度実行すればキャッシュの削除からやり直せる）
 */

import * as fs from 'node:fs';
import * as path from 'node:path';

import { isDiagramCache } from './mermaid/plan';
import { compareVersions } from './runtime/version';

export const EXTENSION_DIR = path.join('_extensions', 'ddq');
export const MANIFEST = '_extension.yml';

/** 機構ファイル。doc リポジトリにコミットされる（執筆者のプレビューにも要る） */
export const MECHANISM_FILES = [
    'design-doc.lua',
    'design-doc.css',
    'postprocess-html.js',
    'mermaid-config.json',
    'lib.typ',
    'page-style-plain.typ',
    'typst-template.typ',
    'typst-show.typ',
    'html-crossref.lua',
    'typst-book.lua',
    'numbering.typ'
] as const;

/** 旧版の機構にあって、いまは使わないファイル（機構の更新で消す） */
const OBSOLETE_FILES = ['plantuml-config.puml'] as const;

/** 雛形 scaffold/repo の名前 → リポジトリ直下の名前（ドット始まりの名前は雛形に置けないので付け替える） */
const REPO_FILES: [string, string][] = [
    ['gitignore', '.gitignore'],
    ['gitattributes', '.gitattributes'],
    [path.join('vscode', 'settings.json'), path.join('.vscode', 'settings.json')],
    [path.join('vscode', 'extensions.json'), path.join('.vscode', 'extensions.json')]
];

/** 同梱のテンプレートの版（`template/VERSION`） */
export function bundledVersion(templateDir: string): string {
    return fs.readFileSync(path.join(templateDir, 'VERSION'), 'utf8').trim();
}

/** 執筆フォルダに置く `_extension.yml`（版を埋めたもの） */
export function bundledManifest(templateDir: string): string {
    return fs.readFileSync(path.join(templateDir, MANIFEST), 'utf8').replace('@DDQ_VERSION@', bundledVersion(templateDir));
}

/** `_extension.yml` の版（`version: "0.1.0"`・引用なし・単引用も読む）。無ければ undefined */
export function folderVersionOf(manifest: string): string | undefined {
    return /^version:\s*["']?([^"'\s#]+)/m.exec(manifest)?.[1];
}

function readOr(file: string): string | undefined {
    try {
        return fs.readFileSync(file, 'utf8');
    } catch (e) {
        if ((e as NodeJS.ErrnoException).code === 'ENOENT') return undefined;
        throw e;
    }
}

/** 改行をそろえて比べる（Git の改行の変換で CRLF になっていても、同じ中身なら同じとみなす） */
const sameText = (a: string, b: string) => a.replace(/\r\n/g, '\n') === b.replace(/\r\n/g, '\n');

/**
 * 執筆フォルダの機構の状態。
 * - `current` … 同梱と同じ版・同じ中身
 * - `missing` … 機構が無い（版ファイルか機構ファイルが無い）
 * - `legacy` … 旧 CLI 版の機構（フィルタが ddq を呼ぶ）。PDF・配布 HTML の図が描けないので更新が要る
 * - `older` / `newer` … 版が違う（newer のときは更新すると古い版に戻るので、拡張の更新を勧める）
 * - `modified` … 同じ版で中身が違う（手で直された）
 * - `unknown` … 版の形でなく比べられない
 */
export type MechanismState =
    | { kind: 'current' | 'missing'; folderVersion?: string; bundled: string }
    | { kind: 'legacy' | 'older' | 'newer' | 'modified' | 'unknown'; folderVersion?: string; bundled: string };

export function checkMechanism(folder: string, templateDir: string): MechanismState {
    const bundled = bundledVersion(templateDir);
    const ext = path.join(folder, EXTENSION_DIR);
    const manifest = readOr(path.join(ext, MANIFEST));
    if (manifest === undefined) return { kind: 'missing', bundled };
    const folderVersion = folderVersionOf(manifest);
    const lua = readOr(path.join(ext, 'design-doc.lua'));
    if (lua?.includes('DDQ_BIN')) return { kind: 'legacy', folderVersion, bundled };
    const comparison = folderVersion === undefined ? undefined : compareVersions(folderVersion, bundled);
    if (comparison === 1) return { kind: 'newer', folderVersion, bundled };
    if (lua === undefined) return { kind: 'missing', folderVersion, bundled };
    if (folderVersion === bundled) {
        const same =
            sameText(manifest, bundledManifest(templateDir)) &&
            MECHANISM_FILES.every((name) => {
                const actual = readOr(path.join(ext, name));
                return actual !== undefined && sameText(actual, fs.readFileSync(path.join(templateDir, name), 'utf8'));
            });
        return { kind: same ? 'current' : 'modified', folderVersion, bundled };
    }
    if (comparison === undefined) return { kind: 'unknown', folderVersion, bundled };
    return { kind: comparison < 0 ? 'older' : 'modified', folderVersion, bundled };
}

/** 一時ファイルから置き換える（途中で止まっても機構が書きかけのバイト列にならない） */
function replaceFile(dest: string, body: string): void {
    const tmp = `${dest}.${process.pid}.${Date.now()}.tmp`;
    fs.writeFileSync(tmp, body, 'utf8');
    try {
        fs.renameSync(tmp, dest);
    } catch (e) {
        fs.rmSync(tmp, { force: true });
        throw e;
    }
}

/**
 * `diagrams/` の図のキャッシュ（`mmd-*`。旧版の `puml-*` も）を消す。執筆者が置いた静的図には触らない。
 * 消した数を返す。`diagrams/` が無ければ 0
 */
export function pruneDiagramCache(folder: string): number {
    const diagrams = path.join(folder, 'diagrams');
    let entries: fs.Dirent[];
    try {
        entries = fs.readdirSync(diagrams, { withFileTypes: true });
    } catch (e) {
        if ((e as NodeJS.ErrnoException).code === 'ENOENT') return 0;
        throw e;
    }
    let n = 0;
    for (const e of entries) {
        if (e.isFile() && isDiagramCache(e.name)) {
            fs.rmSync(path.join(diagrams, e.name));
            n++;
        }
    }
    return n;
}

export type UpdateResult = { from?: string; to: string; pruned: number };

/** 機構ファイルを同梱の版に更新する（旧 `ddq update`） */
export function updateMechanism(folder: string, templateDir: string): UpdateResult {
    if (!['_quarto.yml', '_quarto.yaml'].some((n) => fs.existsSync(path.join(folder, n)))) {
        throw new Error(`${folder} に _quarto.yml がありません（執筆フォルダではありません）`);
    }
    const ext = path.join(folder, EXTENSION_DIR);
    const state = checkMechanism(folder, templateDir);
    const { folderVersion: from, bundled: to } = state;
    if (state.kind === 'newer') {
        throw new Error(`機構（${from}）は拡張（${to}）より新しいので、戻しません。`);
    }
    fs.mkdirSync(ext, { recursive: true });
    for (const name of MECHANISM_FILES) {
        replaceFile(path.join(ext, name), fs.readFileSync(path.join(templateDir, name), 'utf8'));
    }
    for (const name of OBSOLETE_FILES) fs.rmSync(path.join(ext, name), { force: true });
    // 版が変わったら図のキャッシュを捨てる（フィルタ・設定・mermaid が変わっている）。同じ版の修復では捨てない
    const pruned = from === to ? 0 : pruneDiagramCache(folder);
    replaceFile(path.join(ext, MANIFEST), bundledManifest(templateDir));
    return { from, to, pruned };
}

/** 置いたファイル（表示用の相対パス）と、既にあって置かなかったファイル */
export type Placed = { created: string[]; skipped: string[] };

/** 無いときだけ作る（確かめてから書くのではなく、上書きしない新規作成で置く） */
function createIfAbsent(target: string, body: Buffer | string, shown: string, placed: Placed): void {
    fs.mkdirSync(path.dirname(target), { recursive: true });
    try {
        fs.writeFileSync(target, body, { flag: 'wx' });
        placed.created.push(shown);
    } catch (e) {
        if ((e as NodeJS.ErrnoException).code !== 'EEXIST') throw e;
        placed.skipped.push(shown);
    }
}

function filesUnder(dir: string): string[] {
    const out: string[] = [];
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
        const p = path.join(dir, e.name);
        if (e.isDirectory()) out.push(...filesUnder(p).map((f) => path.join(e.name, f)));
        else if (e.isFile()) out.push(e.name);
    }
    return out.sort();
}

/** 執筆フォルダに雛形と機構ファイルを置く（init / add の共通部分。旧 `populate`） */
export function populate(folder: string, templateDir: string): Placed {
    fs.mkdirSync(folder, { recursive: true });
    const content = path.join(templateDir, 'scaffold', 'content');
    const placed: Placed = { created: [], skipped: [] };
    for (const rel of filesUnder(content)) {
        if (rel === '_quarto.yml' && fs.existsSync(path.join(folder, '_quarto.yaml'))) continue;
        createIfAbsent(path.join(folder, rel), fs.readFileSync(path.join(content, rel)), rel.replace(/\\/g, '/'), placed);
    }
    updateMechanism(folder, templateDir);
    return placed;
}

/** 執筆フォルダ名の検査（区切り文字・`.`・`..` を拒む）。null なら可 */
export function invalidWritingFolderName(name: string): string | null {
    if (name === '' || /[\\/]/.test(name) || ['.', '..'].includes(name.trim())) {
        return `執筆フォルダ名が不正です: ${name}（フォルダ名だけを指定してください）`;
    }
    return null;
}

/** 設計書リポジトリを作る（旧 `ddq init`）。リポジトリ直下のファイルと、執筆フォルダの雛形・機構 */
export function initRepository(repo: string, writingFolder: string, templateDir: string): Placed {
    const invalid = invalidWritingFolderName(writingFolder);
    if (invalid) throw new Error(invalid);
    fs.mkdirSync(repo, { recursive: true });
    const scaffold = path.join(templateDir, 'scaffold', 'repo');
    const placed: Placed = { created: [], skipped: [] };
    for (const [src, dest] of REPO_FILES) {
        createIfAbsent(path.join(repo, dest), fs.readFileSync(path.join(scaffold, src)), dest.replace(/\\/g, '/'), placed);
    }
    const readme = fs.readFileSync(path.join(scaffold, 'README.md'), 'utf8').replace(/\{\{CONTENT_DIR\}\}/g, writingFolder);
    createIfAbsent(path.join(repo, 'README.md'), readme, 'README.md', placed);
    const inner = populate(path.join(repo, writingFolder), templateDir);
    placed.created.push(...inner.created.map((p) => `${writingFolder}/${p}`));
    placed.skipped.push(...inner.skipped.map((p) => `${writingFolder}/${p}`));
    return placed;
}

/** Windows のパスの長さの上限（UTF-16 の文字数）。旧 CLI の実測（約 211 文字で HTML が失敗）から余裕を見た値 */
export const MAX_FOLDER_CHARS = 200;

/**
 * 執筆フォルダのパスを Quarto の前に検査する（U3）。問題があれば理由、無ければ null。
 *
 * Windows では Quarto → Pandoc の Lua へ渡るパスが ANSI コードページ（日本語なら CP932）に変換され、
 * そこに無い文字は `?` に潰れる。正確な判定は Windows API が要るので、どのコードページ（日本語の CP932、
 * 欧米の CP1252 など）にも無いよくある文字（BMP の外＝絵文字など、波ダッシュ U+301C など）だけを止め、
 * それ以外は Quarto のエラーに任せる（アクセント付き文字は CP1252 にはあるので止めない）。
 */
export function checkFolderPath(p: string, platform: NodeJS.Platform = process.platform): string | null {
    if (/\p{Cc}/u.test(p)) return `パスに制御文字が含まれています: ${JSON.stringify(p)}`;
    if (platform !== 'win32') return null;
    if (p.length > MAX_FOLDER_CHARS) {
        return (
            `執筆フォルダのパスが長すぎます（${p.length} 文字。上限 ${MAX_FOLDER_CHARS} 文字）: ${p}\n` +
            'Windows ではパスの長さに上限があり、Quarto が中に作るファイルのパスがそれを超えると失敗します。' +
            'リポジトリを短い場所（例: C:\\work\\<名前>）に置き直してください。'
        );
    }
    const bad = [...new Set([...p].filter(isLikelyUnencodable))];
    if (bad.length === 0) return null;
    const listed = bad.map((c) => `'${c}' (U+${c.codePointAt(0)!.toString(16).toUpperCase().padStart(4, '0')})`).join(', ');
    return (
        `パスに Windows 版 Quarto が扱えない文字が含まれています: ${listed}\n${p}\n` +
        '絵文字・波ダッシュ（〜 U+301C。全角チルダ ～ は可）などを外してください。'
    );
}

/** CP932 にも CP1252 にも無いことが分かっている、よくある文字（コードページによって結果が変わるものは止めない） */
function isLikelyUnencodable(c: string): boolean {
    const cp = c.codePointAt(0)!;
    if (cp > 0xffff) return true; // 絵文字など（BMP の外は ANSI コードページに無い）
    // 波ダッシュ・双柱・全角でない負号（CP932 の変換表では ～ ∥ － に当たる別の文字）
    return cp === 0x301c || cp === 0x2016 || cp === 0x2212;
}
