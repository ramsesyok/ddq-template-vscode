import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * 通知・ダイアログの操作（設計書リポジトリの作成・執筆フォルダの追加・発行・機構の更新）。
 *
 * 実拡張ホストではダイアログのボタンを押せないので（tests/host は内部コマンドで処理だけを通す）、
 * ここで VSCode を差し替え（testing/fakeVscode.ts）、答えを積んで本物のコマンドを最後まで通す。
 * Quarto と mermaid の描画（Webview）は差し替え（呼ばれた引数を記録し、積んだ結果を返す）。
 * 執筆フォルダ・機構は一時フォルダに本当に作る（同梱のテンプレートはこのリポジトリの template/）。
 */

vi.mock('vscode', () => import('./testing/fakeVscode'));

const quarto = vi.hoisted(() => ({
    /** runStreaming に渡った引数（render --to …） */
    calls: [] as { args: string[]; cwd?: string }[],
    /** 順に返す結果（尽きたら成功） */
    results: [] as { code: number | null; error?: string }[],
    /** 呼ばれたときの副作用（成果物と、その一覧を書く） */
    onRun: undefined as ((args: string[], cwd: string, env: NodeJS.ProcessEnv) => void) | undefined,
    available: true,
    kill: vi.fn()
}));

const mermaid = vi.hoisted(() => ({
    calls: [] as string[],
    result: undefined as unknown,
    staticResult: undefined as unknown,
    staticCalls: [] as string[]
}));

vi.mock('./runtime/run', async (importOriginal) => ({
    ...(await importOriginal<typeof import('./runtime/run')>()),
    runStreaming: async (
        _command: string,
        args: string[],
        options: { cwd: string; env: NodeJS.ProcessEnv; onOutput: (t: string) => void; onSpawn?: (c: { kill: () => void }) => void }
    ) => {
        quarto.calls.push({ args, cwd: options.cwd });
        options.onSpawn?.({ kill: quarto.kill });
        quarto.onRun?.(args, options.cwd, options.env);
        const result = quarto.results.shift() ?? { code: 0 };
        options.onOutput('[quarto] 進捗\n');
        return { ...result, lines: [] };
    }
}));
vi.mock('./mermaid/render', () => ({
    renderMermaid: async (folder: string) => {
        mermaid.calls.push(folder);
        return mermaid.result ?? { total: 2, fresh: 1, rendered: [{}], failed: [], cancelled: false };
    },
    renderStaticDiagrams: async (folder: string) => {
        mermaid.staticCalls.push(folder);
        return mermaid.staticResult;
    }
}));
vi.mock('./quarto', () => ({ envWithQuarto: () => ({}), hasQuarto: async () => quarto.available }));
vi.mock('./openFile', () => ({ openWithDefaultApp: vi.fn(async () => undefined) }));

import { activateAdd } from './add';
import { activateBuild } from './build';
import { activateLaunch } from './runtime/launch';
import { tryLock } from './runtime/lock';
import { activateInit } from './init';
import { EXTENSION_DIR, bundledVersion, checkMechanism, updateMechanism } from './mechanism';
import { openWithDefaultApp } from './openFile';
import { Uri, extensionContext, fake } from './testing/fakeVscode';

const PENDING = 'ddqTemplate.pendingInit';
const templateDir = path.resolve(__dirname, '..', 'template');
const version = bundledVersion(templateDir);
let context: ReturnType<typeof extensionContext>;
const temps: string[] = [];

function tmp(): string {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ddq-dialogs-'));
    temps.push(dir);
    return dir;
}

function write(file: string, text = '') {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, text);
}

/** 執筆フォルダ（_quarto.yml と同梱の版の機構）を作り、ワークスペースの検索に載せる */
function writingFolder(dir: string): string {
    write(path.join(dir, '_quarto.yml'), 'project:\n  type: ddq\n');
    updateMechanism(dir, templateDir);
    fake.found.push(path.join(dir, '_quarto.yml'));
    return dir;
}

function setVersion(dir: string, v: string) {
    write(path.join(dir, EXTENSION_DIR, '_extension.yml'), `title: DDQ\nversion: "${v}"\n`);
}

/** Quarto が成果物（_book/ の PDF・HTML）と、その一覧（DDQ_RENDER_OUTPUTS）を書く */
function quartoWritesOutputs() {
    quarto.onRun = (args, cwd, env) => {
        const rel = args[2] === 'ddq-typst' ? '_book/design-doc.pdf' : '_book/index.html';
        const more = args[2] === 'ddq-typst' ? [] : ['_book/chapters/01/index.html'];
        write(path.join(cwd, rel), 'built');
        write(env.DDQ_RENDER_OUTPUTS!, [...more, rel].join('\n') + '\n');
    };
}

function executed(id: string) {
    return fake.executed.filter((e) => e.id === id).map((e) => e.args);
}

const hasDoc = (...p: string[]) => fs.existsSync(path.join(...p, '_quarto.yml'));

beforeEach(() => {
    fake.reset();
    quarto.calls = [];
    quarto.results = [];
    quarto.available = true;
    quarto.kill.mockClear();
    quartoWritesOutputs();
    mermaid.calls = [];
    mermaid.result = undefined;
    mermaid.staticResult = undefined;
    mermaid.staticCalls = [];
    vi.mocked(openWithDefaultApp).mockClear();
    context = extensionContext();
    activateLaunch(context as never);
    activateBuild(context as never);
    activateInit(context as never);
    activateAdd(context as never);
});

afterEach(() => {
    for (const dir of temps.splice(0)) fs.rmSync(dir, { recursive: true, force: true });
});

describe('設計書リポジトリを作成（フォルダを開いていない）', () => {
    it('親フォルダ → リポジトリ名 → 執筆フォルダ名の順に聞いて作り、そのフォルダを開き直す', async () => {
        const parent = tmp();
        write(path.join(parent, 'used', 'notes.txt'));
        fake.answer('showOpenDialog', [Uri.file(parent)]);
        // 区切り文字・空でないフォルダは入力欄で通らない（確定できない）
        fake.answer('showInputBox', 'a/b', 'used', ' order-design ', 'docs');

        expect(await fake.run('ddqTemplate.init')).toBe('ok');

        expect(fake.rejected).toEqual([expect.stringMatching(/区切り文字/), expect.stringMatching(/空ではありません/)]);
        const repo = path.join(parent, 'order-design');
        expect(hasDoc(repo, 'docs')).toBe(true);
        expect(checkMechanism(path.join(repo, 'docs'), templateDir).kind).toBe('current');
        expect(fs.existsSync(path.join(repo, '.gitignore'))).toBe(true);
        const [, writingFolderBox] = fake.shown('showInputBox') as { value?: string }[];
        expect(writingFolderBox.value).toBe('docs');
        expect(executed('vscode.openFolder')).toEqual([[Uri.file(repo), { forceReuseWindow: true }]]);
        // 開き直すと拡張も読み直されるので、完了の案内は開き直した先で出す
        expect(context.globalState.get(PENDING)).toEqual({ repo, writingFolder: 'docs' });
    });

    it.each([
        ['親フォルダを選ばない', [], []],
        ['リポジトリ名を入れない', [true], []],
        ['執筆フォルダ名を入れない', [true], ['order-design']]
    ])('%s と何も作らない', async (_what, dialog, names) => {
        const parent = tmp();
        if (dialog.length > 0) fake.answer('showOpenDialog', [Uri.file(parent)]);
        fake.answer('showInputBox', ...names);
        expect(await fake.run('ddqTemplate.init')).toBeUndefined();
        expect(fs.readdirSync(parent)).toEqual([]);
        expect(executed('vscode.openFolder')).toEqual([]);
    });

    it('開き直した先で _quarto.yml を開き、Git の初期化を勧める', async () => {
        const repo = tmp();
        write(path.join(repo, 'docs', '_quarto.yml'));
        const reopened = extensionContext();
        await reopened.globalState.update(PENDING, { repo, writingFolder: 'docs' });
        fake.setFolders(repo);
        fake.answer('showInformationMessage', 'Git リポジトリとして初期化');

        activateInit(reopened as never);

        await vi.waitFor(() => expect(executed('git.init')).toEqual([[true]]));
        expect(fake.shown('showTextDocument')).toEqual([Uri.file(path.join(repo, 'docs', '_quarto.yml'))]);
        expect(fake.shown('showInformationMessage')).toEqual([
            expect.stringContaining('設計書リポジトリを作りました（執筆フォルダ: docs）')
        ]);
        expect(reopened.globalState.get(PENDING)).toBeUndefined();
    });

    it('別のフォルダを開いたときは案内を出さず、記録も残す', async () => {
        const reopened = extensionContext();
        await reopened.globalState.update(PENDING, { repo: tmp(), writingFolder: 'docs' });
        fake.setFolders(tmp());
        activateInit(reopened as never);
        await new Promise((r) => setTimeout(r, 20));
        expect(fake.shown('showInformationMessage')).toEqual([]);
        expect(reopened.globalState.get(PENDING)).toBeDefined();
    });
});

describe('設計書リポジトリを作成（フォルダを開いている）', () => {
    it.each(['_quarto.yml', '_quarto.yaml'])('既存の %s がある執筆先には何も配置しない', async (config) => {
        const repo = tmp();
        const docs = path.join(repo, 'docs');
        const website = 'project:\n  type: website\n';
        write(path.join(docs, config), website);
        fake.setFolders(repo);
        fake.answer('showWarningMessage', 'このフォルダに作る');
        fake.answer('showInputBox', 'docs');

        expect(await fake.run('ddqTemplate.init')).toBeUndefined();
        expect(fake.rejected).toEqual([expect.stringContaining('別の名前にしてください')]);
        expect(await fake.run('ddqTemplate.internal.init', repo, 'docs')).toBe('failed');
        expect(fs.readdirSync(repo)).toEqual(['docs']);
        expect(fs.readdirSync(docs)).toEqual([config]);
        expect(fs.readFileSync(path.join(docs, config), 'utf8')).toBe(website);
    });

    it('空のフォルダにはそのまま作り、_quarto.yml を開いて Git の初期化を勧める', async () => {
        const here = tmp();
        fake.setFolders(here);
        fake.answer('showInputBox', 'docs');
        expect(await fake.run('ddqTemplate.init')).toBe('ok');

        expect(hasDoc(here, 'docs')).toBe(true);
        expect(fake.shown('showWarningMessage')).toEqual([]);
        expect(fake.shown('showTextDocument')).toEqual([Uri.file(path.join(here, 'docs', '_quarto.yml'))]);
        const created = fake.calls.find((c) => c.method === 'showInformationMessage');
        expect(created?.args).toEqual([expect.stringContaining('作りました'), 'Git リポジトリとして初期化']);
        // 押さなければ git.init はしない
        expect(executed('git.init')).toEqual([]);
    });

    it('既に Git リポジトリなら、初期化のボタンを出さない', async () => {
        const here = tmp();
        fs.mkdirSync(path.join(here, '.git'));
        fake.setFolders(here);
        fake.answer('showInputBox', 'docs');
        await fake.run('ddqTemplate.init');
        const created = fake.calls.find((c) => c.method === 'showInformationMessage');
        expect(created?.args).toEqual([expect.stringContaining('作りました')]);
    });

    it('ファイルのあるフォルダでは確かめてから作る（モーダル）', async () => {
        const here = tmp();
        write(path.join(here, 'notes.txt'));
        fake.setFolders(here);
        fake.answer('showWarningMessage', 'このフォルダに作る');
        fake.answer('showInputBox', 'docs');

        expect(await fake.run('ddqTemplate.init')).toBe('ok');

        const [warning] = fake.calls.filter((c) => c.method === 'showWarningMessage');
        expect(warning.args).toEqual([
            expect.stringContaining('既にファイルがあります'),
            { modal: true },
            'このフォルダに作る',
            '別の場所に新しく作る'
        ]);
        expect(hasDoc(here, 'docs')).toBe(true);
        expect(fs.readFileSync(path.join(here, 'notes.txt'), 'utf8')).toBe('');
    });

    it('「別の場所に新しく作る」は親フォルダの選択へ進み、閉じれば何もしない', async () => {
        const here = tmp();
        write(path.join(here, 'notes.txt'));
        fake.setFolders(here);
        fake.answer('showWarningMessage', '別の場所に新しく作る');
        expect(await fake.run('ddqTemplate.init')).toBeUndefined();
        expect(fake.shown('showOpenDialog')).toHaveLength(1);

        fake.calls = [];
        expect(await fake.run('ddqTemplate.init')).toBeUndefined(); // 確かめの通知を閉じた
        expect(fake.shown('showOpenDialog')).toEqual([]);
        expect(fs.readdirSync(here)).toEqual(['notes.txt']);
    });

    it('既に設計書リポジトリなら作らず、「執筆フォルダを追加」へ案内する', async () => {
        const here = tmp();
        writingFolder(path.join(here, 'docs'));
        fake.setFolders(here);
        fake.answer('showInformationMessage', '執筆フォルダを追加');

        expect(await fake.run('ddqTemplate.init')).toBe('exists');

        expect(executed('ddqTemplate.add')).toEqual([[Uri.file(here)]]);
        // 追加の入力欄が開く（初期値は docs2）。ここでは閉じる
        const [box] = fake.shown('showInputBox') as { value?: string }[];
        expect(box.value).toBe('docs2');
        expect(hasDoc(here, 'docs2')).toBe(false);
    });

    it('複数ルートでは作る場所を先に選び、そのルートの中だけで既存の文書を見る', async () => {
        const withDoc = tmp();
        const empty = tmp();
        writingFolder(path.join(withDoc, 'docs'));
        fake.setFolders(withDoc, empty);
        fake.answer('showQuickPick', { label: 'empty', path: empty });
        fake.answer('showInputBox', 'docs');

        expect(await fake.run('ddqTemplate.init')).toBe('ok');
        expect(hasDoc(empty, 'docs')).toBe(true);
        expect(hasDoc(withDoc, 'docs', 'docs')).toBe(false);
    });

    it('作れなければ理由を出し、「出力を表示」で出力を開く', async () => {
        const here = tmp();
        fake.setFolders(here);
        // 執筆先は選べるが、既存のファイルと章フォルダの名前が重なり、雛形の配置に失敗する。
        write(path.join(here, 'docs', 'chapters'));
        fake.answer('showWarningMessage', 'このフォルダに作る');
        fake.answer('showInputBox', 'docs');
        fake.answer('showErrorMessage', '出力を表示');

        expect(await fake.run('ddqTemplate.init')).toBe('failed');

        expect(fake.calls.find((c) => c.method === 'showErrorMessage')?.args).toEqual([
            expect.stringContaining('設計書リポジトリを作れませんでした'),
            '出力を表示'
        ]);
        await vi.waitFor(() => expect(fake.outputShown).toBe(1));
        expect(fake.shown('showTextDocument')).toEqual([]);
    });
});

describe('執筆フォルダを追加', () => {
    it('既にある名前は入力欄で通さず、足したら _quarto.yml を開いて案内する', async () => {
        const root = tmp();
        writingFolder(path.join(root, 'docs'));
        fs.mkdirSync(path.join(root, 'docs2'));
        write(path.join(root, 'docs2', '_quarto.yml'));
        fake.answer('showInputBox', 'docs2', 'docs3');

        expect(await fake.run('ddqTemplate.add', Uri.file(root))).toBe('ok');

        // 初期値は docs2, docs3 … のうちまだ無い最初の名前
        const [box] = fake.shown('showInputBox') as { value?: string }[];
        expect(box.value).toBe('docs3');
        expect(fake.rejected).toEqual([expect.stringMatching(/既に文書/)]);
        expect(hasDoc(root, 'docs3')).toBe(true);
        expect(checkMechanism(path.join(root, 'docs3'), templateDir).kind).toBe('current');
        // リポジトリ直下のファイルは足さない（作成のときだけ）
        expect(fs.existsSync(path.join(root, '.gitignore'))).toBe(false);
        expect(fake.shown('showTextDocument')).toEqual([Uri.file(path.join(root, 'docs3', '_quarto.yml'))]);
        await vi.waitFor(() =>
            expect(fake.shown('showInformationMessage')).toEqual([expect.stringContaining('docs3 を追加しました')])
        );
    });

    it('設計書リポジトリでなければ足さず、「設計書リポジトリを作成」へ案内する', async () => {
        const root = tmp();
        fake.setFolders(root);
        fake.answer('showInformationMessage', '設計書リポジトリを作成');

        expect(await fake.run('ddqTemplate.add', Uri.file(root))).toBe('notRepository');

        expect(executed('ddqTemplate.init')).toEqual([[]]);
        expect(fs.readdirSync(root)).toEqual([]);
    });

    it('フォルダを開いていなければ案内だけ出す', async () => {
        expect(await fake.run('ddqTemplate.add')).toBeUndefined();
        expect(fake.shown('showInformationMessage')).toEqual([expect.stringContaining('フォルダを開いてから')]);
    });

    it('複数ルートでは足す先のリポジトリを選ぶ（選ばなければ何もしない）', async () => {
        const a = tmp();
        const b = tmp();
        writingFolder(path.join(b, 'docs'));
        fake.setFolders(a, b);
        fake.answer('showQuickPick', { label: 'b', path: b });
        fake.answer('showInputBox', 'docs2');
        expect(await fake.run('ddqTemplate.add')).toBe('ok');
        expect(hasDoc(b, 'docs2')).toBe(true);

        expect(await fake.run('ddqTemplate.add')).toBeUndefined();
        expect(fs.readdirSync(a)).toEqual([]);
    });
});

describe('発行（PDF / HTML）', () => {
    let docs: string;
    beforeEach(() => {
        docs = writingFolder(path.join(tmp(), 'docs'));
    });
    const renders = () => quarto.calls.map((c) => c.args.join(' '));

    it('章のフォルダの右クリックからでも、図を描いてから PDF を組み、design-doc.pdf に取り出して開く', async () => {
        fs.mkdirSync(path.join(docs, 'chapters'));
        fake.answer('showInformationMessage', 'PDF を開く');

        expect(await fake.run('ddqTemplate.pdf', Uri.file(path.join(docs, 'chapters')))).toBe('ok');

        expect(mermaid.calls).toEqual([docs]);
        expect(quarto.calls).toEqual([{ args: ['render', '--to', 'ddq-typst'], cwd: docs }]);
        const pdf = path.join(docs, 'design-doc.pdf');
        expect(fs.readFileSync(pdf, 'utf8')).toBe('built');
        await vi.waitFor(() => expect(openWithDefaultApp).toHaveBeenCalledWith(pdf));
        expect(fake.calls.find((c) => c.method === 'showInformationMessage')?.args).toEqual([
            'docs の PDF を作りました。',
            'PDF を開く',
            '出力を表示'
        ]);
        expect(fake.output).toContain('mermaid の図: 2 個（描いた 1、描き済み 1）');
        expect(fake.output).toContain(`OK -> ${pdf}`);
        // 機構が同梱と同じなら版の通知は出さない
        expect(fake.shown('showWarningMessage')).toEqual([]);
    });

    it('HTML は MERMAID_SVG=1 で組み、いちばん浅い index.html を開く', async () => {
        let env: NodeJS.ProcessEnv = {};
        const writes = quarto.onRun!;
        quarto.onRun = (args, cwd, e) => {
            env = e;
            writes(args, cwd, e);
        };
        fake.answer('showInformationMessage', 'HTML を開く');

        expect(await fake.run('ddqTemplate.html', Uri.file(docs))).toBe('ok');

        expect(renders()).toEqual(['render --to ddq-html']);
        expect(env.MERMAID_SVG).toBe('1');
        await vi.waitFor(() => expect(openWithDefaultApp).toHaveBeenCalledWith(path.join(docs, '_book', 'index.html')));
    });

    it('PDF が 1 つに決まらなければ失敗にする', async () => {
        quarto.onRun = (_args, _cwd, env) => write(env.DDQ_RENDER_OUTPUTS!, '_book/index.html\n');
        expect(await fake.run('ddqTemplate.pdf', Uri.file(docs))).toBe('failed');
        expect(fake.shown('showErrorMessage')).toEqual([expect.stringContaining('PDF を 1 つに決められません（0 個）')]);
    });

    it('描けない図の原稿とエラーを出力し、発行対象の判定は Quarto に任せる', async () => {
        const file = path.join(docs, 'chapters', '01.qmd');
        mermaid.result = {
            total: 2,
            fresh: 0,
            rendered: [{}],
            failed: [{ job: { file }, error: 'Parse error on line 2' }],
            cancelled: false
        };
        expect(await fake.run('ddqTemplate.pdf', Uri.file(docs))).toBe('ok');
        expect(renders()).toEqual(['render --to ddq-typst']);
        expect(fake.output).toContain(`描けない図: ${path.join('chapters', '01.qmd')}: Parse error on line 2`);
        expect(fake.shown('showErrorMessage')).toEqual([]);
    });

    it('図を描いている途中で取り消せば Quarto を走らせない', async () => {
        mermaid.result = { total: 1, fresh: 0, rendered: [], failed: [], cancelled: true };
        expect(await fake.run('ddqTemplate.pdf', Uri.file(docs))).toBe('cancelled');
        expect(quarto.calls).toEqual([]);
    });

    it('Quarto が失敗したら理由（無ければ終了コード）を出す', async () => {
        quarto.results.push({ code: 1 }, { code: null, error: 'quarto を起動できません。' });
        expect(await fake.run('ddqTemplate.pdf', Uri.file(docs))).toBe('failed');
        expect(await fake.run('ddqTemplate.html', Uri.file(docs))).toBe('failed');
        expect(fake.shown('showErrorMessage')).toEqual([
            expect.stringContaining('quarto render が失敗しました（終了コード 1）'),
            'quarto を起動できません。'
        ]);
    });

    it('進捗通知のキャンセルで Quarto を止め、完了の通知を出さない', async () => {
        quarto.onRun = () => fake.cancel?.();
        expect(await fake.run('ddqTemplate.pdf', Uri.file(docs))).toBe('cancelled');
        expect(quarto.kill).toHaveBeenCalledTimes(1);
        const progress = fake.calls.find((c) => c.method === 'withProgress');
        expect(progress?.args).toEqual([expect.objectContaining({ title: 'PDF を作成: docs', cancellable: true })]);
        await new Promise((r) => setTimeout(r, 20));
        expect(fake.shown('showInformationMessage')).toEqual([]);
    });

    it('Quarto が無ければ走らせず、設定を開ける', async () => {
        quarto.available = false;
        fake.answer('showErrorMessage', '設定でパスを指定');

        expect(await fake.run('ddqTemplate.pdf', Uri.file(docs))).toBe('no-quarto');

        expect(quarto.calls).toEqual([]);
        expect(mermaid.calls).toEqual([]);
        await vi.waitFor(() =>
            expect(executed('workbench.action.openSettings')).toEqual([['ddqTemplate.quartoPath']])
        );
    });

    it('同じ執筆フォルダで実行中なら受け付けない', async () => {
        const release = tryLock(docs);
        try {
            expect(await fake.run('ddqTemplate.pdf', Uri.file(docs))).toBe('busy');
            expect(fake.shown('showInformationMessage')).toEqual([expect.stringContaining('docs では処理を実行中です')]);
            expect(quarto.calls).toEqual([]);
        } finally {
            release?.();
        }
    });

    it('執筆フォルダが決まらなければ選ばせる（無ければ理由を出す）', async () => {
        const other = writingFolder(path.join(tmp(), 'docs-b'));
        fake.answer('showQuickPick', other);
        expect(await fake.run('ddqTemplate.html')).toBe('ok');
        expect(fake.calls.find((c) => c.method === 'showQuickPick')?.args[0]).toEqual([docs, other].sort());
        expect(quarto.calls.map((c) => c.cwd)).toEqual([other]);

        fake.found = [];
        expect(await fake.run('ddqTemplate.html')).toBe('no-folder');
        expect(fake.shown('showErrorMessage')).toEqual([expect.stringContaining('執筆フォルダ')]);
    });
});

describe('機構の版（発行は止めない。U2）', () => {
    let docs: string;
    beforeEach(() => {
        docs = writingFolder(path.join(tmp(), 'docs'));
    });

    it('機構が古ければ知らせて発行を続け、「機構を更新」は発行が終わってから当てる', async () => {
        setVersion(docs, '0.0.1');
        write(path.join(docs, 'diagrams', 'mmd-0123456789abcdef.svg'), '<svg/>');
        fake.answer('showWarningMessage', '機構を更新');

        expect(await fake.run('ddqTemplate.pdf', Uri.file(docs))).toBe('ok');

        expect(quarto.calls).toHaveLength(1);
        expect(fake.calls.find((c) => c.method === 'showWarningMessage')?.args).toEqual([
            expect.stringContaining(`docs の機構は 0.0.1、拡張は ${version} です（このまま発行します）`),
            '機構を更新'
        ]);
        await vi.waitFor(() => expect(checkMechanism(docs, templateDir).kind).toBe('current'));
        // 版が変わったので図のキャッシュを捨てる
        expect(fs.existsSync(path.join(docs, 'diagrams', 'mmd-0123456789abcdef.svg'))).toBe(false);
        await vi.waitFor(() =>
            expect(fake.shown('showInformationMessage')).toContainEqual(
                expect.stringContaining(`docs の機構を 0.0.1 → ${version} にしました（図のキャッシュ 1 個を消しました`)
            )
        );
    });

    it('手で直された機構・比べられない版も知らせるだけで発行する', async () => {
        write(path.join(docs, EXTENSION_DIR, 'lib.typ'), '// 手で直した');
        expect(await fake.run('ddqTemplate.pdf', Uri.file(docs))).toBe('ok');
        setVersion(docs, 'abc');
        expect(await fake.run('ddqTemplate.pdf', Uri.file(docs))).toBe('ok');
        expect(quarto.calls).toHaveLength(2);
        expect(fake.shown('showWarningMessage')).toEqual([
            expect.stringContaining('手で直された可能性があります'),
            expect.stringContaining('の機構の版（abc）を拡張の版')
        ]);
    });

    it('機構の方が新しければ拡張の更新を勧め（「機構を更新」は出さない）、発行は続ける', async () => {
        setVersion(docs, '99.0.0');
        expect(await fake.run('ddqTemplate.pdf', Uri.file(docs))).toBe('ok');
        expect(fake.calls.find((c) => c.method === 'showWarningMessage')?.args).toEqual([
            expect.stringContaining('新しい版のテンプレート（99.0.0）')
        ]);
    });

    it('旧 CLI 版の機構では発行できないので、更新してから続けるか聞く（押さなければ何もしない）', async () => {
        setVersion(docs, '4.0.0-beta3');
        write(path.join(docs, EXTENSION_DIR, 'design-doc.lua'), "local DDQ = os.getenv('DDQ_BIN')\n");

        expect(await fake.run('ddqTemplate.html', Uri.file(docs))).toBe('mismatch');
        expect(quarto.calls).toEqual([]);
        expect(fake.calls.find((c) => c.method === 'showWarningMessage')?.args).toEqual([
            expect.stringContaining('ddq コマンド用の旧版'),
            '機構を更新して続ける'
        ]);

        fake.answer('showWarningMessage', '機構を更新して続ける');
        expect(await fake.run('ddqTemplate.html', Uri.file(docs))).toBe('ok');
        expect(checkMechanism(docs, templateDir).kind).toBe('current');
        expect(quarto.calls).toHaveLength(1);
    });

    it('機構が無ければ、置いてから続けるか聞く', async () => {
        fs.rmSync(path.join(docs, EXTENSION_DIR), { recursive: true });
        fake.answer('showWarningMessage', '機構を更新して続ける');
        expect(await fake.run('ddqTemplate.pdf', Uri.file(docs))).toBe('ok');
        expect(fake.shown('showWarningMessage')).toEqual([expect.stringContaining('機構（_extensions/ddq/）がありません')]);
        expect(checkMechanism(docs, templateDir).kind).toBe('current');
    });
});

describe('機構を更新（コマンド）', () => {
    let docs: string;
    beforeEach(() => {
        docs = writingFolder(path.join(tmp(), 'docs'));
    });

    it('古い機構を同梱の版にし、コミットを促す。最新ならそう言うだけ', async () => {
        setVersion(docs, '0.0.1');
        expect(await fake.run('ddqTemplate.update', Uri.file(docs))).toBe('ok');
        expect(checkMechanism(docs, templateDir).kind).toBe('current');
        expect(await fake.run('ddqTemplate.update', Uri.file(docs))).toBe('ok');
        expect(fake.shown('showInformationMessage')).toEqual([
            expect.stringMatching(/0\.0\.1 → .*コミットしてください/),
            `docs の機構は最新です（${version}）。`
        ]);
    });

    it.each([true, false])('拡張より新しい機構は古い版に戻さない（フィルタあり: %s）', async (hasFilter) => {
        setVersion(docs, '99.0.0');
        if (!hasFilter) fs.unlinkSync(path.join(docs, EXTENSION_DIR, 'design-doc.lua'));
        expect(await fake.run('ddqTemplate.update', Uri.file(docs))).toBe('mismatch');
        expect(fake.shown('showWarningMessage')).toEqual([expect.stringContaining('戻しません')]);
        expect(fs.readFileSync(path.join(docs, EXTENSION_DIR, '_extension.yml'), 'utf8')).toContain('99.0.0');
    });
});

describe('図を変換', () => {
    let docs: string;
    beforeEach(() => {
        docs = writingFolder(path.join(tmp(), 'docs'));
    });

    it('Quarto を使わないので、Quarto が無くても走る', async () => {
        quarto.available = false;
        mermaid.staticResult = { rendered: [path.join(docs, 'diagrams', 'a.mmd')], failed: [], cancelled: false, caches: 0 };
        expect(await fake.run('ddqTemplate.diagrams', Uri.file(docs))).toBe('ok');
        expect(mermaid.staticCalls).toEqual([docs]);
        await vi.waitFor(() => expect(fake.shown('showInformationMessage')).toEqual(['docs: 図を変換が終わりました。']));
    });

    it('変換する図が無ければ、終わったとだけ言わずに警告を見せる', async () => {
        mermaid.staticResult = { rendered: [], failed: [], cancelled: false, caches: 3 };
        fake.answer('showWarningMessage', '出力を表示');

        expect(await fake.run('ddqTemplate.diagrams', Uri.file(docs))).toBe('ok');

        await vi.waitFor(() => expect(fake.outputShown).toBe(1));
        expect(fake.shown('showWarningMessage')).toEqual([expect.stringContaining('docs: 変換する図がありません')]);
        expect(fake.shown('showInformationMessage')).toEqual([]);
    });

    it('描けない図があれば失敗にする', async () => {
        mermaid.staticResult = {
            rendered: [],
            failed: [{ input: path.join(docs, 'diagrams', 'bad.mmd'), error: 'Parse error' }],
            cancelled: false,
            caches: 0
        };
        expect(await fake.run('ddqTemplate.diagrams', Uri.file(docs))).toBe('failed');
        expect(fake.shown('showErrorMessage')).toEqual(['1 個の図を変換できませんでした（bad.mmd: Parse error）。']);
    });
});
