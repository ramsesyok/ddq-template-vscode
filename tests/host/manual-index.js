/**
 * manual.mjs の中身。VSCode の中で執筆フォルダ MANUAL_FOLDER を、機構の更新 → PDF → HTML の順に発行し、
 * 結果を MANUAL_RESULT に書く。どれかが ok でなければ失敗させる（出力は拡張の「DDQ」出力チャネル。
 * 失敗したときの Quarto のメッセージは、起動した端末に出る拡張ホストのログで見る）。
 */
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const vscode = require('vscode');

async function run() {
    const folder = process.env.MANUAL_FOLDER;
    const extension = vscode.extensions.getExtension('ramsesyok.ddq-template-vscode');
    await extension.activate();
    const steps = [];
    for (const kind of ['update', 'pdf', 'html']) {
        const t0 = Date.now();
        const outcome = await vscode.commands.executeCommand('ddqTemplate.internal.build', kind, folder);
        steps.push({ kind, outcome, ms: Date.now() - t0 });
        fs.writeFileSync(process.env.MANUAL_RESULT, JSON.stringify({ vscode: vscode.version, steps }, null, 2), 'utf8');
        assert.strictEqual(outcome, 'ok', `${kind} が通らない（${outcome}）。拡張ホストのログと「DDQ」出力を見てください`);
    }
    const pdf = path.join(folder, 'design-doc.pdf');
    assert.strictEqual(fs.readFileSync(pdf).subarray(0, 5).toString(), '%PDF-', 'design-doc.pdf ができていない');
    assert.ok(fs.existsSync(path.join(folder, '_book', 'index.html')), '_book/index.html ができていない');
}

module.exports = { run };
