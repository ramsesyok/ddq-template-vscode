#!/usr/bin/env node
/**
 * 試作（PoC）: Webview で描いた mermaid の SVG を、Edge を CDP で起動する経路（ddq mermaid）と比べる。
 *
 *   npm run build:ext && node tests/host/poc-mermaid.mjs
 *
 * 1. ddq mermaid（browser エンジン）で tests/fixtures/mermaid-golden/*.mmd を描く（ddq は旧リポジトリ ddq-template でビルドしたものを DDQ_BIN で渡す）（いまの基準。同じ端末・同じ mermaid.min.js）
 * 2. VSCode を起動し、Webview で同じ図を描く（見え方: beside / background）
 * 3. 幾何（d 属性を除いた数値列。cli/tests/golden.rs の geometry と同じ）を比べる
 *
 * インストール済みの VSCode を使う（run.mjs と同じ探し方）。通信しない。
 */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { runTests } from '@vscode/test-electron';

const here = path.dirname(fileURLToPath(import.meta.url));
const extensionDevelopmentPath = path.resolve(here, '../..');
const repo = extensionDevelopmentPath;
const golden = path.join(repo, 'tests', 'fixtures', 'mermaid-golden');
const config = process.env.POC_CONFIG || path.join(repo, 'template', 'mermaid-config.json');
const mermaidJs = path.join(repo, 'template', 'vendor', 'mermaid.min.js');
const ddq = process.env.DDQ_BIN || path.join(repo, 'cli', 'target', 'release', process.platform === 'win32' ? 'ddq.exe' : 'ddq');

const work = process.env.POC_OUT || fs.mkdtempSync(path.join(os.tmpdir(), 'ddq-poc-mermaid-'));
fs.mkdirSync(work, { recursive: true });
console.log(`出力: ${work}`);

const names = fs.readdirSync(golden).filter((n) => n.endsWith('.mmd')).sort();

// 1. Edge 経路（ddq mermaid）
const edgeDir = path.join(work, 'edge');
fs.mkdirSync(edgeDir, { recursive: true });
const t0 = Date.now();
execFileSync(
    ddq,
    [
        'mermaid',
        '-c', config,
        '-i', ...names.map((n) => path.join(golden, n)),
        '-o', ...names.map((n) => path.join(edgeDir, n.replace(/\.mmd$/, '.svg')))
    ],
    { stdio: 'inherit', env: { ...process.env, DDQ_MERMAID_ENGINE: 'browser' } }
);
const edgeMs = Date.now() - t0;

// 2. Webview 経路
await runTests({
    vscodeExecutablePath: resolveVsCode(),
    extensionDevelopmentPath,
    extensionTestsPath: path.join(here, 'poc-mermaid-index.js'),
    extensionTestsEnv: { POC_IN: golden, POC_OUT: work, POC_CONFIG: config, POC_MERMAID_JS: mermaidJs },
    launchArgs: [
        '--disable-workspace-trust',
        '--user-data-dir', path.join(work, 'user-data'),
        '--extensions-dir', path.join(work, 'extensions')
    ]
});

// 3. 比較
const result = JSON.parse(fs.readFileSync(path.join(work, 'webview-result.json'), 'utf8'));
const lines = [`VSCode ${result.vscode}`, `Edge 経路（ddq mermaid）: ${names.length} 図 ${edgeMs} ms`];
for (const run of result.runs) {
    const ok = run.figures.filter((f) => f.ok).length;
    lines.push('');
    lines.push(`== Webview ${run.mode}: 成功 ${ok}/${run.figures.length}、合計 ${run.totalMs} ms、最初の図まで ${run.firstMs} ms、描画後の visible=${run.visible}`);
    let same = 0;
    for (const n of names) {
        const svgName = n.replace(/\.mmd$/, '.svg');
        const fig = run.figures.find((f) => path.basename(f.input) === n);
        if (!fig?.ok) {
            lines.push(`  失敗 ${n}: ${fig?.error}`);
            continue;
        }
        const web = fs.readFileSync(path.join(work, `webview-${run.mode}`, svgName), 'utf8');
        const edge = stripHeader(fs.readFileSync(path.join(edgeDir, svgName), 'utf8'));
        const a = geometry(edge);
        const b = geometry(web);
        const firstDiff = a.findIndex((x, i) => x !== b[i]);
        if (a.length === b.length && firstDiff === -1) {
            same++;
            const exact = edge.trim() === web.trim() ? '（全文一致）' : '（幾何一致・文字列差あり）';
            lines.push(`  一致 ${n} ${exact}`);
        } else {
            lines.push(`  不一致 ${n}: 数値 ${a.length} vs ${b.length}、最初の差 #${firstDiff} ${a[firstDiff]} vs ${b[firstDiff]}、viewBox ${viewBox(edge)} vs ${viewBox(web)}`);
        }
    }
    lines.push(`  幾何一致 ${same}/${names.length}`);
}
const report = lines.join('\n');
fs.writeFileSync(path.join(work, 'report.txt'), report, 'utf8');
console.log(`\n${report}`);

function stripHeader(svg) {
    return svg.startsWith('<!-- ddq') ? svg.slice(svg.indexOf('-->') + 3).replace(/^\r?\n/, '') : svg;
}

/** cli/tests/golden.rs の geometry と同じ: d 属性を除いた数値列 */
function geometry(svg) {
    const body = stripHeader(svg).replace(/ d="[^"]*"/g, '');
    return body.match(/-?[\d.]*\d[\d.]*/g) ?? [];
}

function viewBox(svg) {
    return (svg.match(/viewBox="([^"]*)"/) ?? [])[1];
}

function resolveVsCode() {
    const candidates = [
        process.env.VSCODE_BIN,
        process.platform === 'win32' ? path.join(process.env.LOCALAPPDATA ?? '', 'Programs', 'Microsoft VS Code', 'Code.exe') : undefined,
        process.platform === 'win32' ? 'C:\\Program Files\\Microsoft VS Code\\Code.exe' : undefined
    ].filter(Boolean);
    const found = candidates.find((c) => fs.existsSync(c));
    if (!found) throw new Error('インストール済みの VSCode が見つかりません（VSCODE_BIN で指定）');
    return found;
}
