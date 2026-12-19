import * as path from 'node:path';

import { describe, expect, it, vi } from 'vitest';

vi.mock('vscode', () => ({}));

import { bookIndex } from './build';

describe('bookIndex', () => {
    it('成果物のうち、いちばん浅い index.html を本の入口とする', () => {
        const book = path.resolve('docs', '_book');
        const outputs = [
            path.join(book, 'chapters', '01', 'index.html'),
            path.join(book, 'index.html'),
            path.join(book, 'search.json')
        ];
        expect(bookIndex(outputs)).toBe(path.join(book, 'index.html'));
    });

    it('index.html が無ければ undefined', () => {
        expect(bookIndex([path.resolve('docs', 'design-doc.pdf')])).toBeUndefined();
    });
});
