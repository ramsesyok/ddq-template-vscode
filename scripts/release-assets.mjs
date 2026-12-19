#!/usr/bin/env node
/**
 * リリース CI（.github/workflows/release.yml）の下回り。
 *
 *   node scripts/release-assets.mjs fonts                 … 本書の PDF に要る書体（lib.typ の本文と等幅の最初の候補）を 1 行ずつ出す
 *   node scripts/release-assets.mjs check-pdf <pdf>       … その PDF に上の書体が埋め込まれているかを確かめる（無ければ exit 1）
 *   node scripts/release-assets.mjs sums <フォルダ>        … フォルダのファイルの SHA-256 を SHA256SUMS.txt に書く
 *
 * 書体を確かめるのは、Windows のランナー（英語版）に日本語の書体が無いと、Typst が黙って別の書体に落ち、
 * 本書の紙面が変わるため（旧リポジトリの check_release.py と同じ観点）。
 */
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import zlib from 'node:zlib';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');

/** template/lib.typ の本文（JP-SANS）と等幅（MONO）の最初の候補 */
export function expectedFonts(libTyp = fs.readFileSync(path.join(root, 'template', 'lib.typ'), 'utf8')) {
    return ['JP-SANS', 'MONO'].map((name) => {
        const m = new RegExp(`^#let ${name} = \\("([^"]+)"`, 'm').exec(libTyp);
        if (!m) throw new Error(`template/lib.typ に ${name} が見つかりません`);
        return m[1];
    });
}

/**
 * PDF に埋め込まれた書体の名前（/BaseFont・/FontName。部分埋め込みの接頭辞 `ABCDEF+` は外す）。
 * Typst は書体の辞書を圧縮したオブジェクトストリームに入れることがあるので、Flate のストリームは展開して探す。
 */
export function pdfFonts(data) {
    const texts = [data.toString('latin1')];
    const marker = /stream\r?\n/g;
    let m;
    const raw = texts[0];
    while ((m = marker.exec(raw))) {
        const start = m.index + m[0].length;
        const end = raw.indexOf('endstream', start);
        if (end < 0) break;
        try {
            texts.push(zlib.inflateSync(data.subarray(start, end)).toString('latin1'));
        } catch {
            /* 圧縮していない・別の形式のストリーム */
        }
        marker.lastIndex = end;
    }
    const names = new Set();
    for (const text of texts) {
        for (const f of text.matchAll(/\/(?:BaseFont|FontName)\s*\/([^\s/<>[\]()]+)/g)) {
            names.add(decodeName(f[1]).replace(/^[A-Z]{6}\+/, ''));
        }
    }
    return [...names].sort();
}

/** PDF の名前の #xx を戻す */
function decodeName(name) {
    return name.replace(/#([0-9A-Fa-f]{2})/g, (_, h) => String.fromCharCode(parseInt(h, 16)));
}

/** 比べるときは空白と記号を外し、小文字にする（"Meiryo UI" と "MeiryoUI" を同じに見る） */
const norm = (s) => s.toLowerCase().replace(/[^a-z0-9]/g, '');

/** want の書体のうち、PDF に埋め込まれていないもの */
export function missingFonts(data, want) {
    const have = pdfFonts(data).map(norm);
    return want.filter((w) => !have.some((h) => h.startsWith(norm(w))));
}

function sums(dir) {
    const lines = fs
        .readdirSync(dir)
        .filter((n) => n !== 'SHA256SUMS.txt' && fs.statSync(path.join(dir, n)).isFile())
        .sort()
        .map((n) => `${createHash('sha256').update(fs.readFileSync(path.join(dir, n))).digest('hex')}  ${n}`);
    fs.writeFileSync(path.join(dir, 'SHA256SUMS.txt'), `${lines.join('\n')}\n`);
    console.log(lines.join('\n'));
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
    const [command, arg] = process.argv.slice(2);
    if (command === 'fonts') {
        console.log(expectedFonts().join('\n'));
    } else if (command === 'check-pdf' && arg) {
        const data = fs.readFileSync(arg);
        const want = expectedFonts();
        const missing = missingFonts(data, want);
        if (missing.length > 0) {
            console.error(`${arg} に書体 ${missing.join(' と ')} が埋め込まれていません（埋め込み: ${pdfFonts(data).join(', ')}）`);
            process.exit(1);
        }
        console.log(`${arg} の書体: ${want.join('、')}（埋め込み済み）`);
    } else if (command === 'sums' && arg) {
        sums(arg);
    } else {
        console.error('使い方: release-assets.mjs fonts | check-pdf <pdf> | sums <フォルダ>');
        process.exit(2);
    }
}
