import type { BookSource, Edition, Revision, Rights, SourceChapter } from './bookSource';
import type { Issue } from './validateSource';

/** The book-level file of a source set: everything except the chapters, plus the order the chapters go in. */
export interface BookFile {
  schemaVersion: BookSource['schemaVersion'];
  bookId: string;
  title: string;
  language: 'mr';
  isTestContent: boolean;
  rights: Rights;
  edition?: Edition;
  revision: Revision;
  /** Chapter ids in reading order. The files themselves have no order. */
  chapterOrder: string[];
}

/**
 * Joins a book file and its chapter files (one JSON file per chapter) into one source, checking that the
 * two agree: every listed chapter has a file, every file is listed, and nothing is listed twice.
 */
export function assembleSource(book: BookFile, chapterFiles: SourceChapter[]): { source: BookSource | null; issues: Issue[] } {
  const issues: Issue[] = [];
  const add = (code: string, at: string, message: string) => issues.push({ code, at, message });
  const byId = new Map<string, SourceChapter>();
  for (const c of chapterFiles) {
    if (byId.has(c.id)) add('duplicate-id', c.id, `two chapter files have the id "${c.id}"`);
    byId.set(c.id, c);
  }
  const listed = new Set<string>();
  const ordered: SourceChapter[] = [];
  for (const id of book.chapterOrder) {
    if (listed.has(id)) add('duplicate-id', id, `chapter "${id}" is listed twice in chapterOrder`);
    listed.add(id);
    const file = byId.get(id);
    if (!file) add('invalid-chapter-ref', id, `chapterOrder lists "${id}" but there is no chapter file for it`);
    else ordered.push(file);
  }
  for (const id of byId.keys()) if (!listed.has(id)) add('invalid-chapter-ref', id, `chapter file "${id}" is not in chapterOrder, so it would be left out of the book`);
  if (issues.length > 0) return { source: null, issues };
  const { chapterOrder: _order, ...rest } = book;
  void _order;
  return { source: { ...rest, chapters: ordered }, issues };
}
