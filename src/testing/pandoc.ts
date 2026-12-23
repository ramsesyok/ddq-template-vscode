import { execFileSync } from 'node:child_process';

/**
 * 本物の pandoc に通すテストが使う pandoc を探す（vitest 用。拡張には入らない）。
 *
 * pandoc が無い環境では undefined を返し、テストはスキップする（オフライン開発環境で `npm test` が落ちないように）。
 * CI では pandoc を入れたうえで REQUIRE_PANDOC=1 を渡す。見つからないのに黙ってスキップすると、
 * 検査が素通りしていることに気づけないため、そのときは失敗させる。
 */
export function findPandoc(): string | undefined {
  // PANDOC が明示されていればそれだけを使う（別の pandoc を黙って拾わないため）
  const candidates = process.env.PANDOC
    ? [process.env.PANDOC]
    : ['pandoc', 'C:/Program Files/Quarto/bin/tools/pandoc.exe'];

  for (const candidate of candidates) {
    try {
      execFileSync(candidate, ['--version'], { stdio: 'ignore' });
      return candidate;
    } catch {
      // 次の候補へ
    }
  }
  if (process.env.REQUIRE_PANDOC) {
    throw new Error(
      'REQUIRE_PANDOC が指定されていますが pandoc が見つかりません。' +
        'CI の pandoc インストール手順を確認してください。'
    );
  }
  return undefined;
}
