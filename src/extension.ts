/**
 * DDQ Template — design-doc-quarto-template（ddq）の VSCode 拡張（docs/pure-extension-study.md）。
 *
 * 設計書リポジトリの作成・執筆フォルダの追加・機構の更新・発行（PDF / HTML / 図を変換）と、
 * 表エディタ（旧 ddq-table-editor）・記法ヘルプ・独自記法の補完を持つ。ddq コマンドは使わない。
 * 機能ごとの登録はそれぞれのファイルに置き、ここは束ねるだけにする。
 */

import * as vscode from 'vscode';

import { activateAdd } from './add';
import { activateBuild } from './build';
import { activateCompletion } from './completion/activateCompletion';
import { activateInit } from './init';
import { warnLegacyExtensions } from './legacy';
import { activateMermaid } from './mermaid/render';
import { activateLaunch, deactivateLaunch } from './runtime/launch';
import { activateSyntaxHelp } from './syntaxHelp/activateSyntaxHelp';
import { activateTableEditor, deactivateTableEditor } from './tableEditor/activateTableEditor';
import { activateWebviewProbe } from './webviewHtml';

export function activate(context: vscode.ExtensionContext) {
    activateLaunch(context);
    activateBuild(context);
    activateInit(context);
    activateAdd(context);
    activateTableEditor(context);
    activateSyntaxHelp(context);
    activateCompletion(context);
    activateWebviewProbe(context);
    activateMermaid(context);
    warnLegacyExtensions();
}

export function deactivate() {
    // 起動中の quarto を孫ごと止める
    deactivateLaunch();
    deactivateTableEditor();
}
