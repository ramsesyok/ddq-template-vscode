/**
 * 原稿の中の mermaid のコードブロックを、Pandoc がフィルタ（design-doc.lua）の CodeBlock に渡す形で取り出す。
 *
 * フィルタはこのコードからキャッシュの名前（キー）を作るので、ここの結果がずれると拡張が描いた図を
 * フィルタが見つけられない（PDF の作成が「図が描かれていません」で止まる）。期待値は Pandoc に原稿を
 * 読ませて採った `tests/fixtures/contract/diagrams.json`（旧 CLI の `cli/src/mermaid/prerender.rs` と同じ規則）。
 *
 * - 対象は ```` ```mermaid ```` / ```` ```{mermaid} ```` / ```` ~~~{.mermaid} ````（記号は ` と ~、3 本以上）
 * - ほかのコードブロックの内側（記法の説明など）は数えない
 * - タブを次の 4 桁目まで空白に広げ（桁は行頭からの文字数）、フェンスの字下げを外し、行を LF でつなぐ
 *   （最後の改行は含めない）
 */

/** Pandoc が読む前にするのと同じく、タブを次の 4 桁目の位置まで空白に広げる（全角も 1 桁） */
export function expandTabs(line: string): string {
    if (!line.includes('\t')) return line;
    let out = '';
    let col = 0;
    for (const c of line) {
        if (c === '\t') {
            const n = 4 - (col % 4);
            out += ' '.repeat(n);
            col += n;
        } else {
            out += c;
            col += 1;
        }
    }
    return out;
}

type Open = { ch: string; n: number; indent: number; mermaid: boolean; lines: string[] };

/** 先頭から続く c の数 */
function run(s: string, c: string): number {
    let i = 0;
    while (i < s.length && s[i] === c) i++;
    return i;
}

/** 原稿の中の mermaid の図（フィルタが受け取るコード）を、出てくる順に返す */
export function mermaidBlocks(text: string): string[] {
    const out: string[] = [];
    let open: Open | undefined;
    for (const raw of text.replace(/^\uFEFF/, '').split('\n')) {
        // 字下げはタブを広げてから測る（Pandoc はフェンスの字下げもタブを広げた桁で外す）
        const line = expandTabs(raw.replace(/\r$/, ''));
        const body = line.replace(/^ +/, '');
        const indent = line.length - body.length;
        if (open) {
            const closing = indent < 4 && run(body, open.ch) >= open.n && [...body.trimEnd()].every((c) => c === open!.ch);
            if (closing) {
                if (open.mermaid) out.push(open.lines.join('\n'));
                open = undefined;
            } else if (open.mermaid) {
                // Pandoc はフェンスと同じだけの字下げを各行から外す
                open.lines.push(line.slice(Math.min(indent, open.indent)));
            }
            continue;
        }
        if (indent >= 4) continue;
        for (const ch of ['`', '~']) {
            const n = run(body, ch);
            if (n < 3) continue;
            const info = body.slice(n).trim();
            // ``` の後ろに ` が続く行はインラインコードで、フェンスではない
            if (ch === '`' && info.includes('`')) break;
            const mermaid =
                info === 'mermaid' ||
                info.startsWith('mermaid ') ||
                info.startsWith('{mermaid') ||
                info.startsWith('{.mermaid');
            open = { ch, n, indent, mermaid, lines: [] };
            break;
        }
    }
    return out;
}
