import type { BookManifest, PageBlock, ManifestPage, IndexNode } from './pageManifest';
import { BookSource, FlatBlock, Section, SourceBlock, flattenSource, indexChapterIds, textOf } from './bookSource';
import { Issue, validateForRelease, validateSource } from './validateSource';

/** A short, stable fingerprint of the text and its structure (FNV-1a, 32 bit, hex). Not a security hash. */
export function contentHash(source: BookSource): string {
  let h = 0x811c9dc5;
  const feed = (s: string) => {
    for (let i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 0x01000193) >>> 0;
    }
    h ^= 0x1f; // separator, so "ab"+"c" differs from "a"+"bc"
    h = Math.imul(h, 0x01000193) >>> 0;
  };
  for (const b of flattenSource(source)) {
    feed(b.id);
    feed(b.kind);
    feed(textOf(b));
    feed(b.pageStart?.id ?? '');
  }
  return h.toString(16).padStart(8, '0');
}

export class SourceInvalid extends Error {
  constructor(public issues: Issue[]) {
    super(`source has ${issues.length} problem(s): ${issues.slice(0, 5).map((i) => `${i.code} at ${i.at}`).join('; ')}`);
  }
}

/**
 * Generates the reader's pages from a source. Pages are exactly the page starts the source declares, in order:
 * the same source always gives the same manifest, and a change of text size or text face never changes it.
 * Refuses a source with errors.
 */
export function buildPageManifest(source: BookSource): BookManifest {
  const issues = validateSource(source);
  if (issues.length > 0) throw new SourceInvalid(issues);
  const indexIds = indexChapterIds(source);
  const flat = flattenSource(source).filter((b) => !indexIds.has(b.chapterId)); // the reader gets the book's text only

  const blocks: Record<string, PageBlock> = {};
  const pages: ManifestPage[] = [];
  const replacedBy: Record<string, string[]> = {};
  for (const b of flat) {
    blocks[b.id] = toPageBlock(b);
    if (b.pageStart) {
      pages.push({ id: b.pageStart.id, chapterId: b.chapterId, ...(b.pageStart.label ? { label: b.pageStart.label } : {}), blocks: [] });
      for (const old of b.pageStart.replaces ?? []) (replacedBy[old] ??= []).push(b.pageStart.id);
    }
    pages[pages.length - 1].blocks.push(b.id);
  }
  return {
    bookId: source.bookId,
    chapters: source.chapters.filter((c) => c.matter !== 'index').map((c) => ({ id: c.id, title: c.title, ...(c.demo ? { demo: true as const } : {}) })),
    pages,
    ...(indexIds.size > 0 ? { index: buildIndex(source) } : {}),
    blocks,
    source: flat.map((b) => b.id),
    replacedBy,
    isTestContent: source.isTestContent,
    unreleased: validateForRelease(source).length > 0,
    revision: source.revision.number,
    sourceHash: contentHash(source),
  };
}

/** The printed index: the sections and contents tables of the index chapters, nested as the source nests them. */
function buildIndex(source: BookSource): IndexNode[] {
  const entries = (blocks: SourceBlock[]): IndexNode[] =>
    blocks.flatMap((b) => (b.kind === 'contents' ? b.entries.map((e, i) => ({ id: `${b.id}#${i}`, title: e.title, ...(e.page ? { page: e.page } : {}) })) : []));
  const section = (s: Section): IndexNode => ({ id: s.id, title: s.title, children: [...entries(s.blocks), ...s.sections.map(section)] });
  return source.chapters.filter((c) => c.matter === 'index').flatMap((c) => [...entries(c.blocks), ...c.sections.map(section)]);
}

function toPageBlock(b: FlatBlock): PageBlock {
  if (b.kind === 'placeholder') return { id: b.id, kind: 'placeholder' };
  if (b.kind === 'heading') return { id: b.id, kind: 'heading', text: b.text, level: b.level };
  if (b.kind === 'list') return { id: b.id, kind: 'list', lines: b.lines, ordered: b.ordered };
  if (b.kind === 'verse') return { id: b.id, kind: 'verse', lines: b.lines };
  if (b.kind === 'contents') throw new Error(`contents block ${b.id} reached a reader page`); // validateSource forbids it
  return { id: b.id, kind: b.kind, text: b.text };
}
