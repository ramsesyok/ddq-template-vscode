/**
 * mermaid の図を VSCode の Webview（Chromium）で SVG にし、キャッシュ `diagrams/mmd-<キー>.svg` に書く
 * （docs/pure-extension-study.md §5。フィルタはこのキャッシュを読むだけ）。
 *
 * - mermaid.min.js は拡張に同梱した `template/vendor/mermaid.min.js`（版を固定。§5.1）。Webview が読める
 *   資産はそのフォルダだけ（`localResourceRoots`）
 * - 1 図ごとに Webview の HTML を入れ直す（mermaid が図をまたいで持つ連番が前の図に依存しないように）
 * - CSP は `default-src 'none'`（通信できない）。mermaid が SVG の中に `<style>` を書くので
 *   `style-src 'unsafe-inline'` が要る。`unsafe-eval` は要らない（§5.4 の試作で確認）
 * - 描けなかった図の古いキャッシュは消す（壊れた図のまま古い絵が発行物に入らないように）
 */

import { randomBytes } from 'node:crypto';
import * as fs from 'node:fs';
import * as path from 'node:path';
import * as vscode from 'vscode';

import { replaceFile } from '../runtime/replaceFile';
import { type MermaidJob, isDiagramCache, manifestVersion, mermaidJsVersion, planMermaid, svgHeader } from './plan';

/** 1 図の上限 */
const FIGURE_TIMEOUT_MS = 20000;

export type MermaidResult = {
    /** 文書の図の数（重複を除く） */
    total: number;
    /** いまの環境で描いたキャッシュがあり、描かなかった数 */
    fresh: number;
    /** 描いた図 */
    rendered: MermaidJob[];
    /** 描けなかった図 */
    failed: { job: MermaidJob; error: string }[];
    /** 途中で取り消した */
    cancelled: boolean;
};

export type RenderOptions = {
    token?: vscode.CancellationToken;
    /** 1 図描くごとに呼ぶ（進捗の表示用） */
    progress?: (done: number, total: number) => void;
};

function vendorDir(extensionUri: vscode.Uri): vscode.Uri {
    return vscode.Uri.joinPath(extensionUri, 'template', 'vendor');
}

/** 描画の準備（版・設定）。キャッシュの照合と描画の両方が使う */
function prepare(folder: string, extensionUri: vscode.Uri) {
    const vendor = vendorDir(extensionUri);
    const mermaidJs = vscode.Uri.joinPath(vendor, 'mermaid.min.js');
    const ext = path.join(folder, '_extensions', 'ddq');
    const header = svgHeader({
        template: manifestVersion(readOr(path.join(ext, '_extension.yml')) ?? ''),
        mermaid: mermaidJsVersion(readHead(mermaidJs.fsPath)),
        vscode: vscode.version
    });
    // 描く設定は執筆フォルダの mermaid-config.json（フィルタがキーとプレビューに使うのと同じもの）。
    // 無ければ拡張に同梱した既定（htmlLabels: false など。PDF で文字が消えないように）
    const configText = () =>
        readOr(path.join(ext, 'mermaid-config.json')) ??
        readOr(vscode.Uri.joinPath(extensionUri, 'template', 'mermaid-config.json').fsPath) ??
        '{}';
    return { vendor, mermaidJs, header, configText };
}

function parseConfig(text: string): unknown {
    try {
        return JSON.parse(text);
    } catch (e) {
        throw new Error(`mermaid-config.json を解釈できません: ${e instanceof Error ? e.message : String(e)}`);
    }
}

type Item = { source: string; out: string };

/**
 * Webview を 1 枚開いて `items` を順に描き、`header` を付けて書く。失敗時は本文のキャッシュだけ消す。
 * 返すのは描けた図・描けなかった図の番号（items の添字）と、取り消したか
 */
async function drawAll(
    extensionUri: vscode.Uri,
    prepared: ReturnType<typeof prepare>,
    items: Item[],
    options: RenderOptions
): Promise<{ ok: number[]; failed: { index: number; error: string }[]; cancelled: boolean }> {
    const result = { ok: [] as number[], failed: [] as { index: number; error: string }[], cancelled: false };
    if (items.length === 0) return result;
    const config = parseConfig(prepared.configText());
    const panel = vscode.window.createWebviewPanel(
        'ddqTemplate.mermaid',
        'DDQ: 図を描いています',
        { viewColumn: vscode.ViewColumn.Beside, preserveFocus: true },
        { enableScripts: true, localResourceRoots: [prepared.vendor] }
    );
    try {
        const scriptUri = panel.webview.asWebviewUri(prepared.mermaidJs);
        for (const [i, item] of items.entries()) {
            if (options.token?.isCancellationRequested) {
                result.cancelled = true;
                break;
            }
            try {
                const svg = await renderOne(panel, scriptUri, config, item.source, options.token);
                fs.mkdirSync(path.dirname(item.out), { recursive: true });
                replaceFile(item.out, `${prepared.header}\n${svg}`);
                result.ok.push(i);
            } catch (e) {
                if (e instanceof CancelledError) {
                    result.cancelled = true;
                    break;
                }
                if (isDiagramCache(path.basename(item.out))) fs.rmSync(item.out, { force: true });
                result.failed.push({ index: i, error: e instanceof Error ? e.message : String(e) });
            }
            options.progress?.(i + 1, items.length);
        }
    } finally {
        panel.dispose();
    }
    return result;
}

/** 執筆フォルダの本文の mermaid を、いまの環境で描いたキャッシュが無いものだけ描く */
export async function renderMermaid(
    folder: string,
    extensionUri: vscode.Uri,
    options: RenderOptions = {}
): Promise<MermaidResult> {
    const prepared = prepare(folder, extensionUri);
    const plan = planMermaid(folder, prepared.header);
    const drawn = await drawAll(
        extensionUri,
        prepared,
        plan.stale.map((j) => ({ source: j.code, out: j.svg })),
        options
    );
    return {
        total: plan.jobs.length,
        fresh: plan.jobs.length - plan.stale.length,
        rendered: drawn.ok.map((i) => plan.stale[i]),
        failed: drawn.failed.map((f) => ({ job: plan.stale[f.index], error: f.error })),
        cancelled: drawn.cancelled
    };
}

export type StaticResult = {
    /** 描いた図（.mmd のパス） */
    rendered: string[];
    failed: { input: string; error: string }[];
    cancelled: boolean;
    /** 本文の図のキャッシュ（mmd-*）の数。対象外だが、「図があるのに変換されない」と誤解されやすいので数える */
    caches: number;
};

/**
 * 「図を変換」: `diagrams/` に執筆者が置いた `.mmd` を同じ名前の `.svg` にする（毎回描き直す）。
 * 本文の図のキャッシュ（`mmd-*`）は対象外。`diagrams/` が無ければ undefined
 */
export async function renderStaticDiagrams(
    folder: string,
    extensionUri: vscode.Uri,
    options: RenderOptions = {}
): Promise<StaticResult | undefined> {
    const diagrams = path.join(folder, 'diagrams');
    let names: string[];
    try {
        names = fs.readdirSync(diagrams).sort();
    } catch {
        return undefined;
    }
    const caches = names.filter(isDiagramCache).length;
    const inputs = names.filter((n) => /\.mmd$/i.test(n) && !isDiagramCache(n.replace(/\.mmd$/i, '.svg'))).map((n) => path.join(diagrams, n));
    const items = inputs.map((input) => ({
        source: (readOr(input) ?? '').replace(/^\uFEFF/, ''),
        out: input.replace(/\.mmd$/i, '.svg')
    }));
    const drawn = await drawAll(extensionUri, prepare(folder, extensionUri), items, options);
    return {
        rendered: drawn.ok.map((i) => inputs[i]),
        failed: drawn.failed.map((f) => ({ input: inputs[f.index], error: f.error })),
        cancelled: drawn.cancelled,
        caches
    };
}

class CancelledError extends Error {}

/** Webview で 1 図描く。返事は図ごとの番号で照らし、前の図の遅れた返事を取り違えない */
function renderOne(
    panel: vscode.WebviewPanel,
    scriptUri: vscode.Uri,
    config: unknown,
    source: string,
    token: vscode.CancellationToken | undefined
): Promise<string> {
    const id = randomBytes(8).toString('hex');
    return new Promise((resolve, reject) => {
        const done = () => {
            clearTimeout(timer);
            sub.dispose();
            cancel?.dispose();
            closed.dispose();
        };
        const timer = setTimeout(() => {
            done();
            reject(new Error(`${FIGURE_TIMEOUT_MS / 1000} 秒で描き終わりませんでした`));
        }, FIGURE_TIMEOUT_MS);
        const sub = panel.webview.onDidReceiveMessage((m: { id?: string; ok?: boolean; svg?: string; error?: string }) => {
            if (m?.id !== id) return;
            done();
            if (m.ok && typeof m.svg === 'string' && m.svg.startsWith('<svg')) resolve(m.svg);
            else reject(new Error(m.error ?? 'mermaid が SVG を返しませんでした'));
        });
        const cancel = token?.onCancellationRequested(() => {
            done();
            reject(new CancelledError());
        });
        const closed = panel.onDidDispose(() => {
            done();
            reject(new CancelledError());
        });
        panel.webview.html = page(panel.webview, scriptUri, id, config, source);
    });
}

/** 1 図を描いて返事を送るページ */
export function page(webview: vscode.Webview, scriptUri: vscode.Uri, id: string, config: unknown, source: string): string {
    const nonce = randomBytes(16).toString('base64');
    // JS のリテラルとして埋め込む。`</` は `<\/` にしないと <script> が閉じてしまう
    const lit = (v: unknown) => JSON.stringify(v).replace(/<\//g, '<\\/');
    // lang="ja": 日本語の代替フォントは文書の言語で決まるので、ja-JP の Edge（旧 CLI）とそろえる。
    // 背景は透明（旧 CLI の -b transparent と同じ）
    return `<!DOCTYPE html>
<html lang="ja"><head><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'nonce-${nonce}' ${webview.cspSource}; style-src 'unsafe-inline'; img-src data:; font-src ${webview.cspSource};">
<script nonce="${nonce}" src="${scriptUri}"></script></head>
<body><div id="container"></div>
<script nonce="${nonce}">
const vscode = acquireVsCodeApi();
const ID = ${lit(id)};
const CONFIG = ${lit(config)};
const SOURCE = ${lit(source)};
(async () => {
  try {
    mermaid.initialize(Object.assign({ startOnLoad: false }, CONFIG));
    const container = document.getElementById('container');
    const { svg } = await mermaid.render('my-svg', SOURCE, container);
    container.innerHTML = svg;
    const el = container.querySelector('svg');
    el.style.backgroundColor = 'transparent';
    vscode.postMessage({ id: ID, ok: true, svg: new XMLSerializer().serializeToString(el) });
  } catch (e) {
    vscode.postMessage({ id: ID, ok: false, error: String((e && e.message) || e) });
  }
})();
</script></body></html>`;
}

function readOr(file: string): string | undefined {
    try {
        return fs.readFileSync(file, 'utf8');
    } catch {
        return undefined;
    }
}

function readHead(file: string): string {
    try {
        const fd = fs.openSync(file, 'r');
        try {
            const buf = Buffer.alloc(300);
            const n = fs.readSync(fd, buf, 0, 300, 0);
            return buf.subarray(0, n).toString('utf8');
        } finally {
            fs.closeSync(fd);
        }
    } catch {
        return '';
    }
}

/**
 * 実拡張ホストの検証（tests/host）用の入口。発行（PDF / HTML）への組み込みは別の手順
 * （docs/pure-extension-study.md §11 の 3）。
 */
export function activateMermaid(context: vscode.ExtensionContext): void {
    context.subscriptions.push(
        vscode.commands.registerCommand('ddqTemplate.internal.renderMermaid', (folder: string) =>
            renderMermaid(folder, context.extensionUri)
        )
    );
}
