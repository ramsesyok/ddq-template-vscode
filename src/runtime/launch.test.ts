/**
 * 起動口（launch.ts）。VSCode は差し替え、本物の子プロセス（node）を走らせて、
 * 拡張の終了（deactivate）で子プロセスが止まり、以後は出力・通知を出さないことを見る。
 */

import * as path from 'node:path';

import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('vscode', () => import('../testing/fakeVscode'));

import { extensionContext, fake } from '../testing/fakeVscode';
import { activateLaunch, deactivateLaunch, isClosing, showError, templateDir } from './launch';
import { liveCount, runStreaming } from './run';

beforeEach(() => {
    fake.reset();
    activateLaunch(extensionContext() as never);
});

describe('起動口', () => {
    it('同梱のテンプレートは拡張の template/', () => {
        expect(templateDir()).toBe(path.resolve(__dirname, '..', '..', 'template'));
    });

    it('失敗の通知の「出力を表示」で出力を開く', async () => {
        fake.answer('showErrorMessage', '出力を表示');
        await showError('quarto render が失敗しました');
        expect(fake.outputShown).toBe(1);
    });

    it('拡張の終了で子プロセスを止め、以後は通知を出さない', { timeout: 20000 }, async () => {
        let seen = '';
        const pending = runStreaming(process.execPath, ['-e', "console.log('started'); setTimeout(() => {}, 60000)"], {
            onOutput: (t) => (seen += t)
        });
        const end = Date.now() + 10000;
        while (!seen.includes('started')) {
            if (Date.now() > end) throw new Error('起動しません');
            await new Promise((r) => setTimeout(r, 30));
        }
        deactivateLaunch();
        expect(isClosing()).toBe(true);
        expect((await pending).code).not.toBe(0);
        expect(liveCount()).toBe(0);
        await showError('quarto render が失敗しました');
        expect(fake.shown('showErrorMessage')).toEqual([]);
    });
});
