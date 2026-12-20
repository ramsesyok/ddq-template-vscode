import { randomUUID } from 'node:crypto';
import * as fs from 'node:fs';

/** 同じフォルダに書き終えてから置き換え、失敗時は元のファイルを残す。 */
export function replaceFile(dest: string, body: string): void {
    const tmp = `${dest}.${randomUUID()}.tmp`;
    try {
        fs.writeFileSync(tmp, body, 'utf8');
        fs.renameSync(tmp, dest);
    } finally {
        fs.rmSync(tmp, { force: true });
    }
}
