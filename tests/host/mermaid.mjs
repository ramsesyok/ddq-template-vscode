#!/usr/bin/env node
/**
 * mermaid の描画（src/mermaid/render.ts）を、本物の VSCode で走らせる手元用の道具。
 *
 *   npm run build:ext && node tests/host/mermaid.mjs                 … golden と比べる
 *   npm run build:ext && node tests/host/mermaid.mjs <執筆フォルダ>   … その執筆フォルダの図を描く
 *
 * golden と比べる: tests/fixtures/mermaid-golden/*.mmd を 1 図ずつ原稿に書いた執筆フォルダを作って描き、
 * 旧 CLI（Edge を CDP で起動する経路）で描いた *.svg と幾何（d 属性を除いた数値列。旧 cli/tests/golden.rs と
 * 同じ）を比べて報告する。2026-12-19 の試作では 22 図中 19 図が一致した（日本語を含む sequence 図 2 枚の行の
 * 高さと、flowchart 1 枚の丸め。docs/pure-extension-study.md §5.4）。描けない図があれば exit 1。
 * 一致の数は端末のフォントで変わるので、CI では回さない。
 *
 * 執筆フォルダを渡すと、拡張の発行と同じキャッシュ（diagrams/mmd-<キー>.svg）を書く。そのあと
 * `quarto render --to ddq-typst` で、フィルタがキャッシュを見つけて PDF にできることを確かめられる。
 *
 * VSCode は run.mjs と同じ探し方（環境変数 VSCODE_BIN → インストール済み → @vscode/test-electron で取得）。
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { downloadAndUnzipVSCode, runTests } from '@vscode/test-electron';

const here = path.dirname(fileURLToPath(import.meta.url));
const repo = path.resolve(here, '../..');
const golden = path.join(repo, 'tests', 'fixtures', 'mermaid-golden');
const work = fs.mkdtempSync(path.join(os.tmpdir(), 'ddq-mermaid-'));

const target = process.argv[2] ? path.resolve(process.argv[2]) : makeGoldenFolder();
const resultFile = path.join(work, 'result.json');

await runTests({
    vscodeExecutablePath: await resolveVsCode(),
    extensionDevelopmentPath: repo,
    extensionTestsPath: path.join(here, 'mermaid-index.js'),
    extensionTestsEnv: { MERMAID_FOLDER: target, MERMAID_RESULT: resultFile },
    launchArgs: [
        '--disable-workspace-trust',
        '--user-data-dir', path.join(work, 'user-data'),
        '--extensions-dir', path.join(work, 'extensions')
    ]
});

const result = JSON.parse(fs.readFileSync(resultFile, 'utf8'));
const lines = [
    `VSCode ${result.vscode}、執筆フォルダ ${target}`,
    `図 ${result.total}（描いた ${result.rendered.length}、描いてあった ${result.fresh}、失敗 ${result.failed.length}）、${result.ms} ms`
];
for (const f of result.failed) lines.push(`  失敗: ${f.job.code.split('\n', 1)[0]} … ${f.error}`);

if (!process.argv[2]) {
    let same = 0;
    const names = fs.readdirSync(golden).filter((n) => n.endsWith('.mmd')).sort();
    for (const n of names) {
        const code = fs.readFileSync(path.join(golden, n), 'utf8').replace(/\r\n/g, '\n').replace(/\n+$/, '');
        const job = result.rendered.find((j) => j.code === code);
        if (!job) {
            lines.push(`  描けていない ${n}`);
            continue;
        }
        const a = geometry(fs.readFileSync(path.join(golden, n.replace(/\.mmd$/, '.svg')), 'utf8'));
        const b = geometry(fs.readFileSync(job.svg, 'utf8'));
        const diff = a.findIndex((x, i) => x !== b[i]);
        if (a.length === b.length && diff === -1) {
            same++;
        } else {
            lines.push(`  幾何の差 ${n}: 数値 ${a.length} vs ${b.length}、最初の差 #${diff} ${a[diff]} vs ${b[diff]}`);
        }
    }
    lines.push(`golden と幾何一致 ${same}/${names.length}`);
}
console.log(`\n${lines.join('\n')}`);
if (result.failed.length > 0) process.exit(1);

/** golden の図を 1 図ずつ原稿に書いた執筆フォルダ */
function makeGoldenFolder() {
    const folder = path.join(work, 'golden');
    const ext = path.join(folder, '_extensions', 'ddq');
    fs.mkdirSync(ext, { recursive: true });
    fs.writeFileSync(path.join(ext, '_extension.yml'), 'title: DDQ\nversion: "golden"\n');
    fs.copyFileSync(path.join(repo, 'template', 'mermaid-config.json'), path.join(ext, 'mermaid-config.json'));
    for (const n of fs.readdirSync(golden).filter((n) => n.endsWith('.mmd'))) {
        const code = fs.readFileSync(path.join(golden, n), 'utf8').replace(/\r\n/g, '\n').replace(/\n+$/, '');
        fs.writeFileSync(path.join(folder, n.replace(/\.mmd$/, '.qmd')), `\`\`\`\`mermaid\n${code}\n\`\`\`\`\n`);
    }
    return folder;
}

function stripHeader(svg) {
    return svg.startsWith('<!-- ddq') ? svg.slice(svg.indexOf('-->') + 3).replace(/^\r?\n/, '') : svg;
}

/** 旧 cli/tests/golden.rs の geometry と同じ: d 属性を除いた数値列 */
function geometry(svg) {
    return stripHeader(svg).replace(/ d="[^"]*"/g, '').match(/-?[\d.]*\d[\d.]*/g) ?? [];
}

async function resolveVsCode() {
    const candidates = [
        process.env.VSCODE_BIN,
        process.platform === 'win32' ? path.join(process.env.LOCALAPPDATA ?? '', 'Programs', 'Microsoft VS Code', 'Code.exe') : undefined,
        process.platform === 'win32' ? 'C:\\Program Files\\Microsoft VS Code\\Code.exe' : undefined
    ].filter(Boolean);
    return candidates.find((c) => fs.existsSync(c)) ?? (await downloadAndUnzipVSCode());
}
