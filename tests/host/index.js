/**
 * 実拡張ホストでの検証（vitest では届かない部分）。
 *
 *   node tests/host/run.mjs
 *
 * VSCode を `--extensionDevelopmentPath` / `--extensionTestsPath` で起動し、この `run()` が
 * 本物の VSCode API の上で走る。見るもの:
 *   1. 表エディタのパネルが開き、画面が起動する（バンドル・CSP・資産の範囲）
 *      `:::` の補完が、言語 ID によらず執筆フォルダの原稿にだけ出る
 *   2. 記法ヘルプのパネルが開き、画面が起動する
 *   3. mermaid を Webview で描いてキャッシュに書く
 *   4. 設計書リポジトリの作成・執筆フォルダの追加
 *   5. 発行（機構の更新 → HTML・PDF（既定と差し替えたページ様式）・図を変換。Quarto があるときだけ）
 */
const assert = require('node:assert');
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const vscode = require('vscode');

const log = [];

function say(what) {
    log.push(`OK   ${what}`);
}

/**
 * その画面の Webview から ready が n 回届くまで待つ（EXT-04）。届けば、バンドルが資産の範囲
 * （localResourceRoots）と CSP の中で読み込めてスクリプトが動き、メッセージが拡張まで届いている。
 * 最長 60 秒待つ。release.yml は日本語の書体を入れる処理と重ねて走らせるので、起動直後の画面は 20 秒では間に合わないことがある。
 */
async function readied(view, n) {
    let seen;
    for (let i = 0; i < 300; i++) {
        seen = await vscode.commands.executeCommand('ddqTemplate.internal.webviewReadies');
        if (seen[view] >= n) return;
        await new Promise((r) => setTimeout(r, 200));
    }
    assert.fail(`${view} の画面が 60 秒待っても起動しない（ready が ${n} 回届かない: ${JSON.stringify(seen)}）`);
}

async function run() {
    const docs = process.env.DOCS_DIR || path.join(vscode.workspace.workspaceFolders[0].uri.fsPath, 'docs');

    // 表エディタは開いている qmd の表を編集する
    await vscode.window.showTextDocument(vscode.Uri.file(path.join(docs, 'index.qmd')));

    // 表エディタ（旧 ddq-table-editor）
    const tableTabs = () =>
        vscode.window.tabGroups.all
            .flatMap((g) => g.tabs)
            .filter((t) => t.input instanceof vscode.TabInputWebview && /DDQ 表エディタ/.test(t.label));
    // パネルが開くまで待つ（固定の待ち時間だと、ほかの処理と重なった遅いランナーで間に合わない）
    const waitTableTab = async () => {
        for (let i = 0; i < 100 && tableTabs().length === 0; i++) {
            await new Promise((r) => setTimeout(r, 200));
        }
        return tableTabs();
    };
    await vscode.commands.executeCommand('ddqTemplate.openTableEditor');
    const [tableTab] = await waitTableTab();
    assert.ok(tableTab, '表エディタのパネルが開いていない（20 秒待った）');
    say(`表エディタのパネルが開く（${tableTab.label}）`);
    await readied('tableEditor', 1);
    say('表エディタの画面が起動し、拡張へ ready が届く（バンドル・CSP・資産の範囲）');
    // もう一度開いてもパネルは増えない（1 枚を使い回す）。閉じてから開き直せる（EXT-03）
    await vscode.commands.executeCommand('ddqTemplate.openTableEditor');
    await new Promise((r) => setTimeout(r, 1000));
    assert.strictEqual(tableTabs().length, 1, '表エディタのパネルが増えた');
    say('表エディタをもう一度開いてもパネルは 1 枚のまま');
    await vscode.window.tabGroups.close(tableTabs());
    await new Promise((r) => setTimeout(r, 500));
    await vscode.commands.executeCommand('ddqTemplate.openTableEditor');
    assert.strictEqual((await waitTableTab()).length, 1, '閉じた表エディタを開き直せない');
    await readied('tableEditor', 2);
    say('表エディタを閉じてから開き直せる（開き直した画面も起動する）');
    await vscode.window.tabGroups.close(tableTabs());

    // 記法ヘルプ
    await vscode.commands.executeCommand('ddqTemplate.openSyntaxHelp');
    await readied('syntaxHelp', 1);
    say('記法ヘルプの画面が起動し、拡張へ ready が届く（バンドル・CSP・資産の範囲）');
    await vscode.window.tabGroups.close(
        vscode.window.tabGroups.all
            .flatMap((g) => g.tabs)
            .filter((t) => t.input instanceof vscode.TabInputWebview && /DDQ 記法ヘルプ/.test(t.label))
    );

    // 旧拡張の ID と、外した改訂履歴・ラベルのコマンドは残っていない
    const commands = await vscode.commands.getCommands(true);
    const stale = commands.filter((c) => /^ddq(Revision|TableEditor)\.|^ddqTemplate\.(tags|newRevision)$/.test(c));
    assert.deepStrictEqual(stale, [], `外したコマンドが残っている: ${stale}`);
    say('旧 ID（ddqRevision.* / ddqTableEditor.*）と改訂履歴・ラベルのコマンドは登録されない');

    await completion(docs);

    await mermaid();

    // 作成・追加（拡張だけで行う。Quarto は要らない）
    await init();

    // 発行。Quarto が要るので、無ければ飛ばす
    if (hasQuarto()) {
        await build(docs);
    } else {
        log.push('--   発行（pdf / html / diagrams）は Quarto が要るので飛ばした');
    }

    fs.writeFileSync(path.join(process.env.HOST_OUT, 'host-result.txt'), log.join('\n'), 'utf8');
}

/** `:::` の後の補完（src/completion/）。登録（拡張子・言語 ID）と執筆フォルダの判定を本物の API で見る。 */
async function completion(docs) {
    const outside = path.join(process.env.HOST_OUT, 'outside');
    fs.mkdirSync(outside, { recursive: true });
    const labels = async (dir, name, text) => {
        const file = path.join(dir, name);
        fs.writeFileSync(file, text);
        const document = await vscode.workspace.openTextDocument(vscode.Uri.file(file));
        const list = await vscode.commands.executeCommand(
            'vscode.executeCompletionItemProvider',
            document.uri,
            new vscode.Position(0, text.length),
            ':'
        );
        fs.rmSync(file);
        return list.items.map((i) => i.label.label ?? i.label).filter((l) => /^\.(tbl|ipo|landscape)/.test(l));
    };
    const all = ['.tbl', '.tbl .unnumbered', '.ipo', '.landscape'];
    assert.deepStrictEqual(await labels(docs, 'completion.qmd', ':::'), all, '.qmd の ::: で補完が出ない');
    assert.deepStrictEqual(await labels(docs, 'completion.md', ':::'), all, '.md の ::: で補完が出ない');
    assert.deepStrictEqual(await labels(outside, 'completion.md', ':::'), [], '執筆フォルダの外で補完が出た');
    say('::: の後に独自記法の補完が出る（執筆フォルダの .qmd / .md だけ）');
}

/**
 * mermaid を Webview で描き、キャッシュ diagrams/mmd-<キー>.svg に書く（docs/pure-extension-study.md §5）。
 * 単体テスト（src/mermaid/plan.test.ts）では見られない、Webview の中で mermaid.min.js が CSP と
 * 資産の範囲の中で動き、SVG が拡張まで届くことを見る。
 */
async function mermaid() {
    const repo = path.resolve(__dirname, '../..');
    const folder = path.join(process.env.HOST_OUT, 'mermaid');
    const ext = path.join(folder, '_extensions', 'ddq');
    fs.mkdirSync(path.join(folder, 'chapters'), { recursive: true });
    fs.mkdirSync(ext, { recursive: true });
    fs.writeFileSync(path.join(ext, '_extension.yml'), 'title: DDQ\nversion: "0.0.0-host"\n');
    fs.copyFileSync(path.join(repo, 'template', 'mermaid-config.json'), path.join(ext, 'mermaid-config.json'));
    fs.writeFileSync(
        path.join(folder, 'index.qmd'),
        '# 図\n\n```mermaid\nflowchart LR\n  A[受注] --> B[出荷]\n```\n\n```mermaid\nsequenceDiagram\n  利用者->>システム: 受注\n```\n'
    );
    // 同じ図は 1 回だけ描く。書けない図は描けなかった図として返る（ほかの図は描く）
    fs.writeFileSync(
        path.join(folder, 'chapters', 'a.qmd'),
        '```mermaid\nflowchart LR\n  A[受注] --> B[出荷]\n```\n\n```mermaid\nこれは図ではない\n```\n'
    );

    const first = await vscode.commands.executeCommand('ddqTemplate.internal.renderMermaid', folder);
    assert.strictEqual(first.total, 3, JSON.stringify(first));
    assert.strictEqual(first.rendered.length, 2, JSON.stringify(first));
    assert.strictEqual(first.failed.length, 1, JSON.stringify(first));
    for (const job of first.rendered) {
        const svg = fs.readFileSync(job.svg, 'utf8');
        const [head, body] = [svg.split('\n', 1)[0], svg.slice(svg.indexOf('\n') + 1)];
        assert.match(head, /^<!-- ddq 0\.0\.0-host engine=webview mermaid=\d+\.\d+\.\d+ vscode=\S+ -->$/, head);
        assert.ok(body.startsWith('<svg'), body.slice(0, 80));
        assert.ok(path.basename(job.svg) === `mmd-${job.key}.svg`, job.svg);
        // PDF（Typst）で文字が消えないよう HTML ラベル（foreignObject）を使わない（mermaid-config.json の htmlLabels: false）
        assert.ok(!body.includes('foreignObject'), `foreignObject がある: ${job.code}`);
    }
    assert.ok(!fs.existsSync(first.failed[0].job.svg), '描けなかった図のキャッシュが残っている');
    say('mermaid を Webview で描いてキャッシュに書く（同じ図は 1 回、描けない図は失敗として返す）');

    const second = await vscode.commands.executeCommand('ddqTemplate.internal.renderMermaid', folder);
    assert.strictEqual(second.fresh, 2, JSON.stringify(second));
    assert.strictEqual(second.rendered.length, 0, JSON.stringify(second));
    say('いまの環境で描いたキャッシュは描き直さない');
}

function hasQuarto() {
    try {
        execFileSync('quarto', ['--version'], { encoding: 'utf8', windowsHide: true });
        return true;
    } catch {
        return false;
    }
}

/** 既定のページ様式に、利用マニュアル（4 章「PDF のページ様式」）の外枠の例を足したもの */
function framedStyle() {
    const read = (file) => fs.readFileSync(path.resolve(__dirname, '../..', file), 'utf8').replace(/\r\n/g, '\n');
    const example = /```typst\n([\s\S]*?)```/.exec(read('docs/manual/chapters/04-authoring-doc/02-newdoc.qmd'))?.[1];
    assert.ok(example, 'マニュアルに外枠の例が無い');
    const head = example.slice(0, example.indexOf('\n') + 1);
    const plain = read('template/page-style-plain.typ');
    assert.ok(plain.includes(head), `既定の様式に、例の 1 行目が無い: ${head}`);
    return plain.replace(head, () => example);
}

/**
 * 発行（docs/pure-extension-study.md §4）。通知のボタンは押せないので内部コマンドで同じ処理を通す。
 *   1. 機構の無い執筆フォルダの html は、更新を聞く場面で止まり「mismatch」になる
 *   2. 機構を更新すると置かれ、そのあと html（図を Webview で描いて quarto render）が通る
 *   3. 同じ執筆フォルダの 2 本目は受け付けない
 */
async function build(docs) {
    const run = (kind) => vscode.commands.executeCommand('ddqTemplate.internal.build', kind, docs);

    assert.strictEqual(await run('html'), 'mismatch', '機構の無いフォルダの html が mismatch にならない');
    say('機構の無い執筆フォルダでは発行せずに止まる');

    assert.strictEqual(await run('update'), 'ok', '機構の更新が通らない');
    assert.ok(fs.existsSync(path.join(docs, '_extensions/ddq/design-doc.lua')), '更新で機構ファイルが置かれていない');
    say('機構を更新すると機構ファイルが置かれる');

    const invalidDiagram = '\n```mermaid\nこれは図ではない\n```\n';
    fs.writeFileSync(path.join(docs, 'draft.qmd'), invalidDiagram);
    const first = run('html');
    const second = await run('diagrams');
    assert.strictEqual(second, 'busy', `実行中の 2 本目が受け付けられた: ${second}`);
    const html = await first;
    assert.strictEqual(html, 'ok', `html が通らない: ${html}`);
    const frontPage = fs.readFileSync(path.join(docs, '_book', 'index.html'), 'utf8');
    assert.match(frontPage, /<math\b/, '数式が MathML になっていない');
    assert.doesNotMatch(frontPage, /<script\b[^>]*\ssrc=["'](?:https?:)?\/\//i, 'HTML に外部スクリプトがある');
    say('html が通り（図を描いて quarto render）、実行中の同じ執筆フォルダの 2 本目は受け付けない');

    // PDF は右クリックと同じコマンドで、章のフォルダから執筆フォルダを決めて作る
    // （完了の通知のボタンは押せないので、通知は出たまま残る。ボタンの先は dialogs.test.ts）
    const pdf = path.join(docs, 'design-doc.pdf');
    fs.rmSync(pdf, { force: true });
    const chapter = path.join(docs, 'chapters');
    const outcome = await vscode.commands.executeCommand('ddqTemplate.pdf', vscode.Uri.file(chapter));
    assert.strictEqual(outcome, 'ok', `pdf が通らない: ${outcome}`);
    assert.ok(fs.readFileSync(pdf).subarray(0, 5).toString() === '%PDF-', 'design-doc.pdf ができていない');
    say('pdf が通る（章のフォルダの右クリックと同じコマンドで、執筆フォルダの design-doc.pdf ができる）');

    say('発行対象外の草稿に不正な図があっても PDF と HTML ができる');

    // 同じ草稿を章に取り込むと、その図は両方の発行に必要になる。
    const index = path.join(docs, 'index.qmd');
    const introduction = fs.readFileSync(index, 'utf8');
    fs.appendFileSync(index, '\n{{< include draft.qmd >}}\n');
    try {
        for (const kind of ['pdf', 'html']) {
            assert.strictEqual(await run(kind), 'failed', `本文に取り込んだ不正な図で ${kind} が通った`);
        }
    } finally {
        fs.writeFileSync(index, introduction);
    }
    say('発行対象に取り込んだ不正な図では PDF・HTML ともに止まる');

    // ページ様式の差し替え: 利用マニュアルの手順どおり、既定の様式に外枠の例を足したものを `_` を含むパスに置き、
    // 横ページと IPO 図を含めて作る（パスが Typst のエスケープで壊れないこと・載せている例が動くこと）
    const yml = path.join(docs, '_quarto.yml');
    const manuscript = path.join(chapter, '01-overview', 'index.qmd');
    const originals = [yml, manuscript].map((file) => [file, fs.readFileSync(file, 'utf8')]);
    fs.appendFileSync(manuscript, [
        '', '::: {.landscape}', '横向きの本文。', ':::', '',
        '::: {.ipo module="受付" caption="受付処理"}', '## 受付', '', '### 入力', '', '- 申込', '',
        '### 処理', '', '申込を確かめる。', '', '### 出力', '', '- 受付番号', ':::', ''
    ].join('\n'));
    try {
        const style = path.join(docs, 'page_styles', 'page_frame.typ');
        fs.mkdirSync(path.dirname(style), { recursive: true });
        fs.writeFileSync(style, framedStyle());
        fs.writeFileSync(yml, `${originals[0][1]}\nddq:\n  page-style: page_styles/page_frame.typ\n  doc-number: SD-0001\n`);
        fs.rmSync(pdf, { force: true });
        const styled = await run('pdf');
        assert.strictEqual(styled, 'ok', `外枠を付けたページ様式の pdf が通らない: ${styled}`);
        assert.ok(fs.readFileSync(pdf).subarray(0, 5).toString() === '%PDF-', '外枠を付けたページ様式の design-doc.pdf ができていない');

        // 番号付きリストの記号: 書式が正しければ通り、誤りがあれば Quarto の発行まで止まる
        fs.appendFileSync(manuscript, '\n1. 一段目 {#num-host}\n    1. 二段目\n\n@num-host を見る。\n');
        const withList = (value) => fs.writeFileSync(yml, `${originals[0][1]}\nddq:\n  list-numbering: ${value}\n`);
        withList('["1.", "(1)", "(イ)", "①", "(i)"]');
        assert.strictEqual(await run('pdf'), 'ok', 'ddq.list-numbering を付けた pdf が通らない');
        // リンク・相互参照だけの段落（lib.typ の show link / show ref の回避が無いと Typst が内部エラーで止まる）
        const beforeLinks = fs.readFileSync(manuscript, 'utf8');
        fs.appendFileSync(manuscript, [
            '', '## 参照先 {#sec-host-link}', '', '[リンク](https://example.com)', '', '**[強調したリンク](https://example.com)**', '',
            '@sec-host-link', '', '@eq-host-link', '', '$$ x = 1 $$ {#eq-host-link}', ''
        ].join('\n'));
        assert.strictEqual(await run('pdf'), 'ok', 'リンク・相互参照だけの段落がある pdf が通らない');
        fs.writeFileSync(manuscript, beforeLinks);
        say('リンク・相互参照だけの段落があっても pdf が通る');

        withList('["1.", "(1)", "(イ)"]');
        for (const kind of ['pdf', 'html']) {
            assert.strictEqual(await run(kind), 'failed', `3 つだけの ddq.list-numbering で ${kind} が通った`);
        }
        say('ddq.list-numbering で番号付きリストの記号を変えられ、誤りがあれば PDF・HTML ともに止まる');
    } finally {
        for (const [file, text] of originals) fs.writeFileSync(file, text);
    }
    say('ddq.page-style で差し替えたページ様式（既定の様式に外枠を足したもの。横ページ・IPO 図を含む）でも pdf が通る');

    // 図を変換: diagrams/ に置いた .mmd を同じ名前の .svg にする
    fs.mkdirSync(path.join(docs, 'diagrams'), { recursive: true });
    fs.writeFileSync(path.join(docs, 'diagrams', 'mmd-overview.mmd'), 'flowchart LR\n  A --> B\n');
    assert.strictEqual(await run('diagrams'), 'ok', '終わったあとの diagrams が通らない');
    const svg = fs.readFileSync(path.join(docs, 'diagrams', 'mmd-overview.svg'), 'utf8');
    assert.match(svg, /^<!-- ddq .* engine=webview /, '図を変換の SVG に見出しが無い');
    say('終われば次を受け付ける（図を変換で diagrams/*.mmd が .svg になる）');

    fs.writeFileSync(path.join(docs, 'diagrams', 'mmd-overview.mmd'), 'これは図ではない\n');
    assert.strictEqual(await run('diagrams'), 'failed');
    assert.strictEqual(fs.readFileSync(path.join(docs, 'diagrams', 'mmd-overview.svg'), 'utf8'), svg);
    say('図の変換に失敗しても前回の静的 SVG の内容が残る');
}

/**
 * 執筆フォルダの名前。Windows 版 Quarto は ANSI コードページで表せない名前を扱えないので、
 * 実行環境のコードページで表せる非 ASCII の名前を選ぶ。
 * 手元（CP932）は日本語、CI の runner（en-US、CP1252）は「Übung」、それ以外は ASCII。
 */
function writingFolderName() {
    if (process.platform !== 'win32') return '設計書';
    let acp = '';
    try {
        const out = execFileSync('reg', ['query', 'HKLM\\SYSTEM\\CurrentControlSet\\Control\\Nls\\CodePage', '/v', 'ACP'], {
            encoding: 'utf8'
        });
        acp = (out.match(/ACP\s+REG_SZ\s+(\d+)/) || [])[1] || '';
    } catch {
        /* 読めなければ ASCII にする */
    }
    if (acp === '932' || acp === '65001') return '設計書';
    if (acp === '1252') return 'Übung';
    return 'design';
}

/**
 * 設計書リポジトリの作成（src/init.ts・src/mechanism.ts）。ダイアログは通せないので、
 * 名前を決めたあとの作成処理を内部コマンドで通す。執筆フォルダ名は非 ASCII にする。
 */
async function init() {
    const repo = path.join(process.env.HOST_OUT, 'new-repo');
    const name = writingFolderName();
    const outcome = await vscode.commands.executeCommand('ddqTemplate.internal.init', repo, name);
    assert.strictEqual(outcome, 'ok', `init が通らない（執筆フォルダ名 ${name}）: ${outcome}`);
    for (const f of ['.gitignore', '.vscode/settings.json', '.vscode/extensions.json', `${name}/_quarto.yml`, `${name}/_extensions/ddq/_extension.yml`]) {
        assert.ok(fs.existsSync(path.join(repo, f)), `${f} が無い`);
    }
    assert.ok(
        fs.readFileSync(path.join(repo, '.vscode', 'extensions.json'), 'utf8').includes('quarto.quarto'),
        'extensions.json に quarto.quarto が無い'
    );
    say(`設計書リポジトリを作れる（執筆フォルダ名「${name}」、.vscode/extensions.json に quarto.quarto）`);

    // 2 つ目の文書。名前を決めたあとの追加処理を内部コマンドで通す
    const second = path.join(repo, `${name}2`);
    const added = await vscode.commands.executeCommand('ddqTemplate.internal.add', second);
    assert.strictEqual(added, 'ok', `add が通らない: ${added}`);
    for (const f of ['_quarto.yml', '_extensions/ddq/_extension.yml', '_extensions/ddq/design-doc.lua']) {
        assert.ok(fs.existsSync(path.join(second, f)), `${name}2/${f} が無い`);
    }
    // 既存の文書には足さない
    const again = await vscode.commands.executeCommand('ddqTemplate.internal.add', second);
    assert.strictEqual(again, 'failed', `既存の文書に足せてしまう: ${again}`);
    say('執筆フォルダを追加できる（既存の文書には足さない）');
}

module.exports.run = () =>
    run().catch((e) => {
        try {
            fs.writeFileSync(
                path.join(process.env.HOST_OUT, 'host-result.txt'),
                `${log.join('\n')}\nNG   ${(e && e.stack) || e}`,
                'utf8'
            );
        } catch {
            /* ignore */
        }
        throw e;
    });
