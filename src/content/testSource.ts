import type { BookSource } from './bookSource';

/**
 * TEST CONTENT. Artificial, not from the book, not religious text. Three placeholder blocks on three pages,
 * under one placeholder chapter (its heading opens page 1), so the reader and the content pipeline can be exercised end to end.
 * The ids match the page ids the reader and its tests already use. A test source can never be released.
 */
export const TEST_SOURCE: BookSource = {
  schemaVersion: 1,
  bookId: 'main',
  title: 'संपूर्ण चातुर्मास',
  language: 'mr',
  isTestContent: true,
  rights: { status: 'unconfirmed' },
  revision: { number: 1, date: '2026-12-17', note: 'test content only' },
  chapters: [
    {
      id: 'main.c01',
      title: 'विभाग — लवकरच',
      pageStart: { id: 'main.p001', label: '1' }, // the chapter heading opens page 1
      blocks: [
        { id: 'main.b001', kind: 'placeholder' },
        { id: 'main.b002', kind: 'placeholder', pageStart: { id: 'main.p002', label: '2' } },
        { id: 'main.b003', kind: 'placeholder', pageStart: { id: 'main.p003', label: '3' } },
      ],
      sections: [],
    },
  ],
};
