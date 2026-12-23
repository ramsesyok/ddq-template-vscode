/**
 * `:::` の後に出す補完の中身（VSCode を使わない純粋な関数）。
 *
 * 対象は `template/design-doc.lua` の Div が扱う DDQ の独自記法（`.tbl` / `.ipo` / `.landscape`）だけ。
 * callout などの Quarto 標準の記法は Quarto 拡張が補完するので、ここには入れない。
 */

export type DivCompletion = {
    /** 一覧に出す名前 */
    label: string;
    /** 名前の右に出す短い説明 */
    detail: string;
    /** 選んでいる候補の横に出す説明（Markdown） */
    documentation: string;
    /** VSCode のスニペット記法 */
    snippet: string;
    /** 打った文字と突き合わせる文字列 */
    filterText: string;
};

export type DivCompletions = {
    kind: 'block' | 'attribute';
    /** 置き換える範囲（カーソル行の桁） */
    start: number;
    end: number;
    items: DivCompletion[];
};

type Block = { classes: string; detail: string; documentation: string; attributes: string; body: string[] };

const TABLE_BODY = ['| ${3:見出し1} | ${4:見出し2} |', '|---------|---------|', '| $5 | $6 |'];

const BLOCKS: Block[] = [
    {
        classes: '.tbl',
        detail: '表（番号・相互参照つき）',
        documentation: '表番号とキャプションが付く表。本文から `@tbl-id` で参照する。',
        attributes: ' caption="${1:表題}" label="tbl-${2:id}"',
        body: TABLE_BODY
    },
    {
        classes: '.tbl .unnumbered',
        detail: '表（番号なし）',
        documentation: 'キャプションだけを出し、表番号を付けない表。相互参照はできない。',
        attributes: ' caption="${1:表題}"',
        body: TABLE_BODY
    },
    {
        classes: '.ipo',
        detail: 'IPO 図',
        documentation: '入力・処理・出力の 3 列を横向きの定型ページに出す。`##` の見出しが処理名になる。',
        attributes: ' module="${1:機能名}" caption="${2:表題}" label="tbl-${3:id}"',
        body: ['## ${4:処理名}', '', '### 入力', '', '$5', '', '### 処理', '', '$6', '', '### 出力', '', '$7']
    },
    {
        classes: '.landscape',
        detail: '横向きページ',
        documentation: '囲んだ中身だけを PDF で横向きページにする。',
        attributes: '',
        body: ['', '$1', '']
    }
];

type Attribute = { name: string; detail: string; documentation: string; snippet: string };

const CAPTION: Attribute = {
    name: 'caption',
    detail: '表題',
    documentation: '表番号の後ろに出る表題。',
    snippet: 'caption="$1"'
};
const LABEL: Attribute = {
    name: 'label',
    detail: '相互参照の ID',
    documentation: '`tbl-` で始める。本文から `@tbl-id` で参照する。',
    snippet: 'label="tbl-$1"'
};

const ATTRIBUTES: Record<string, Attribute[]> = {
    tbl: [
        CAPTION,
        LABEL,
        {
            name: 'tbl-colwidths',
            detail: '列幅',
            documentation: '列幅の割合を列の数だけ並べる。例: `tbl-colwidths="[20,30,50]"`',
            snippet: 'tbl-colwidths="[$1]"'
        },
        {
            name: 'merge-cols',
            detail: 'セル結合',
            documentation: '縦に続く同じ値を結合する。全列なら `all`、列を選ぶなら `2,3` のように書く。',
            snippet: 'merge-cols="${1:all}"'
        },
        {
            name: 'breakable-rows',
            detail: '行の途中の改ページ',
            documentation: 'PDF で行の途中の改ページを許す。1 ページに収まらない行があるときだけ使う。',
            snippet: 'breakable-rows="true"'
        },
        {
            name: '.unnumbered',
            detail: '番号なし',
            documentation: '表番号を付けない。`label` による相互参照はできなくなる。',
            snippet: '.unnumbered'
        }
    ],
    ipo: [
        { name: 'module', detail: '機能名', documentation: '機能名の欄に出る名前。', snippet: 'module="$1"' },
        CAPTION,
        LABEL
    ]
};

/** `:::`・`::: t`・`::: {.t` など、書き始めの行（カーソルまで） */
const OPENING = /^(\s*)(:{3,})[ \t]*(\{?\.?([\w-]*))$/;
/** `::: {.tbl …` の波括弧の中（カーソルまで） */
const INSIDE = /^\s*:{3,}\s*\{([^{}]*)$/;

/**
 * カーソル位置（0 始まりの行・桁）で出す補完。出すものが無ければ undefined。
 * `automatic` は文字を打ったことで呼ばれたとき true（Ctrl+Space なら false）。
 */
export function completeDiv(
    lines: string[],
    line: number,
    column: number,
    automatic: boolean
): DivCompletions | undefined {
    const text = lines[line] ?? '';
    const before = text.slice(0, column);
    const after = text.slice(column);

    const opening = OPENING.exec(before);
    // 後ろに続きがある行（書いてある fence の途中）は、ひな形で置き換えない。`}` は自動で閉じた括弧
    if (opening && /^\}?\s*$/.test(after)) {
        const [, indent, colons, typed, name] = opening;
        const context = scan(lines, line);
        if (context.inCode) return undefined;
        // 閉じるつもりの `:::` に出すと、続く Enter でひな形が入ってしまう
        if (automatic && typed === '' && context.unclosed) return undefined;
        // 打った名前で始まる記法だけを出す。VSCode の絞り込みはあいまい一致で、候補が 1 つでも残ると他の拡張に
        // 聞き直さない（`.c` で `.landscape` が残り、Quarto 拡張の callout が出なくなる）。そのため名前が
        // 空の間は 1 文字目までしか一致させず、2 文字目で聞き直させる
        const blocks = BLOCKS.filter((b) => b.classes.startsWith(`.${name}`));
        if (blocks.length === 0) return undefined;
        return {
            kind: 'block',
            start: indent.length,
            end: text.length,
            items: blocks.map((b) => ({
                label: b.classes,
                detail: b.detail,
                documentation: b.documentation,
                snippet: [`${colons} {${b.classes}${b.attributes}}`, ...b.body, colons, '$0'].join('\n'),
                filterText: `${colons} {${name === '' ? b.classes.slice(0, 2) : b.classes}`
            }))
        };
    }

    const inside = INSIDE.exec(before);
    if (!inside) return undefined;
    const token = /(?:^|\s)([.\w-]*)$/.exec(inside[1]);
    if (!token || insideQuotes(inside[1])) return undefined;
    const start = column - token[1].length;
    // 打ちかけの語を除いた残りで、クラスと、もう書いてある属性を見る
    const rest = `${text.slice(text.indexOf('{') + 1, start)} ${after.replace(/^[.\w-]*/, '')}`.replace(/"[^"]*"/g, '""');
    const words = rest.split(/[\s}]+/);
    const target = Object.keys(ATTRIBUTES).find((c) => words.includes(`.${c}`));
    if (!target || /^[^\s}]/.test(after) || scan(lines, line).inCode) return undefined;
    const items = ATTRIBUTES[target].filter((a) => !words.some((w) => w === a.name || w.startsWith(`${a.name}=`)));
    if (items.length === 0) return undefined;
    return {
        kind: 'attribute',
        start,
        end: column,
        items: items.map((a) => ({
            label: a.name,
            detail: a.detail,
            documentation: a.documentation,
            snippet: a.snippet,
            filterText: a.name
        }))
    };
}

function insideQuotes(text: string): boolean {
    return (text.match(/"/g) ?? []).length % 2 === 1;
}

/**
 * `line` がコードブロックの中か、`line` より上に閉じていない div があるか。
 * 後者は `line` を除いた全体で対応を取る（下に終了 fence がある div は、閉じてあると数える）。
 */
function scan(lines: string[], line: number): { inCode: boolean; unclosed: boolean } {
    const open: number[] = [];
    let code: string | undefined;
    let inCode = false;
    for (let i = 0; i < lines.length; i += 1) {
        if (i === line) {
            inCode = code !== undefined;
            continue;
        }
        const fence = /^\s*(`{3,}|~{3,})(.*)$/.exec(lines[i]);
        if (code !== undefined) {
            if (fence && fence[1].startsWith(code) && fence[2].trim() === '') code = undefined;
        } else if (fence && !(fence[1][0] === '`' && fence[2].includes('`'))) {
            code = fence[1];
        } else if (/^\s*:{3,}\s*$/.test(lines[i])) {
            open.pop();
        } else if (/^\s*:{3,}\s*(\{.*\}|[^\s{}:]+)\s*:*\s*$/.test(lines[i])) {
            open.push(i);
        }
    }
    return { inCode, unclosed: open.some((i) => i < line) };
}
