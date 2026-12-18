/**
 * 試作（PoC）の中身。poc-mermaid.mjs が VSCode を起動して走らせる。
 * golden の .mmd 全部を、Webview の見え方ごとに SVG にし、結果を POC_OUT/webview-result.json に書く。
 */
const fs = require('node:fs');
const path = require('node:path');
const vscode = require('vscode');

async function run() {
    const extension = vscode.extensions.getExtension('ramsesyok.ddq-template-vscode');
    await extension.activate();
    const inDir = process.env.POC_IN;
    const outDir = process.env.POC_OUT;
    const names = fs.readdirSync(inDir).filter((n) => n.endsWith('.mmd')).sort();
    const results = { vscode: vscode.version, runs: [] };
    for (const mode of ['beside', 'background']) {
        const r = await vscode.commands.executeCommand('ddqTemplate.internal.pocMermaid', {
            inputs: names.map((n) => path.join(inDir, n)),
            outputs: names.map((n) => path.join(outDir, `webview-${mode}`, n.replace(/\.mmd$/, '.svg'))),
            config: process.env.POC_CONFIG,
            mermaidJs: process.env.POC_MERMAID_JS,
            mode,
            timeoutMs: 20000
        });
        results.runs.push(r);
    }
    fs.writeFileSync(path.join(outDir, 'webview-result.json'), JSON.stringify(results, null, 2), 'utf8');
}

module.exports = { run };
