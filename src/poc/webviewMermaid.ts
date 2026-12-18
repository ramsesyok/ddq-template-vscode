/**
 * 試作（PoC）: VSCode の Webview（Chromium）で mermaid を SVG にする。
 *
 * ddq CLI を外したときの mermaid の描き方の候補。cli/src/mermaid/browser.rs の
 * `window.__ddqRender` と同じ手順（文書に付いたコンテナに描かせてから XMLSerializer）で描き、
 * Edge を CDP で起動する経路と同じ SVG になるかを tests/host/poc-mermaid.mjs が比べる。
 *
 * - 1 図ごとに Webview の HTML を入れ直す（browser.rs が図ごとに新しいタブを開くのと同じ理由:
 *   mermaid が図をまたいで持つ連番が前の図に依存しないように）
 * - mermaid.min.js は `localResourceRoots` で読ませる（入れ直すたびに 2.7MB を HTML に埋めない）
 * - `mode` で Webview の見え方を変え、表示されていない Webview でも描けるかを確かめる
 *
 * 製品のコードではない。比較が済んだら消すか、正式な実装に置き換える。
 */

import { randomBytes } from 'node:crypto';
import * as fs from 'node:fs';
import * as path from 'node:path';
import * as vscode from 'vscode';

/** Webview の見え方 */
export type PocMode =
    /** 横に開いて見せる（フォーカスは移さない） */
    | 'beside'
    /** 開いたあと、同じ列にテキストを開いて Webview を裏に回す（retainContextWhenHidden） */
    | 'background';

export type PocRequest = {
    inputs: string[];
    outputs: string[];
    config: string;
    mermaidJs: string;
    mode: PocMode;
    background?: string;
    /** 1 図の上限（ミリ秒） */
    timeoutMs?: number;
};

export type PocResult = {
    mode: PocMode;
    /** Webview を作ってから最初の図ができるまで */
    firstMs: number | null;
    totalMs: number;
    /** 描いている間に Webview が見えていたか（最後に見た値） */
    visible: boolean;
    figures: { input: string; ok: boolean; ms: number; error?: string }[];
};

export function activatePocMermaid(context: vscode.ExtensionContext): void {
    context.subscriptions.push(
        vscode.commands.registerCommand('ddqTemplate.internal.pocMermaid', (req: PocRequest) =>
            renderAll(req)
        )
    );
}

async function renderAll(req: PocRequest): Promise<PocResult> {
    const config = JSON.parse(fs.readFileSync(req.config, 'utf8'));
    const jsDir = vscode.Uri.file(path.dirname(req.mermaidJs));
    const start = Date.now();
    const panel = vscode.window.createWebviewPanel(
        'ddqTemplate.pocMermaid',
        'mermaid PoC',
        { viewColumn: vscode.ViewColumn.Beside, preserveFocus: true },
        {
            enableScripts: true,
            retainContextWhenHidden: req.mode === 'background',
            localResourceRoots: [jsDir]
        }
    );
    try {
        if (req.mode === 'background') {
            // Webview と同じ列にテキストを開いて裏に回す
            const doc = await vscode.workspace.openTextDocument({ content: 'cover' });
            await vscode.window.showTextDocument(doc, { viewColumn: panel.viewColumn, preserveFocus: true });
        }
        const scriptUri = panel.webview.asWebviewUri(vscode.Uri.file(req.mermaidJs));
        const result: PocResult = { mode: req.mode, firstMs: null, totalMs: 0, visible: panel.visible, figures: [] };
        for (let i = 0; i < req.inputs.length; i++) {
            const t0 = Date.now();
            const source = fs.readFileSync(req.inputs[i], 'utf8');
            try {
                const svg = await renderOne(panel, scriptUri, config, req.background ?? 'transparent', source, req.timeoutMs ?? 20000);
                fs.mkdirSync(path.dirname(req.outputs[i]), { recursive: true });
                fs.writeFileSync(req.outputs[i], svg, 'utf8');
                result.figures.push({ input: req.inputs[i], ok: true, ms: Date.now() - t0 });
                if (result.firstMs === null) result.firstMs = Date.now() - start;
            } catch (e) {
                result.figures.push({ input: req.inputs[i], ok: false, ms: Date.now() - t0, error: String(e) });
            }
            result.visible = panel.visible;
        }
        result.totalMs = Date.now() - start;
        return result;
    } finally {
        panel.dispose();
    }
}

function renderOne(
    panel: vscode.WebviewPanel,
    scriptUri: vscode.Uri,
    config: unknown,
    background: string,
    source: string,
    timeoutMs: number
): Promise<string> {
    return new Promise((resolve, reject) => {
        const timer = setTimeout(() => {
            sub.dispose();
            reject(new Error(`timeout ${timeoutMs}ms (visible=${panel.visible})`));
        }, timeoutMs);
        const sub = panel.webview.onDidReceiveMessage((m: { ok: boolean; svg?: string; error?: string }) => {
            clearTimeout(timer);
            sub.dispose();
            if (m.ok && m.svg) resolve(m.svg);
            else reject(new Error(m.error ?? 'unknown'));
        });
        panel.webview.html = page(panel.webview, scriptUri, config, background, source);
    });
}

function page(webview: vscode.Webview, scriptUri: vscode.Uri, config: unknown, background: string, source: string): string {
    const nonce = randomBytes(16).toString('base64');
    // JS のリテラルとして埋め込む。`</` は `<\/` にしないと <script> が閉じてしまう
    const lit = (v: unknown) => JSON.stringify(v).replace(/<\//g, '<\\/');
    // mermaid は SVG の中に <style> を書くので style-src に 'unsafe-inline' が要る。
    // lang="ja": sequenceDiagram は既定の "Open Sans", sans-serif で文字幅を測り、日本語は代替フォントに
    // 落ちる。代替フォントは文書の言語で決まるので、ja-JP の Edge と同じにそろえる
    return `<!DOCTYPE html>
<html lang="ja"><head><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'nonce-${nonce}' ${webview.cspSource}; style-src 'unsafe-inline'; img-src data:; font-src ${webview.cspSource};">
<script nonce="${nonce}" src="${scriptUri}"></script></head>
<body><div id="container"></div>
<script nonce="${nonce}">
const vscode = acquireVsCodeApi();
const CONFIG = ${lit(config)};
const BACKGROUND = ${lit(background)};
const SOURCE = ${lit(source)};
(async () => {
  try {
    mermaid.initialize(Object.assign({ startOnLoad: false }, CONFIG));
    const container = document.getElementById('container');
    const { svg } = await mermaid.render('my-svg', SOURCE, container);
    container.innerHTML = svg;
    const el = container.querySelector('svg');
    el.style.backgroundColor = BACKGROUND;
    vscode.postMessage({ ok: true, svg: new XMLSerializer().serializeToString(el) });
  } catch (e) {
    vscode.postMessage({ ok: false, error: String((e && e.message) || e) });
  }
})();
</script></body></html>`;
}
