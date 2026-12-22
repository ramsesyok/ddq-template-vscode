/**
 * 記法の一覧。記法ヘルプのパネルと、利用マニュアル 15 章の早見表の両方をここから作る。
 *
 * - パネル … `title`（やりたいこと）・`preview`（できあがりの見本）・`source`（記入例。そのまま挿入する）・
 *   `note`（気をつけること）を出す
 * - 早見表 … `cheat` の行を `cheatsheet.ts` が表にする（`npm run cheatsheet` で書き出す）
 *
 * 記法を足す・変えるときはここを直す。`source` は `items.test.ts` が本物の pandoc と
 * `template/design-doc.lua` に通す。`preview` は手で書いた見本なので、記法の結果が変わったら合わせて直す。
 */

export type Kind = 'markdown' | 'quarto' | 'ddq';

/** 表のセル。文字だけなら文字列 */
export type Cell = string | { text: string; rowSpan?: number; colSpan?: number; align?: 'center' | 'right' };

/** 文の一部。太字・等幅・リンクだけ */
export type Inline = string | { bold: string } | { code: string } | { link: string };

export type Preview =
  | { type: 'heading'; text: string }
  | { type: 'text'; lines: Inline[][] }
  /** `body` は項目にぶら下がる説明 */
  | { type: 'list'; items: { marker: string; text: Inline[]; depth?: number; body?: string }[]; after?: string }
  | { type: 'table'; caption?: string; head: Cell[][]; rows: Cell[][] }
  | { type: 'pages'; pages: Preview[] }
  | { type: 'code'; caption?: string; text: string }
  | { type: 'callout'; title: string; text: string }
  | { type: 'image'; caption: string }
  | { type: 'flow'; boxes: string[]; caption?: string }
  | { type: 'ipo'; caption: string; module: string; process: string; input: string; steps: string[]; output: string }
  | { type: 'formula'; text: string; number: string }
  /** 絵にしにくいもの。何が起きるかを文で書く */
  | { type: 'note'; text: string };

/** 早見表の 1 行。セルはマニュアルの原稿（Markdown）としてそのまま書く */
export type CheatRow = { want?: string; syntax: string; chapter?: number };

export type SyntaxItem = {
  id: string;
  category: CategoryId;
  kind: Kind;
  title: string;
  source: string;
  note: string;
  preview: Preview;
  /** 画面に出ない、検索のための言葉 */
  keywords: string;
  /** 詳しい説明のある利用マニュアルの章 */
  chapter: number;
  /** 早見表の行。`want` を省くと `title`、`chapter` を省くと項目の章 */
  cheat: CheatRow[];
};

export type CategoryId = 'text' | 'list' | 'table' | 'figure' | 'page' | 'xref' | 'structure';

export type Category = { id: CategoryId; name: string };

export const CATEGORIES: Category[] = [
  { id: 'text', name: '文章' },
  { id: 'list', name: 'リスト' },
  { id: 'table', name: '表' },
  { id: 'figure', name: '図' },
  { id: 'page', name: 'IPO 図・横向き' },
  { id: 'xref', name: '番号で参照' },
  { id: 'structure', name: '文書の構成' }
];

const lines = (...text: string[]) => text.join('\n');

export const SYNTAX_ITEMS: SyntaxItem[] = [
  // --- 文章 ---
  {
    id: 'heading',
    category: 'text',
    kind: 'markdown',
    title: '見出しを付ける',
    source: '## 目的',
    note: '# の後ろに半角空白を入れます。番号は自動で付くので、手で書きません。',
    preview: { type: 'heading', text: '1.1　目的' },
    keywords: '章 節 項 タイトル',
    chapter: 7,
    cheat: [{ want: '章／節／項の見出し', syntax: '`#` ／ `##` ／ `###`' }]
  },
  {
    id: 'paragraph',
    category: 'text',
    kind: 'markdown',
    title: '段落を分ける・改行する',
    source: lines('1 つ目の段落です。', '', '2 つ目の段落です。<br>ここは段落の中の改行です。'),
    note: '行を分けただけでは改行になりません。段落は空行で分けます。',
    preview: {
      type: 'text',
      lines: [['　1 つ目の段落です。'], ['　2 つ目の段落です。'], ['ここは段落の中の改行です。']]
    },
    keywords: '空行 br',
    chapter: 6,
    cheat: [{ syntax: '空行で段落を分ける ／ 段落の中は `<br>`' }]
  },
  {
    id: 'bold',
    category: 'text',
    kind: 'markdown',
    title: '文字を太くする',
    source: '受注は**当日中**に処理する。',
    note: '** の内側に空白を入れると効きません。斜体は日本語の PDF では傾かないので、太字を使います。',
    preview: { type: 'text', lines: [['受注は', { bold: '当日中' }, 'に処理する。']] },
    keywords: '太字 強調 ボールド 斜体',
    chapter: 6,
    cheat: [{ syntax: '`**太字**`' }]
  },
  {
    id: 'inline-code',
    category: 'text',
    kind: 'markdown',
    title: 'コマンドやファイル名を書く',
    source: '設定は `_quarto.yml` に書く。',
    note: '` はバッククォートです。囲んだ中の記号は記法として扱われません。',
    preview: { type: 'text', lines: [['設定は ', { code: '_quarto.yml' }, ' に書く。']] },
    keywords: '等幅 バッククォート',
    chapter: 6,
    cheat: [{ syntax: '`` `文字` ``' }]
  },
  {
    id: 'code-block',
    category: 'text',
    kind: 'markdown',
    title: 'コードや設定例を載せる',
    source: lines('```yaml', 'book:', '  title: 受注管理システム', '```'),
    note: '``` の後ろは言語名です。分からなければ text にします。',
    preview: { type: 'code', text: lines('book:', '  title: 受注管理システム') },
    keywords: 'コードブロック ソース プログラム',
    chapter: 6,
    cheat: [{ syntax: '` ```言語名 ` 〜 ` ``` `' }]
  },
  {
    id: 'link',
    category: 'text',
    kind: 'markdown',
    title: 'リンクを張る',
    source: '詳細は [Quarto 公式サイト](https://quarto.org/) を参照する。',
    note: 'リンクだけの段落にすると PDF を作れないので、文の中に書きます。文書の中の章や図表を指すときは、「番号で参照」の書き方を使います。',
    preview: { type: 'text', lines: [['詳細は ', { link: 'Quarto 公式サイト' }, ' を参照する。']] },
    keywords: 'url ハイパーリンク',
    chapter: 6,
    cheat: [{ syntax: '`[表示文字](URL)`' }]
  },
  {
    id: 'callout',
    category: 'text',
    kind: 'quarto',
    title: '注意書きの枠を付ける',
    source: lines('::: {.callout-warning}', '削除したデータは元に戻せない。', ':::'),
    note: 'warning を note・tip・important・caution に変えると、種類が変わります。',
    preview: { type: 'callout', title: '警告', text: '削除したデータは元に戻せない。' },
    keywords: '注記 コールアウト 警告 注意 ヒント 重要',
    chapter: 6,
    cheat: [
      {
        syntax: '`::: {.callout-note}` 〜 `:::`（`tip` / `important` / `warning` / `caution`）'
      }
    ]
  },

  // --- リスト ---
  {
    id: 'bullet-list',
    category: 'list',
    kind: 'markdown',
    title: '箇条書きにする',
    source: lines('- 入力データ', '    - 受注番号', '    - 顧客コード', '- 出力データ'),
    note: 'リストの前に空行を入れます。入れ子は半角空白 4 つで字下げします。',
    preview: {
      type: 'list',
      items: [
        { marker: '•', text: ['入力データ'] },
        { marker: '‣', text: ['受注番号'], depth: 1 },
        { marker: '‣', text: ['顧客コード'], depth: 1 },
        { marker: '•', text: ['出力データ'] }
      ]
    },
    keywords: '入れ子 ネスト',
    chapter: 6,
    cheat: [{ syntax: '`- 項目`（入れ子は 4 文字字下げ）' }]
  },
  {
    id: 'numbered-list',
    category: 'list',
    kind: 'markdown',
    title: '番号付きの手順を書く',
    source: lines('1. 入力値を検証する', '    1. 必須項目を調べる', '    2. 桁数を調べる', '2. 在庫を引き当てる'),
    note: 'どの段も 1. 2. と数字で書きます。(1) や ① は PDF を作るときに自動で付きます。',
    preview: {
      type: 'list',
      items: [
        { marker: '(1)', text: ['入力値を検証する'] },
        { marker: '①', text: ['必須項目を調べる'], depth: 1 },
        { marker: '②', text: ['桁数を調べる'], depth: 1 },
        { marker: '(2)', text: ['在庫を引き当てる'] }
      ]
    },
    keywords: '番号付きリスト 採番 細別 丸数字',
    chapter: 6,
    cheat: [{ syntax: '`1. 項目`（どの段も数字で書く。PDF の記号は自動）' }]
  },
  {
    id: 'list-description',
    category: 'list',
    kind: 'markdown',
    title: '項目に説明文を付ける',
    source: lines('- **受注登録**', '', '    申し込みを受け付け、受注番号を採番する。'),
    note: '項目と説明の間に空行を入れ、説明を半角空白 4 つで字下げします。',
    preview: {
      type: 'list',
      items: [{ marker: '•', text: [{ bold: '受注登録' }], body: '申し込みを受け付け、受注番号を採番する。' }]
    },
    keywords: '補足 用語',
    chapter: 6,
    cheat: [{ syntax: '項目の後に空行 ＋ 4 文字字下げで説明' }]
  },
  {
    id: 'check-list',
    category: 'list',
    kind: 'markdown',
    title: 'チェックリストを作る',
    source: lines('- [x] 産地の確認', '- [ ] 糖度の測定'),
    note: '[ ] の中は半角空白 1 つです。',
    preview: {
      type: 'list',
      items: [
        { marker: '☒', text: ['産地の確認'] },
        { marker: '☐', text: ['糖度の測定'] }
      ]
    },
    keywords: 'チェックボックス',
    chapter: 6,
    cheat: [{ syntax: '`- [x] 済み` ／ `- [ ] まだ`' }]
  },

  // --- 表 ---
  {
    id: 'tbl',
    category: 'table',
    kind: 'ddq',
    title: '番号と題名の付いた表を作る',
    source: lines(
      '::: {.tbl caption="ユーザ属性" label="tbl-user" tbl-colwidths="[30,70]"}',
      '| 属性 | 説明         |',
      '|------|--------------|',
      '| 氏名 | 利用者の氏名 |',
      '| 電話 | 連絡先       |',
      ':::'
    ),
    note: 'label は tbl- で始めます。本文に @tbl-user と書くと「表 1.1-1」になります。tbl-colwidths は列の幅の比率です。',
    preview: {
      type: 'table',
      caption: '表 1.1-1　ユーザ属性',
      head: [['属性', '説明']],
      rows: [['氏名', '利用者の氏名'], ['電話', '連絡先']]
    },
    keywords: 'キャプション 列幅 統一テーブル パイプ表',
    chapter: 9,
    cheat: [
      {
        want: '番号と題名の付いた表（統一テーブル。推奨）',
        syntax: '`::: {.tbl caption="…" label="tbl-id" tbl-colwidths="[20,30,50]" merge-cols="…"}`'
      },
      { want: '表の書き方の選択', syntax: '1セル1行ならパイプ表、改行・箇条書きが入るならグリッド表（表単位）' },
      { want: '表（番号付き・素）', syntax: 'パイプ表 ＋ `: キャプション {#tbl-id}`' },
      { want: '列幅の指定', syntax: 'キャプション属性または `.tbl` に `tbl-colwidths="[10,20,70]"`' }
    ]
  },
  {
    id: 'tbl-merge',
    category: 'table',
    kind: 'ddq',
    title: '同じ値のセルを縦にまとめる',
    source: lines(
      '::: {.tbl caption="機能分類" label="tbl-func" merge-cols="all"}',
      '| 大分類 | 中分類 | 項目         |',
      '|--------|--------|--------------|',
      '| 受注   | 登録   | 入力チェック |',
      '| 受注   | 登録   | 重複チェック |',
      '| 受注   | 引当   | 在庫確認     |',
      ':::'
    ),
    note: '表は普通に書くだけです。列を選ぶときは merge-cols="1,2" のように書きます。',
    preview: {
      type: 'table',
      caption: '表 1.1-1　機能分類',
      head: [['大分類', '中分類', '項目']],
      rows: [
        [{ text: '受注', rowSpan: 3 }, { text: '登録', rowSpan: 2 }, '入力チェック'],
        ['重複チェック'],
        ['引当', '在庫確認']
      ]
    },
    keywords: '結合 セル結合 縦結合 分類',
    chapter: 9,
    cheat: [{ syntax: '`::: {.tbl merge-cols="all"}`（列指定は `merge-cols="2,3"`）' }]
  },
  {
    id: 'table-align',
    category: 'table',
    kind: 'markdown',
    title: '列を左・中央・右にそろえる',
    source: lines('| 品目   | 区分 | 単価 |', '|:-------|:----:|-----:|', '| りんご | 果物 |  120 |'),
    note: '2 行目のコロンの位置で決まります。左は :---、中央は :--:、右は ---: です。',
    preview: {
      type: 'table',
      head: [['品目', { text: '区分', align: 'center' }, { text: '単価', align: 'right' }]],
      rows: [['りんご', { text: '果物', align: 'center' }, { text: '120', align: 'right' }]]
    },
    keywords: '揃え 配置 寄せ',
    chapter: 9,
    cheat: [{ syntax: '区切り行にコロン（`:---` 左／`:--:` 中央／`---:` 右）' }]
  },
  {
    id: 'grid-table',
    category: 'table',
    kind: 'markdown',
    title: 'セルに箇条書きや改行を入れる',
    source: lines(
      '+----------+----------------+',
      '| 項目     | 内容           |',
      '+==========+================+',
      '| 入力     | - 受注番号     |',
      '|          | - 顧客コード   |',
      '+----------+----------------+',
      '| 住所     | 東京都\\        |',
      '|          | 千代田区       |',
      '+----------+----------------+'
    ),
    note: '罫線は全角を 2 文字と数えてそろえます。手で直すより「DDQ: 表エディタを開く」が楽です。',
    preview: {
      type: 'table',
      head: [['項目', '内容']],
      rows: [['入力', '• 受注番号\n• 顧客コード'], ['住所', '東京都\n千代田区']]
    },
    keywords: 'グリッド表 リスト',
    chapter: 9,
    cheat: [
      { want: 'セル内の改行', syntax: '`<br>`（パイプ表・グリッド表とも）／グリッド表は行末 `\\` でも可' },
      {
        want: 'セル内の箇条書き・番号付きリスト',
        syntax: 'グリッド表のセルに `-` ／ `1.` を書く（**パイプ表では不可**）'
      }
    ]
  },
  {
    id: 'grid-header',
    category: 'table',
    kind: 'markdown',
    title: '見出しを 2 段にする',
    source: lines(
      '+------+------+------+',
      '| 項目 | 実績        |',
      '|      +------+------+',
      '|      | 前期 | 当期 |',
      '+======+======+======+',
      '| 売上 | 100  | 120  |',
      '+------+------+------+'
    ),
    note: '横につなげるセルの間の | を書きません。「DDQ: 表エディタを開く」でも作れます。',
    preview: {
      type: 'table',
      head: [[{ text: '項目', rowSpan: 2 }, { text: '実績', colSpan: 2 }], ['前期', '当期']],
      rows: [['売上', '100', '120']]
    },
    keywords: '横結合 結合 マルチヘッダ ヘッダ グリッド表',
    chapter: 9,
    cheat: [
      {
        want: '横結合・マルチヘッダ',
        syntax: 'グリッド表（`+---+`／ヘッダ終端 `+===+`）を `.tbl` に入れる'
      }
    ]
  },
  {
    id: 'tbl-split',
    category: 'table',
    kind: 'ddq',
    title: '表を区切る位置を決める',
    source: lines(
      '::: {.tbl caption="属性一覧" label="tbl-attr"}',
      '| 属性 | 型     |',
      '|------|--------|',
      '| 氏名 | 文字列 |',
      '',
      '| 属性 | 型     |',
      '|------|--------|',
      '| 住所 | 文字列 |',
      ':::'
    ),
    note: '長い表は何もしなくても自動で分かれます。決めた位置で分けたいときだけ、空行で区切って表を並べます。',
    preview: {
      type: 'pages',
      pages: [
        { type: 'table', caption: '表 1.1-1　属性一覧（1／2）', head: [['属性', '型']], rows: [['氏名', '文字列']] },
        { type: 'table', caption: '表 1.1-1　属性一覧（2／2）', head: [['属性', '型']], rows: [['住所', '文字列']] }
      ]
    },
    keywords: '分割 改ページ ページ分割',
    chapter: 9,
    cheat: [
      {
        want: '表のページ分割',
        syntax:
          '自動（PDF でページをまたぐと「（1／n）」が付く）。位置を決めるなら空行区切りで複数の表'
      }
    ]
  },
  {
    id: 'tbl-breakable',
    category: 'table',
    kind: 'ddq',
    title: '1 ページに収まらない行を途中で分ける',
    source: lines(
      '::: {.tbl caption="処理詳細" label="tbl-detail" breakable-rows="true"}',
      '| 処理 | 内容         |',
      '|------|--------------|',
      '| 登録 | とても長い文 |',
      ':::'
    ),
    note: '行が 1 ページに収まらないときだけ付けます。',
    preview: { type: 'note', text: '行の途中でも次のページへ続くようになります（PDF のみ）。' },
    keywords: '改ページ 分割',
    chapter: 9,
    cheat: [
      {
        want: '行の途中で改ページを許す',
        syntax: '`::: {.tbl breakable-rows="true"}`（1ページに収まらない行があるときだけ）'
      }
    ]
  },
  {
    id: 'tbl-unnumbered',
    category: 'table',
    kind: 'ddq',
    title: '表の番号を出さない',
    source: lines(
      '::: {.tbl .unnumbered caption="参考: 旧システムの項目"}',
      '| 項目 | 内容 |',
      '|------|------|',
      '| 区分 | 旧   |',
      ':::'
    ),
    note: '番号がないので、本文から @tbl- で参照できません。',
    preview: { type: 'table', caption: '参考: 旧システムの項目', head: [['項目', '内容']], rows: [['区分', '旧']] },
    keywords: '採番しない 番号なし',
    chapter: 9,
    cheat: [{ syntax: '`::: {.tbl .unnumbered caption="…"}`' }]
  },

  // --- 図 ---
  {
    id: 'image',
    category: 'figure',
    kind: 'quarto',
    title: '画像を貼る',
    source: '![システム構成](/diagrams/order-flow.svg){#fig-arch width=55%}',
    note: '画像は diagrams/ に置き、パスは /diagrams/ から書きます。../ は使えません。',
    preview: { type: 'image', caption: '図 1.1-1　システム構成' },
    keywords: '図 キャプション 写真 svg png',
    chapter: 8,
    cheat: [{ syntax: '`![キャプション](/diagrams/x.svg){#fig-id width=55%}`' }]
  },
  {
    id: 'mermaid',
    category: 'figure',
    kind: 'quarto',
    title: 'フローチャートを文字で描く',
    source: lines('```mermaid', 'flowchart LR', '  A[受注] --> B[引当] --> C[出荷]', '```'),
    note: '箱は A[文字] です。大きさは自動で決まります。',
    preview: { type: 'flow', boxes: ['受注', '引当', '出荷'] },
    keywords: 'mermaid 流れ図 状態遷移図 シーケンス図 作図 plantuml',
    chapter: 8,
    cheat: [
      { want: 'mermaid（番号なし）', syntax: '` ```mermaid ` フェンスに書く' },
      { want: 'PlantUML（UML 図）', syntax: '廃止。mermaid に書き換えるか SVG を画像で貼る' }
    ]
  },
  {
    id: 'mermaid-numbered',
    category: 'figure',
    kind: 'quarto',
    title: '描いた図に番号と題名を付ける',
    source: lines(
      '::: {#fig-flow}',
      '',
      '```mermaid',
      'flowchart LR',
      '  A[受注] --> B[引当] --> C[出荷]',
      '```',
      '',
      '受注から出荷までの流れ',
      ':::'
    ),
    note: '最後の ::: の直前の行が題名になります。ID は fig- で始めます。',
    preview: { type: 'flow', boxes: ['受注', '引当', '出荷'], caption: '図 1.1-1　受注から出荷までの流れ' },
    keywords: 'mermaid キャプション',
    chapter: 8,
    cheat: [{ want: 'mermaid（番号付き）', syntax: '`::: {#fig-id}` 〜 フェンス 〜 キャプション 〜 `:::`' }]
  },

  // --- IPO 図・横向き ---
  {
    id: 'ipo',
    category: 'page',
    kind: 'ddq',
    title: 'IPO 図を作る',
    source: lines(
      '::: {.ipo module="受注管理" caption="受注処理" label="tbl-order-ipo"}',
      '## 受注登録',
      '',
      '### 入力',
      '',
      '- 受注入力画面',
      '',
      '### 処理',
      '',
      '1. 入力値を検証する',
      '2. 受注テーブルへ登録する',
      '',
      '### 出力',
      '',
      '- 受注 ID',
      ':::'
    ),
    note: '### 入力・処理・出力 の前後に空行を入れます。見出しはこの 3 つに決まっています。',
    preview: {
      type: 'ipo',
      caption: '表 1.1-1　受注処理',
      module: '受注管理',
      process: '受注登録',
      input: '受注入力画面',
      steps: ['入力値を検証する', '受注テーブルへ登録する'],
      output: '受注 ID'
    },
    keywords: '入力 処理 出力 機能名 処理名',
    chapter: 10,
    cheat: [
      {
        want: 'IPO 図',
        syntax:
          '`::: {.ipo module="機能名" caption="タイトル" label="tbl-x"}` ＋ `## 処理名` ＋ `### 入力/処理/出力`'
      }
    ]
  },
  {
    id: 'ipo-split',
    category: 'page',
    kind: 'ddq',
    title: 'IPO 図を複数ページに分ける',
    source: lines(
      '::: {.ipo module="出荷指示" caption="出荷指示処理" label="tbl-ship-ipo"}',
      '## 出荷指示',
      '',
      '### 入力',
      '',
      '- 引当結果',
      '',
      '### 処理',
      '',
      '1. 出荷指示書を作る',
      '',
      '### 出力',
      '',
      '- 出荷指示書',
      '',
      '### 入力',
      '',
      '- 出荷指示書',
      '',
      '### 処理',
      '',
      '1. 倉庫へ送信する',
      '',
      '### 出力',
      '',
      '- 送信結果',
      ':::'
    ),
    note: '入力・処理・出力の組を繰り返すと、組ごとに 1 ページになります。',
    preview: {
      type: 'note',
      text: '「表 1.1-1　出荷指示処理（1／2）」と「（2／2）」の 2 ページになります。表番号は同じです。'
    },
    keywords: '分割 改ページ',
    chapter: 10,
    cheat: [
      { want: 'IPO 図の分割', syntax: '`### 入力/処理/出力` のセットを繰り返す（「（1／N）」が付く）' }
    ]
  },
  {
    id: 'landscape',
    category: 'page',
    kind: 'ddq',
    title: '横向きのページにする',
    source: lines(
      '::: {.landscape}',
      '| ID   | 処理名   | 入力     | 処理内容 | 出力    |',
      '|------|----------|----------|----------|---------|',
      '| P-01 | 受注登録 | 受注画面 | 登録する | 受注 ID |',
      ':::'
    ),
    note: 'HTML では横向きになりません。::: {.tbl …} を中に入れたときは、閉じる ::: を 2 つ書きます。',
    preview: { type: 'note', text: '囲んだ中身だけが横向きのページになります（PDF のみ）。' },
    keywords: '横長 ランドスケープ',
    chapter: 10,
    cheat: [{ want: '横向きページ', syntax: '`::: {.landscape}` 〜 `:::`' }]
  },

  // --- 番号で参照 ---
  {
    id: 'xref-figure-table',
    category: 'xref',
    kind: 'quarto',
    title: '図や表の番号を本文に出す',
    source: '属性の一覧は @tbl-user に示す。',
    note: 'tbl-user を、参照したい表の label や図の ID に書き換えます。@ の前後に半角空白を入れます。',
    preview: { type: 'text', lines: [['　属性の一覧は 表 1.1-1 に示す。']] },
    keywords: '相互参照 図番号 表番号 引用',
    chapter: 8,
    cheat: [
      { want: '図の参照', syntax: '`@fig-id`' },
      { want: '表・IPO 図の参照', syntax: '`@tbl-id`' }
    ]
  },
  {
    id: 'xref-section',
    category: 'xref',
    kind: 'quarto',
    title: '章や節の番号を本文に出す',
    source: lines('## 性能目標 {#sec-perf}', '', '詳細は @sec-perf に示す。'),
    note: '見出しの後ろに {#sec-…} を付けておくと、文書のどこからでも参照できます。',
    preview: { type: 'text', lines: [['　詳細は 5.3節 に示す。']] },
    keywords: '相互参照 章番号 節番号',
    chapter: 7,
    cheat: [{ want: '章・節の参照', syntax: '見出しに `{#sec-id}` ＋ 本文で `@sec-id`' }]
  },
  {
    id: 'xref-list-item',
    category: 'xref',
    kind: 'ddq',
    title: '手順の番号を本文に出す',
    source: lines(
      '1. 電源を入れる。',
      '2. 測定値を記録する。 {#num-record}',
      '',
      '手順 @num-record で記録した値を報告する。'
    ),
    note: '参照したい項目の行末に {#num-…} を付けておきます。HTML では (2) でなく 2 と出ます。',
    preview: {
      type: 'list',
      items: [
        { marker: '(1)', text: ['電源を入れる。'] },
        { marker: '(2)', text: ['測定値を記録する。'] }
      ],
      after: '　手順 (2) で記録した値を報告する。'
    },
    keywords: '相互参照 番号付きリスト 細別',
    chapter: 8,
    cheat: [
      { want: '番号付きリストの項目の参照', syntax: '項目の行末に `{#num-id}` ＋ 本文で `@num-id`' }
    ]
  },
  {
    id: 'xref-code',
    category: 'xref',
    kind: 'quarto',
    title: 'コードに番号を付ける',
    source: lines(
      '```{#lst-ddl .sql lst-cap="受注テーブルの定義"}',
      'CREATE TABLE orders (order_id NUMERIC(10));',
      '```'
    ),
    note: '本文から @lst-ddl で参照します。ID は lst- で始めます。',
    preview: {
      type: 'code',
      caption: 'コード 1.1-1　受注テーブルの定義',
      text: 'CREATE TABLE orders (order_id NUMERIC(10));'
    },
    keywords: '相互参照 リスト ソース キャプション sql',
    chapter: 8,
    cheat: [
      {
        want: 'コードの番号と参照',
        syntax: '` ```{#lst-id .sql lst-cap="キャプション"} ` ＋ 本文で `@lst-id`'
      }
    ]
  },
  {
    id: 'xref-equation',
    category: 'xref',
    kind: 'quarto',
    title: '数式に番号を付ける',
    source: lines('$$', 'S = k \\times N', '$$ {#eq-rate}'),
    note: '本文から @eq-rate で参照します。文の中の数式は $S$ と書きます。',
    preview: { type: 'formula', text: 'S = k × N', number: '(1.1)' },
    keywords: '相互参照 計算式 latex',
    chapter: 8,
    cheat: [{ want: '数式の番号と参照', syntax: '`$$ … $$ {#eq-id}` ＋ 本文で `@eq-id`' }]
  },

  // --- 文書の構成 ---
  {
    id: 'include',
    category: 'structure',
    kind: 'quarto',
    title: '章を別のファイルに分ける',
    source: '{{< include 01-purpose.qmd >}}',
    note: '01-purpose.qmd を取り込むファイルの名前に変えます。パスは章の index.qmd のあるフォルダから書きます。',
    preview: { type: 'note', text: 'この位置に 01-purpose.qmd の中身が入ります。' },
    keywords: 'ファイル分割 インクルード 取り込み',
    chapter: 7,
    cheat: [{ want: 'ファイル分割', syntax: '`{{{< include ファイル.qmd >}}}`' }]
  },
  {
    id: 'pagebreak',
    category: 'structure',
    kind: 'quarto',
    title: 'ここでページを変える',
    source: '{{< pagebreak >}}',
    note: '前後に空行を入れます。章の先頭は自動で新しいページになるので要りません。',
    preview: { type: 'note', text: '続きが次のページから始まります（PDF のみ）。' },
    keywords: '改ページ',
    chapter: 7,
    cheat: [{ want: '改ページ', syntax: '`{{{< pagebreak >}}}`' }]
  },
  {
    id: 'unnumbered',
    category: 'structure',
    kind: 'quarto',
    title: '見出しに番号を付けない',
    source: '# 本書について {.unnumbered}',
    note: '改正履歴や用語の説明など、前付けで使います。',
    preview: { type: 'heading', text: '本書について' },
    keywords: '採番しない 前付け 章番号',
    chapter: 7,
    cheat: [{ want: '採番しない前付け', syntax: '`# 見出し {.unnumbered}`' }]
  },
  {
    id: 'unlisted',
    category: 'structure',
    kind: 'quarto',
    title: '見出しを目次に載せない',
    source: '## 参考 {.unlisted}',
    note: '番号も止めるときは {.unnumbered .unlisted} と書きます。',
    preview: { type: 'note', text: '本文には出ますが、目次には出ません。' },
    keywords: '目次から外す',
    chapter: 7,
    cheat: [{ want: '見出しを目次から外す', syntax: '`## 見出し {.unlisted}`' }]
  },
  {
    id: 'design-toc',
    category: 'structure',
    kind: 'ddq',
    title: '前付けの途中に目次を置く',
    source: lines('```{=typst}', '#design-toc()', '```'),
    note: '書かなければ、目次は前付けの後に自動で入ります。PDF だけに効きます。',
    preview: { type: 'note', text: 'この位置に目次が入ります（PDF のみ）。' },
    keywords: '目次の位置 toc',
    chapter: 7,
    cheat: [{ syntax: '目次位置に `` ```{=typst} `` で `#design-toc()`（既定は前付けの後）' }]
  }
];
