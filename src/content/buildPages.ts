import type { BookManifest, PageBlock, ManifestPage } from './pageManifest';
import { BookSource, FlatBlock, flattenSource, textOf } from './bookSource';
import { Issue, validateSource } from './validateSource';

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
  const flat = flattenSource(source);

  const blocks: Record<string, PageBlock> = {};
  const pages: ManifestPage[] = [];
  const aliases: Record<string, string> = {};
  for (const b of flat) {
    blocks[b.id] = toPageBlock(b);
    if (b.pageStart) {
      pages.push({ id: b.pageStart.id, chapterId: b.chapterId, blocks: [] });
      for (const old of b.pageStart.replaces ?? []) aliases[old] = b.pageStart.id;
    }
    pages[pages.length - 1].blocks.push(b.id);
  }
  return {
    bookId: source.bookId,
    chapters: source.chapters.map((c) => ({ id: c.id, title: c.title })),
    pages,
    blocks,
    source: flat.map((b) => b.id),
    aliases,
    revision: source.revision.number,
    sourceHash: contentHash(source),
  };
}

function toPageBlock(b: FlatBlock): PageBlock {
  if (b.kind === 'placeholder') return { id: b.id, kind: 'placeholder' };
  if (b.kind === 'list') return { id: b.id, kind: 'list', lines: b.lines, ordered: b.ordered };
  if (b.kind === 'verse') return { id: b.id, kind: 'verse', lines: b.lines };
  return { id: b.id, kind: b.kind, text: b.text };
}

/** Where a bookmark made on an older revision lands now: the page's own id, or the page that replaced it, else null. */
export function resolvePageId(manifest: BookManifest, id: string): string | null {
  if (manifest.pages.some((p) => p.id === id)) return id;
  return manifest.aliases?.[id] ?? null;
}
