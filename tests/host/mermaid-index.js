/**
 * mermaid.mjs の中身。VSCode の中で執筆フォルダ MERMAID_FOLDER の図を描き、結果を MERMAID_RESULT に書く。
 */
const fs = require('node:fs');
const vscode = require('vscode');

async function run() {
    const extension = vscode.extensions.getExtension('ramsesyok.ddq-template-vscode');
    await extension.activate();
    const t0 = Date.now();
    const result = await vscode.commands.executeCommand('ddqTemplate.internal.renderMermaid', process.env.MERMAID_FOLDER);
    fs.writeFileSync(
        process.env.MERMAID_RESULT,
        JSON.stringify({ ...result, vscode: vscode.version, ms: Date.now() - t0 }, null, 2),
        'utf8'
    );
}

module.exports = { run };
