/** 利用マニュアル 15 章の早見表（記法の部分）を、記法の一覧（items.ts）から作る。 */

import { CATEGORIES, SYNTAX_ITEMS } from './items';

export function cheatsheet(): string {
  const sections = CATEGORIES.map(({ id, name }) => {
    const rows = SYNTAX_ITEMS.filter((item) => item.category === id).flatMap((item) =>
      item.cheat.map((row) => `| ${row.want ?? item.title} | ${row.syntax} | ${row.chapter ?? item.chapter}章 |`)
    );
    return [
      `## ${name}`,
      '',
      `::: {.tbl caption="${name}の記法" label="tbl-cs-${id}" tbl-colwidths="[34,46,20]"}`,
      '| やりたいこと | 記法 | 参照 |',
      '|---|---|---|',
      ...rows,
      ':::',
      ''
    ].join('\n');
  });
  return [
    '<!-- 生成物。手で直さない。src/syntaxHelp/items.ts を直して `npm run cheatsheet` で作り直す -->',
    '',
    ...sections
  ].join('\n');
}
