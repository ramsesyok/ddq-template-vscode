/**
 * mermaid の図のキャッシュ（`diagrams/mmd-<キー>.svg`）の名前と、描き直しの要否（VSCode に依存しない部分）。
 *
 * キーはフィルタ（design-doc.lua の `mermaid_target`）と同じ材料で作る:
 * `sha1(版 \n\0\n "mermaid" \n\0\n "auto" \n\0\n 設定（LF にそろえる） \n\0\n 図)` の先頭 16 桁。
 * 3 番目の "auto" は描画エンジン（旧 DDQ_MERMAID_ENGINE）の名残で、既存のキャッシュ名を変えないために残す。
 *
 * 描いた環境は SVG の先頭 1 行（`svgHeader`）に書き、次に描く前に照らす。違えば描き直す（docs/pure-extension-study.md §5.5）。
 * フィルタは照合しない（キャッシュがあれば使う）。
 */

import { createHash } from 'node:crypto';
import * as fs from 'node:fs';
import * as path from 'node:path';

import { mermaidBlocks } from './blocks';

/** 執筆フォルダの中で見ないフォルダ（生成物・依存・Git） */
const SKIP_DIRS = new Set(['_book', '.quarto', '_freeze', 'node_modules', '.git']);

/** 本文から生成した SVG の名前（旧 PlantUML のキャッシュも同じ形）。 */
export function isDiagramCache(name: string): boolean {
    return /^(?:mmd|puml)-[0-9a-f]{16}\.svg$/.test(name);
}

/** フィルタの `cache_key` と同じ（`\n\0\n` でつないだ SHA-1 の先頭 16 桁） */
export function cacheKey(parts: string[]): string {
    return createHash('sha1').update(parts.join('\n\0\n'), 'utf8').digest('hex').slice(0, 16);
}

/** 1 図のキー。`config` は mermaid-config.json の中身そのまま（無ければ空文字） */
export function mermaidKey(version: string, config: string, code: string): string {
    return cacheKey([version, 'mermaid', 'auto', config.replace(/\r\n/g, '\n'), code]);
}

/**
 * `_extensions/ddq/_extension.yml` の版。フィルタと同じ読み方（`\nversion: "…"`）で、読めなければ `?`
 * （フィルタも `?` をキーに混ぜるので、そろえておけば同じ名前になる）。
 */
export function manifestVersion(manifest: string): string {
    return /\nversion: "([^"]+)"/.exec(manifest)?.[1] ?? '?';
}

/** mermaid.min.js の版（先頭のコメント `/*! mermaid 11.16.1 …`）。読めなければ `?` */
export function mermaidJsVersion(head: string): string {
    return /mermaid (\d+\.\d+\.\d+)/.exec(head.slice(0, 300))?.[1] ?? '?';
}

/** SVG の先頭に書く 1 行。描いた環境（テンプレート・mermaid・VSCode の版）を記録する */
export function svgHeader(env: { template: string; mermaid: string; vscode: string }): string {
    return `<!-- ddq ${env.template} engine=webview mermaid=${env.mermaid} vscode=${env.vscode} -->`;
}

/**
 * キャッシュの中身が、いまの環境で描いた SVG か。SVG でない（書きかけ・空）ものと、先頭の 1 行が
 * `header` と違うもの（別の環境・旧 CLI で描いたもの）は描き直す。
 */
export function isFresh(text: string | undefined, header: string): boolean {
    if (text === undefined || !text.slice(0, 4096).includes('<svg')) return false;
    return text.split('\n', 1)[0].replace(/\r$/, '') === header;
}

/** 1 図分 */
export type MermaidJob = {
    /** フィルタが受け取るコード */
    code: string;
    key: string;
    /** キャッシュの SVG（絶対パス） */
    svg: string;
    /** 最初に現れた原稿（絶対パス。描けなかったときに場所を示す） */
    file: string;
};

export type MermaidPlan = {
    /** 文書の図（キーで重複を除いたもの） */
    jobs: MermaidJob[];
    /** そのうち描く必要のあるもの */
    stale: MermaidJob[];
};

/** 執筆フォルダの `.qmd` / `.md` を、生成物などを除いて集める（名前順） */
export function manuscripts(folder: string): string[] {
    const out: string[] = [];
    const walk = (dir: string) => {
        let entries: fs.Dirent[];
        try {
            entries = fs.readdirSync(dir, { withFileTypes: true });
        } catch {
            return;
        }
        for (const e of entries.sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0))) {
            const p = path.join(dir, e.name);
            if (e.isDirectory()) {
                if (!SKIP_DIRS.has(e.name)) walk(p);
            } else if (e.isFile() && /\.(qmd|md)$/i.test(e.name)) {
                out.push(p);
            }
        }
    };
    walk(folder);
    return out;
}

function readOr(file: string): string | undefined {
    try {
        return fs.readFileSync(file, 'utf8');
    } catch {
        return undefined;
    }
}

/**
 * 執筆フォルダの図を集め、描く必要のあるものを決める。
 * 集める範囲は「章の並びから include をたどった文書順」でなく、執筆フォルダ配下すべて
 * （使われない図を余分に描いても結果は変わらない。§5.2）。
 */
export function planMermaid(folder: string, header: string): MermaidPlan {
    const ext = path.join(folder, '_extensions', 'ddq');
    const version = manifestVersion(readOr(path.join(ext, '_extension.yml')) ?? '');
    const config = readOr(path.join(ext, 'mermaid-config.json')) ?? '';
    const diagrams = path.join(folder, 'diagrams');
    const seen = new Set<string>();
    const jobs: MermaidJob[] = [];
    for (const file of manuscripts(folder)) {
        for (const code of mermaidBlocks(readOr(file) ?? '')) {
            const key = mermaidKey(version, config, code);
            if (seen.has(key)) continue;
            seen.add(key);
            jobs.push({ code, key, svg: path.join(diagrams, `mmd-${key}.svg`), file });
        }
    }
    return { jobs, stale: jobs.filter((j) => !isFresh(readOr(j.svg), header)) };
}
