import { CATEGORIES, SYNTAX_ITEMS, type CategoryId, type SyntaxItem } from './items';

const fold = (text: string) => text.normalize('NFKC').toLowerCase();

/** 空白で区切った言葉をすべて含む項目。探しているあいだは分類で絞らない */
export function searchItems(query: string, category: CategoryId | 'all'): SyntaxItem[] {
  const words = fold(query).split(/\s+/).filter(Boolean);
  if (words.length === 0) {
    return SYNTAX_ITEMS.filter((item) => category === 'all' || item.category === category);
  }
  return SYNTAX_ITEMS.filter((item) => {
    const name = CATEGORIES.find((c) => c.id === item.category)!.name;
    const text = fold([item.title, item.source, item.note, item.keywords, name].join('\n'));
    return words.every((word) => text.includes(word));
  });
}
