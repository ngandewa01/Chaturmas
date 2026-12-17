import { assembleSource, type BookFile } from './assemble';
import type { BookSource, SourceChapter } from './bookSource';
import book from '../../content/book/book.json';
import frontMatter from '../../content/book/chapters/main.fm.json';

/**
 * The real book source assembled from content/book. Each chapter file is imported here by name (add a line for each new
 * chapter). Throws if the files disagree, so a broken source never reaches the reader.
 */
export function loadRealSource(): BookSource {
  const { source, issues } = assembleSource(book as unknown as BookFile, [frontMatter as unknown as SourceChapter]);
  if (!source) throw new Error(`content/book is inconsistent: ${issues.map((i) => i.message).join('; ')}`);
  return source;
}
