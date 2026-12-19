/**
 * リリース CI の書体の検査（scripts/release-assets.mjs check-pdf）。
 *
 * 本書の PDF に lib.typ の本文・等幅の書体が埋め込まれていなければ失敗すること、Typst のように
 * 書体の辞書を Flate で圧縮したストリームに入れていても見つけることを、模擬の PDF で見る。
 */

import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { deflateSync } from 'node:zlib';

import { afterAll, describe, expect, it } from 'vitest';

const script = join(__dirname, '..', 'scripts', 'release-assets.mjs');
const work = mkdtempSync(join(tmpdir(), 'ddq-release-assets-'));
afterAll(() => rmSync(work, { recursive: true, force: true }));

function run(...args: string[]) {
    return spawnSync(process.execPath, [script, ...args], { encoding: 'utf8' });
}

/** 平文の部分と、Flate で圧縮したストリームを 1 つ持つ模擬の PDF */
function pdf(name: string, plain: string, compressed: string): string {
    const body = Buffer.concat([
        Buffer.from(`%PDF-1.7\n1 0 obj << ${plain} >> endobj\n2 0 obj << /Filter /FlateDecode >>\nstream\n`, 'latin1'),
        deflateSync(Buffer.from(compressed, 'latin1')),
        Buffer.from('\nendstream\nendobj\n%%EOF\n', 'latin1')
    ]);
    const p = join(work, name);
    writeFileSync(p, body);
    return p;
}

describe('release-assets.mjs', () => {
    it('fonts は lib.typ の本文と等幅の最初の候補を出す', () => {
        const lib = readFileSync(join(__dirname, '..', 'template', 'lib.typ'), 'utf8');
        const first = (name: string) => new RegExp(`^#let ${name} = \\("([^"]+)"`, 'm').exec(lib)![1];
        const r = run('fonts');
        expect(r.status).toBe(0);
        expect(r.stdout.trim().split(/\r?\n/)).toEqual([first('JP-SANS'), first('MONO')]);
    });

    it('書体が埋め込まれていれば通る（部分埋め込みの接頭辞・圧縮したストリームの中も見る）', () => {
        const ok = pdf('ok.pdf', '/Type /Font /BaseFont /ABCDEF+MeiryoUI', '<< /Type /FontDescriptor /FontName /BIZ-UDGothic >>');
        const r = run('check-pdf', ok);
        expect(r.stderr).toBe('');
        expect(r.status).toBe(0);
    });

    it('書体が別のものに落ちていれば失敗する', () => {
        const fallback = pdf('fallback.pdf', '/Type /Font /BaseFont /ABCDEF+MeiryoUI', '<< /FontName /NotoSansCJKjp-Regular >>');
        const r = run('check-pdf', fallback);
        expect(r.status).toBe(1);
        expect(r.stderr).toContain('BIZ UDGothic');
        expect(r.stderr).not.toContain('Meiryo UI と');
    });

    it('sums はフォルダのファイルの SHA-256 を名前順に書く（SHA256SUMS.txt 自身は入れない）', () => {
        const dir = mkdtempSync(join(work, 'sums-'));
        writeFileSync(join(dir, 'b.txt'), 'b');
        writeFileSync(join(dir, 'a.txt'), 'a');
        writeFileSync(join(dir, 'SHA256SUMS.txt'), 'old');
        expect(run('sums', dir).status).toBe(0);
        expect(readFileSync(join(dir, 'SHA256SUMS.txt'), 'utf8')).toBe(
            'ca978112ca1bbdcafac231b39a23dc4da786eff8147c4e72b9807785afee48bb  a.txt\n' +
                '3e23e8160039594a33894f6564e1b1348bbd7a0088d42c4acb73eeaed59c009d  b.txt\n'
        );
    });
});
