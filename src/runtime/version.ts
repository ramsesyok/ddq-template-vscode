/**
 * 版の比較（機構の版と拡張の版。mechanism.ts の checkMechanism）。
 */

/**
 * 出荷した版名の形（`3.1.0`・`3.0.0-pre4`。数字の桁は `2.4` のように短くてもよい）を読む。
 * それ以外（`abc`・`-rc1`・番号の無い `-pre`）は undefined（EXT-01）。
 */
export function parseVersion(v: string): { numbers: number[]; pre?: number } | undefined {
    const m = /^(\d+(?:\.\d+)*)(?:-pre(\d+))?$/.exec(v.trim());
    if (!m) return undefined;
    return { numbers: m[1].split('.').map(Number), pre: m[2] === undefined ? undefined : Number(m[2]) };
}

/**
 * 版を比べる（a の方が古ければ -1、新しければ 1、同じなら 0）。数字は桁ごとに数として比べ、
 * 足りない桁は 0（`2.4` = `2.4.0`）。数字が同じなら `-preN` は N の順で、正式版より前
 * （pre1 < pre4 < pre10 < 正式版）。どちらかが版の形でなければ undefined。
 */
export function compareVersions(a: string, b: string): number | undefined {
    const x = parseVersion(a);
    const y = parseVersion(b);
    if (!x || !y) return undefined;
    for (let i = 0; i < Math.max(x.numbers.length, y.numbers.length); i += 1) {
        const d = (x.numbers[i] ?? 0) - (y.numbers[i] ?? 0);
        if (d !== 0) return d < 0 ? -1 : 1;
    }
    // 正式版は同じ数字のどの pre よりも新しい
    const px = x.pre ?? Number.POSITIVE_INFINITY;
    const py = y.pre ?? Number.POSITIVE_INFINITY;
    return px === py ? 0 : px < py ? -1 : 1;
}
