/**
 * PDF / HTML / 図の発行と、機構の更新（docs/pure-extension-study.md §4・§7）。
 *
 * 発行は拡張だけで行う: 本文の mermaid を Webview で描いてキャッシュ `diagrams/mmd-<キー>.svg` に置き
 * （mermaid/render.ts）、`quarto render` を走らせる。出力は「DDQ」出力チャネルへ流し、キャンセルできる
 * 進捗通知を出す。同じ執筆フォルダでは 1 本ずつしか走らせない（lock.ts）。
 *
 * 機構（`_extensions/ddq/`）の版が拡張と違っても発行は止めない（U2）。通知して「機構を更新」を出すだけ。
 * ただし機構が無い・旧 CLI 版（フィルタが ddq を呼ぶ）のときは描けないので、更新してから続けるかを聞く。
 */

import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import * as vscode from 'vscode';

import { channel, currentDdq, settings, showError, templateDir } from './ddq/launch';
import { tryLock } from './ddq/lock';
import { runStreaming } from './ddq/run';
import { activeWritingFolder, resolveWritingFolder, watchWritingFolders } from './folders';
import { type MechanismState, checkFolderPath, checkMechanism, updateMechanism } from './mechanism';
import { renderMermaid, renderStaticDiagrams } from './mermaid/render';
import { openWithDefaultApp } from './openFile';
import { envWithQuarto, hasQuarto } from './quarto';

export type BuildKind = 'pdf' | 'html' | 'diagrams';

const TITLES: Record<BuildKind | 'update', string> = {
    pdf: 'PDF を作成',
    html: 'HTML を作成',
    diagrams: '図を変換',
    update: '機構を更新'
};

/** 実行の結果（実拡張ホストの検証が見る） */
export type BuildOutcome = 'ok' | 'failed' | 'busy' | 'cancelled' | 'no-quarto' | 'mismatch' | 'no-folder';

/** Quarto の書式（_extensions/ddq/_extension.yml の contributes.formats） */
const FORMATS = { pdf: 'ddq-typst', html: 'ddq-html' } as const;

let statusItem: vscode.StatusBarItem | undefined;
let extensionRoot: vscode.Uri | undefined;
/** 執筆フォルダごとの実行中の処理（通知の「機構を更新」を、発行が終わってから当てるため） */
const running = new Map<string, Promise<unknown>>();

export function activateBuild(context: vscode.ExtensionContext) {
    extensionRoot = context.extensionUri;
    for (const kind of ['pdf', 'html', 'diagrams', 'update'] as const) {
        context.subscriptions.push(
            vscode.commands.registerCommand(`ddqTemplate.${kind}`, (resource?: vscode.Uri) =>
                buildCommand(kind, resource)
            )
        );
    }
    // 実拡張ホストの検証用（通知のボタンを押さずに同じ処理を通す）
    context.subscriptions.push(
        vscode.commands.registerCommand(
            'ddqTemplate.internal.build',
            (kind: BuildKind | 'update', folder: string) => execute(kind, folder, { interactive: false })
        )
    );

    context.subscriptions.push(
        vscode.commands.registerCommand('ddqTemplate.internal.showOutput', () => channel().show(true))
    );
    // 同梱版のスモーク（tests/host/smoke.mjs）が、どの ddq に決まったかを見る（改訂履歴がまだ ddq を使う）
    context.subscriptions.push(
        vscode.commands.registerCommand('ddqTemplate.internal.locate', () => currentDdq())
    );

    statusItem = vscode.window.createStatusBarItem('ddqTemplate.pdf', vscode.StatusBarAlignment.Left, 50);
    statusItem.name = 'DDQ: PDF';
    context.subscriptions.push(statusItem);
    const refreshStatus = () => void updateStatus();
    context.subscriptions.push(vscode.window.onDidChangeActiveTextEditor(refreshStatus));
    watchWritingFolders(context, refreshStatus);
}

async function buildCommand(kind: BuildKind | 'update', resource?: vscode.Uri): Promise<BuildOutcome> {
    const folder = await resolveWritingFolder(resource);
    if (!folder) return 'no-folder';
    return execute(kind, folder, { interactive: true });
}

/** ステータスバーの表示の通し番号（後から始めた表示があれば、先に始めた問い合わせの結果は捨てる） */
let statusGeneration = 0;

/**
 * ステータスバー: 開いているファイルの執筆フォルダと [PDF]。執筆フォルダの外では隠す。
 * 執筆フォルダの問い合わせは非同期なので、エディタを続けて切り替えると答えが逆の順に返りうる。
 * 古い答えで新しい表示（発行中の表示を含む）を上書きしない。
 */
async function updateStatus(busyFolder?: string) {
    if (!statusItem) return;
    const mine = ++statusGeneration;
    const folder = busyFolder ?? (await activeWritingFolder());
    if (mine !== statusGeneration) return;
    if (!folder) {
        statusItem.hide();
        return;
    }
    const name = path.basename(folder);
    statusItem.text = busyFolder ? `$(sync~spin) PDF: ${name}` : `$(file-pdf) PDF: ${name}`;
    statusItem.tooltip = busyFolder ? `${name} を処理しています` : `${name} の PDF を作る`;
    statusItem.command = busyFolder
        ? { title: '出力を表示', command: 'ddqTemplate.internal.showOutput' }
        : { title: 'PDF を作成', command: 'ddqTemplate.pdf', arguments: [vscode.Uri.file(folder)] };
    statusItem.show();
}

/** 1 本実行する。`interactive` が false のときは通知を出さず、ボタンも待たない（検証用）。 */
async function execute(
    kind: BuildKind | 'update',
    folder: string,
    options: { interactive: boolean }
): Promise<BuildOutcome> {
    const release = tryLock(folder);
    if (!release) {
        void vscode.window.showInformationMessage(`${path.basename(folder)} では処理を実行中です。終わってから実行してください。`);
        return 'busy';
    }
    const task = (async () => {
        try {
            return await executeLocked(kind, folder, options);
        } catch (e) {
            const reason = e instanceof Error ? e.message : String(e);
            channel().appendLine(reason);
            if (options.interactive) void showError(reason);
            return 'failed' as const;
        } finally {
            release();
            running.delete(folder);
            void updateStatus();
        }
    })();
    running.set(folder, task);
    return task;
}

async function executeLocked(
    kind: BuildKind | 'update',
    folder: string,
    options: { interactive: boolean }
): Promise<BuildOutcome> {
    const badPath = checkFolderPath(folder);
    if (badPath) {
        if (options.interactive) void showError(badPath);
        return 'failed';
    }
    if (kind === 'update') return update(folder, options);

    const state = checkMechanism(folder, templateDir());
    if (state.kind === 'missing' || state.kind === 'legacy') {
        // 機構が無い・旧版では図が描けず Quarto も通らないので、続けるなら先に更新する
        if (!options.interactive || !(await askUpdateFirst(folder, state))) return 'mismatch';
        if ((await update(folder, options)) !== 'ok') return 'failed';
    } else if (options.interactive) {
        notifyMechanism(folder, state);
    }

    const env = envWithQuarto(settings().quartoPath);
    if (kind !== 'diagrams' && !(await hasQuarto(env))) {
        if (options.interactive) void notifyNoQuarto();
        return 'no-quarto';
    }
    if (kind === 'pdf') void updateStatus(folder);
    channel().appendLine(`\n> ${TITLES[kind]}: ${folder}`);
    const outcome = await withCancellableProgress(`${TITLES[kind]}: ${path.basename(folder)}`, (progress, token) =>
        kind === 'diagrams' ? diagrams(folder, progress, token) : publish(kind, folder, env, progress, token)
    );
    if (outcome.kind === 'cancelled') return 'cancelled';
    if (outcome.kind === 'failed') {
        channel().appendLine(outcome.reason);
        if (options.interactive) void showError(outcome.reason);
        return 'failed';
    }
    if (options.interactive) void notifyDone(kind, folder, outcome);
    return 'ok';
}

type Done = { kind: 'ok'; open?: string; warning?: string };
type Outcome = Done | { kind: 'failed'; reason: string } | { kind: 'cancelled' };
type Progress = (message: string) => void;

/** キャンセルできる進捗通知の中で `task` を走らせる */
function withCancellableProgress(
    title: string,
    task: (progress: Progress, token: vscode.CancellationToken) => Promise<Outcome>
): Thenable<Outcome> {
    return vscode.window.withProgress(
        { location: vscode.ProgressLocation.Notification, title, cancellable: true },
        (progress, token) => task((message) => progress.report({ message }), token)
    );
}

/** 本文の mermaid を描き、`quarto render` を走らせ、成果物を取り出す */
async function publish(
    kind: 'pdf' | 'html',
    folder: string,
    env: NodeJS.ProcessEnv,
    progress: Progress,
    token: vscode.CancellationToken
): Promise<Outcome> {
    const out = channel();
    const drawn = await renderMermaid(folder, extensionRoot!, {
        token,
        progress: (done, total) => progress(`図を描いています（${done} / ${total}）`)
    });
    if (drawn.cancelled || token.isCancellationRequested) return { kind: 'cancelled' };
    out.appendLine(`mermaid の図: ${drawn.total} 個（描いた ${drawn.rendered.length}、描き済み ${drawn.fresh}）`);
    if (drawn.failed.length > 0) {
        for (const f of drawn.failed) out.appendLine(`  描けない図: ${path.relative(folder, f.job.file)}: ${f.error}`);
        const first = drawn.failed[0];
        return {
            kind: 'failed',
            reason:
                `mermaid の図を ${drawn.failed.length} 個描けませんでした` +
                `（${path.relative(folder, first.job.file)}: ${first.error}）。図の記述を直してください。`
        };
    }

    progress('Quarto で組んでいます');
    const rendered = await quartoRender(folder, FORMATS[kind], kind === 'html' ? { ...env, MERMAID_SVG: '1' } : env, token);
    if (rendered.kind !== 'ok') return rendered;
    if (kind === 'pdf') {
        const pdfs = rendered.outputs.filter((p) => /\.pdf$/i.test(p));
        if (pdfs.length !== 1) {
            return { kind: 'failed', reason: `Quarto が作った PDF を 1 つに決められません（${pdfs.length} 個）。` };
        }
        const dest = path.join(folder, 'design-doc.pdf');
        if (path.resolve(pdfs[0]) !== path.resolve(dest)) fs.copyFileSync(pdfs[0], dest);
        out.appendLine(`OK -> ${dest}`);
        return { kind: 'ok', open: dest };
    }
    const index = bookIndex(rendered.outputs);
    if (!index) return { kind: 'failed', reason: 'Quarto の成果物に index.html がありません。' };
    out.appendLine(`OK: ${index}（直接開くと全文検索は使えません）`);
    return { kind: 'ok', open: index };
}

/** 成果物のうち、いちばん浅い index.html（本の入口） */
export function bookIndex(outputs: string[]): string | undefined {
    const depth = (p: string) => path.resolve(p).split(/[\\/]/).length;
    return outputs.filter((p) => path.basename(p) === 'index.html').sort((a, b) => depth(a) - depth(b))[0];
}

/**
 * `quarto render --to <書式>` を執筆フォルダで走らせる。成果物の一覧は、機構の postprocess-html.js が
 * `DDQ_RENDER_OUTPUTS` のファイルに書く（執筆フォルダからの相対パス）
 */
async function quartoRender(
    folder: string,
    format: string,
    env: NodeJS.ProcessEnv,
    token: vscode.CancellationToken
): Promise<{ kind: 'ok'; outputs: string[] } | { kind: 'failed'; reason: string } | { kind: 'cancelled' }> {
    const out = channel();
    const scratch = fs.mkdtempSync(path.join(os.tmpdir(), 'ddq-render-'));
    try {
        const list = path.join(scratch, 'outputs.txt');
        const args = ['render', '--to', format];
        out.appendLine(`> quarto ${args.join(' ')}`);
        let child: { kill: () => void } | undefined;
        const subscription = token.onCancellationRequested(() => child?.kill());
        try {
            const result = await runStreaming('quarto', args, {
                cwd: folder,
                env: { ...env, DDQ_RENDER_OUTPUTS: list },
                onOutput: (text) => out.append(text),
                onSpawn: (c) => {
                    child = c;
                },
                notFound: 'quarto を起動できません。設定 ddqTemplate.quartoPath に quarto.exe のパスを指定してください。'
            });
            if (token.isCancellationRequested) return { kind: 'cancelled' };
            if (result.code !== 0) {
                return {
                    kind: 'failed',
                    reason: result.error ?? `quarto render が失敗しました（終了コード ${result.code}）。出力を見てください。`
                };
            }
        } finally {
            subscription.dispose();
        }
        let text: string;
        try {
            text = fs.readFileSync(list, 'utf8');
        } catch {
            return { kind: 'failed', reason: 'Quarto の成果物の一覧を読めません（機構の postprocess-html.js を確かめてください）。' };
        }
        return { kind: 'ok', outputs: text.split(/\r?\n/).filter(Boolean).map((line) => path.resolve(folder, line)) };
    } finally {
        fs.rmSync(scratch, { recursive: true, force: true });
    }
}

/** 「図を変換」: diagrams/ に執筆者が置いた .mmd を同じ名前の .svg にする */
async function diagrams(folder: string, progress: Progress, token: vscode.CancellationToken): Promise<Outcome> {
    const out = channel();
    const result = await renderStaticDiagrams(folder, extensionRoot!, {
        token,
        progress: (done, total) => progress(`${done} / ${total}`)
    });
    if (!result) return { kind: 'ok', warning: '変換する図がありません（diagrams/ がありません）' };
    if (result.cancelled) return { kind: 'cancelled' };
    for (const input of result.rendered) out.appendLine(`OK: ${path.relative(folder, input)} → .svg`);
    if (result.failed.length > 0) {
        for (const f of result.failed) out.appendLine(`  描けない図: ${path.relative(folder, f.input)}: ${f.error}`);
        const first = result.failed[0];
        return {
            kind: 'failed',
            reason: `${result.failed.length} 個の図を変換できませんでした（${path.basename(first.input)}: ${first.error}）。`
        };
    }
    if (result.rendered.length === 0) {
        return { kind: 'ok', warning: '変換する図がありません（diagrams/ に .mmd がありません。本文の mermaid は発行のときに描きます）' };
    }
    return { kind: 'ok' };
}

/** 機構を同梱の版にする。拡張より新しい版の機構は古い版に戻さない */
async function update(folder: string, options: { interactive: boolean }): Promise<BuildOutcome> {
    const name = path.basename(folder);
    const state = checkMechanism(folder, templateDir());
    if (state.kind === 'newer') {
        const reason =
            `${name} の機構（${state.folderVersion}）は拡張（${state.bundled}）より新しいので、戻しません。` +
            'DDQ Template 拡張を更新してください。';
        channel().appendLine(reason);
        if (options.interactive) void vscode.window.showWarningMessage(reason);
        return 'mismatch';
    }
    if (state.kind === 'current') {
        if (options.interactive) void vscode.window.showInformationMessage(`${name} の機構は最新です（${state.bundled}）。`);
        return 'ok';
    }
    const r = updateMechanism(folder, templateDir());
    const message =
        `${name} の機構を ${r.from ?? '（なし）'} → ${r.to} にしました` +
        (r.pruned > 0 ? `（図のキャッシュ ${r.pruned} 個を消しました。次の発行で描き直します）` : '') +
        '。変わったファイルをコミットしてください。';
    channel().appendLine(message);
    if (options.interactive) void vscode.window.showInformationMessage(message);
    return 'ok';
}

/** 機構が無い・旧版のとき、更新してから続けるか聞く */
async function askUpdateFirst(folder: string, state: MechanismState): Promise<boolean> {
    const name = path.basename(folder);
    const go = '機構を更新して続ける';
    const message =
        state.kind === 'legacy'
            ? `${name} の機構（${state.folderVersion ?? '版不明'}）は ddq コマンド用の旧版で、この拡張では発行できません。` +
              `機構（_extensions/ddq/）を ${state.bundled} にしてから続けますか（変わったファイルはコミットしてください）。`
            : `${name} に機構（_extensions/ddq/）がありません。${state.bundled} の機構を置いてから続けますか。`;
    return (await vscode.window.showWarningMessage(message, go)) === go;
}

/** 版が違うことを知らせる（待たない。発行は続ける）。「機構を更新」は発行が終わってから当てる */
function notifyMechanism(folder: string, state: MechanismState) {
    const name = path.basename(folder);
    const updateLabel = '機構を更新';
    let message: string;
    let buttons: string[] = [updateLabel];
    switch (state.kind) {
        case 'current':
        case 'missing':
        case 'legacy':
            return;
        case 'older':
            message =
                `${name} の機構は ${state.folderVersion}、拡張は ${state.bundled} です（このまま発行します）。` +
                '「機構を更新」で新しい版にできます（変わったファイルはコミットしてください）。';
            break;
        case 'modified':
            message =
                `${name} の機構ファイルが拡張の ${state.bundled} と一致しません（手で直された可能性があります。このまま発行します）。` +
                '「機構を更新」で元に戻せます（差分は Git で確認してください）。';
            break;
        case 'newer':
            message =
                `${name} は新しい版のテンプレート（${state.folderVersion}）で作られています（拡張は ${state.bundled}。このまま発行します）。` +
                'DDQ Template 拡張を更新してください。';
            buttons = [];
            break;
        case 'unknown':
            message =
                `${name} の機構の版（${state.folderVersion ?? '不明'}）を拡張の版（${state.bundled}）と比べられません（このまま発行します）。` +
                '_extensions/ddq/_extension.yml を確かめてください。';
            break;
    }
    void vscode.window.showWarningMessage(message, ...buttons).then(async (choice) => {
        if (choice !== updateLabel) return;
        await running.get(folder);
        await execute('update', folder, { interactive: true });
    });
}

async function notifyDone(kind: BuildKind, folder: string, done: Done) {
    const name = path.basename(folder);
    const show = '出力を表示';
    if (done.warning) {
        // 「変換する図が無い」は失敗ではないので、ここで見せないと「終わりました」とだけ出て気付けない
        const choice = await vscode.window.showWarningMessage(`${name}: ${done.warning}`, show);
        if (choice) channel().show(true);
        return;
    }
    if (kind === 'diagrams') {
        void vscode.window.showInformationMessage(`${name}: ${TITLES[kind]}が終わりました。`);
        return;
    }
    const what = kind === 'pdf' ? 'PDF' : 'HTML';
    const open = `${what} を開く`;
    const buttons = done.open ? [open, show] : [show];
    const choice = await vscode.window.showInformationMessage(`${name} の ${what} を作りました。`, ...buttons);
    if (choice === open && done.open) await openWithDefaultApp(done.open);
    else if (choice) channel().show(true);
}

/**
 * Quarto が無い。ダウンロードページへのリンクは出さない（オフライン環境が前提で、
 * 拡張に外部 URL を持たない。check:offline）。入手方法は利用マニュアルの環境構築の章にある。
 */
async function notifyNoQuarto() {
    const setting = '設定でパスを指定';
    const choice = await vscode.window.showErrorMessage(
        'Quarto が見つかりません。利用マニュアル（環境構築）に従ってインストールし、VSCode を開き直してください' +
            '（PATH を読み直すため）。インストール済みなら、設定 ddqTemplate.quartoPath に quarto.exe のパスを指定できます。',
        setting
    );
    if (choice === setting) await vscode.commands.executeCommand('workbench.action.openSettings', 'ddqTemplate.quartoPath');
}
