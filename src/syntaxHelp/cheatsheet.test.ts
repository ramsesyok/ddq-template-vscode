import { expect, it } from 'vitest';

import { cheatsheet } from './cheatsheet';

/** 利用マニュアルの早見表が、記法の一覧と食い違っていないこと。直すときは `npm run cheatsheet` */
it('利用マニュアル 15 章の早見表は、記法の一覧から作ったものと同じ', async () => {
  await expect(cheatsheet()).toMatchFileSnapshot('../../docs/manual/chapters/15-cheatsheet/01-syntax.qmd');
});
