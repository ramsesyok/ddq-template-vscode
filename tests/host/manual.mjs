#!/usr/bin/env node
/**
 * 利用マニュアル（docs/manual）を、拡張の発行と同じ経路で PDF / HTML にする。
 *
 *   npm run build && npm run manual            … docs/manual/design-doc.pdf と docs/manual/_book/
 *   npm run manual -- <執筆フォルダ>           … ほかの執筆フォルダ（examples/docs など）
 *
 * 本物の VSCode を拡張の開発モードで起動し（VSCode の決め方は vscode.mjs）、`ddqTemplate.internal.build` で
 * 機構の更新 → PDF → HTML の順に実行する（PDF → HTML の順でないと _book の HTML が消える）。mermaid の図は
 * 拡張の Webview が描くので、ddq も Edge も要らない（docs/pure-extension-study.md U1）。Quarto が要る
 * （PATH の quarto）。
 *
 * リリース CI（.github/workflows/release.yml）がこれでマニュアルを作る。機構（_extensions/ddq/）と
 * 図のキャッシュは発行のたびに置き直す写しで、コミットしない（ルートの .gitignore）。
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { runTests } from '@vscode/test-electron';

import { resolveVsCode } from './vscode.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const repo = path.resolve(here, '../..');
const folder = path.resolve(process.argv[2] ?? path.join(repo, 'docs', 'manual'));
if (!fs.existsSync(path.join(folder, '_quarto.yml'))) {
    console.error(`執筆フォルダではありません（_quarto.yml がありません）: ${folder}`);
    process.exit(1);
}
const work = fs.mkdtempSync(path.join(os.tmpdir(), 'ddq-manual-'));
const resultFile = path.join(work, 'result.json');

await runTests({
    vscodeExecutablePath: await resolveVsCode(),
    extensionDevelopmentPath: repo,
    extensionTestsPath: path.join(here, 'manual-index.js'),
    extensionTestsEnv: { MANUAL_FOLDER: folder, MANUAL_RESULT: resultFile },
    launchArgs: [
        '--disable-workspace-trust',
        '--user-data-dir', path.join(work, 'user-data'),
        '--extensions-dir', path.join(work, 'extensions')
    ]
});

const result = JSON.parse(fs.readFileSync(resultFile, 'utf8'));
console.log(`VSCode ${result.vscode}、${folder}`);
for (const step of result.steps) console.log(`  ${step.kind}: ${step.outcome}（${step.ms} ms）`);
const pdf = path.join(folder, 'design-doc.pdf');
const html = path.join(folder, '_book', 'index.html');
console.log(`\nPDF:  ${pdf}\nHTML: ${html}`);
