/**
 * 子プロセス（quarto）の起動。出力を流しながら走らせ、取消・拡張の終了のときは孫（pandoc / typst）ごと止める。
 * 子プロセスを起動するのはここだけにする（拡張の終了で取りこぼさないように）。
 */

import { execFile, spawn } from 'node:child_process';

/** 起動中の子プロセス */
const live = new Set<{ kill: () => void }>();

/** 起動中の子プロセスを孫ごと止める（拡張の終了時）。 */
export function stopAll(): void {
    for (const child of live) child.kill();
    live.clear();
}

/** いま起動中の子プロセスの数（試験用）。 */
export function liveCount(): number {
    return live.size;
}

export type StreamOptions = {
    cwd?: string;
    env?: NodeJS.ProcessEnv;
    /** 標準出力・標準エラーを届いた順に渡す（出力チャネルへ流す） */
    onOutput: (text: string) => void;
    /** 起動した子プロセス。止めるとき（キャンセル）に使う。拡張の終了時は `stopAll` が止める */
    onSpawn?: (child: { pid?: number; kill: () => void }) => void;
    /**
     * 結果として手元に残す行（通知に使う `OK: …` など）。出力の全部は `onOutput` へ流すだけで
     * 溜めない（1000 ページ級の文書では Quarto の進捗が長い）。省略すれば何も残さない
     */
    keepLine?: (line: string) => boolean;
    /** 起動できなかった（ENOENT）ときの説明。省略すれば「<コマンド> を実行できません。」 */
    notFound?: string;
};

/** 実行結果。`code` が null のときは起動できなかったか、止められた。 */
export type StreamResult = {
    code: number | null;
    /** `keepLine` に合った行（行末の改行を除く。届いた順） */
    lines: string[];
    error?: string;
};

/**
 * 時間のかかるコマンド（quarto render）を、出力を流しながら実行する。
 * 失敗しても reject せず、終了コードで呼び出し側が分岐する。
 */
export function runStreaming(command: string, args: string[], options: StreamOptions): Promise<StreamResult> {
    return new Promise((resolve) => {
        const lines: string[] = [];
        const keep = options.keepLine ?? (() => false);
        const child = spawn(command, args, {
            cwd: options.cwd,
            env: options.env,
            windowsHide: true,
            detached: process.platform !== 'win32'
        });
        const handle = { pid: child.pid, kill: () => killTree(child.pid, () => child.kill()) };
        live.add(handle);
        options.onSpawn?.(handle);
        // 行は流れごとに組み立てる（stdout と stderr の断片が交互に届いても行が混ざらないように）
        const streams = [child.stdout, child.stderr].map((stream) => {
            const splitter = lineSplitter((line) => {
                if (keep(line)) lines.push(line);
            });
            // 文字列で受ける（Buffer の境目で日本語の 1 文字が割れないように）
            stream.setEncoding('utf8');
            stream.on('data', (text: string) => {
                options.onOutput(text);
                splitter.push(text);
            });
            return splitter;
        });
        const finish = (result: Omit<StreamResult, 'lines'>) => {
            live.delete(handle);
            for (const s of streams) s.end();
            resolve({ ...result, lines });
        };
        child.on('error', (e: NodeJS.ErrnoException) => {
            const error =
                e.code === 'ENOENT'
                    ? options.notFound ?? `${command} を実行できません。`
                    : e.message;
            finish({ code: null, error });
        });
        child.on('close', (code) => finish({ code }));
    });
}

/** 届いた断片を行に切り、1 行ずつ `onLine` に渡す（`\r\n` も `\n` も行の終わり）。 */
export function lineSplitter(onLine: (line: string) => void): { push: (text: string) => void; end: () => void } {
    let rest = '';
    let ended = false;
    const emit = (line: string) => onLine(line.endsWith('\r') ? line.slice(0, -1) : line);
    return {
        push(text: string) {
            const parts = (rest + text).split('\n');
            rest = parts.pop() ?? '';
            for (const part of parts) emit(part);
        },
        end() {
            if (ended) return;
            ended = true;
            if (rest !== '') emit(rest);
            rest = '';
        }
    };
}

/**
 * 子プロセスを孫ごと止める。quarto は pandoc / typst を起動するので、
 * Windows では quarto だけを止めると孫が残る。`taskkill /T` で木ごと止める。
 */
function killTree(pid: number | undefined, fallback: () => void): void {
    if (pid === undefined) return;
    if (process.platform === 'win32') {
        execFile('taskkill', ['/pid', String(pid), '/T', '/F'], { windowsHide: true }, (error) => {
            if (error) fallback();
        });
        return;
    }
    // POSIX では detached で作ったプロセスグループに SIGTERM を送る。
    try {
        process.kill(-pid, 'SIGTERM');
    } catch (e) {
        if ((e as NodeJS.ErrnoException).code !== 'ESRCH') fallback();
    }
}
