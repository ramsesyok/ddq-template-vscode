import * as fs from 'node:fs';
import * as path from 'node:path';

import { describe, expect, it } from 'vitest';

/**
 * 版の付け方（DEVELOPMENT.md「版」）。
 *
 * - 拡張の版（package.json）とテンプレートの版（template/VERSION）は同じ値にする。テンプレートの版は
 *   執筆フォルダの `_extensions/ddq/_extension.yml` と図のキャッシュのキーに入り、拡張はこれと自分の版を比べる
 * - Marketplace は数字 3 つの `major.minor.patch` しか受け付けない（`-beta3` のような接尾辞は不可）。
 *   プレリリースは `vsce publish --pre-release` で出し、minor を奇数にする（VSCode の推奨）
 *
 * 旧構成では ddq-release が照合していた。それが無くなったので、ここで照合する。
 */

const root = path.resolve(__dirname, '..');
const packageVersion = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8')).version as string;
const templateVersion = fs.readFileSync(path.join(root, 'template', 'VERSION'), 'utf8').trim();
const lockVersion = JSON.parse(fs.readFileSync(path.join(root, 'package-lock.json'), 'utf8')).version as string;

describe('版', () => {
    it('Marketplace が受け付ける major.minor.patch の形', () => {
        expect(packageVersion).toMatch(/^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/);
    });

    it('テンプレートの版と同じ', () => {
        expect(templateVersion).toBe(packageVersion);
    });

    it('package-lock.json と同じ（npm version で上げ忘れていない）', () => {
        expect(lockVersion).toBe(packageVersion);
    });
});
