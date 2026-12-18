import { BookFile, assembleSource } from '@/content/assemble';
import { SourceChapter } from '@/content/bookSource';
import { buildPageManifest } from '@/content/buildPages';
import { validateManifest } from '@/content/pageManifest';
import { validateSource } from '@/content/validateSource';

// Node's file system, typed by hand: the project has no Node type definitions and needs none for this one test.
// eslint-disable-next-line @typescript-eslint/no-require-imports
const fs = require('fs') as { existsSync(p: string): boolean; readFileSync(p: string, enc: string): string; readdirSync(p: string): string[] };
const dir = `${process.cwd()}/content/book`;
const bookFile = `${dir}/book.json`;

// Validates the real source files once they exist. Until the rights are confirmed and the first chapter is
// entered there is nothing here, and that is checked too: no stray content may appear without these checks.
describe('content/book source files', () => {
  it('has no source yet, or a source that is valid and builds sound pages', () => {
    if (!fs.existsSync(bookFile)) {
      expect(fs.existsSync(dir)).toBe(false);
      return;
    }
    const book = JSON.parse(fs.readFileSync(bookFile, 'utf8')) as BookFile;
    const chapterDir = `${dir}/chapters`;
    const chapters = fs.readdirSync(chapterDir).filter((f: string) => f.endsWith('.json')).map((f: string) => JSON.parse(fs.readFileSync(`${chapterDir}/${f}`, 'utf8')) as SourceChapter);
    const { source, issues } = assembleSource(book, chapters);
    expect(issues).toEqual([]);
    expect(validateSource(source!)).toEqual([]);
    expect(validateManifest(buildPageManifest(source!))).toEqual([]);
  });
});
