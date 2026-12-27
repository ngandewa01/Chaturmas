/**
 * Fixed pagination: the book is a list of explicitly bounded logical pages with stable ids.
 *
 * A page is a list of block ids. Blocks (headings, paragraphs, verses) are atomic: a block belongs to
 * exactly one page, so a verse or paragraph can never be split or redistributed. Page ids and order do
 * not depend on the device, the text size or the orientation; those only change how a page is laid out
 * inside its fixed bounds (see OVERFLOW_POLICY).
 *
 * The real book text arrives with the licensed content (M4) and must be checked against the physical
 * book. Until then the manifest describes placeholder pages only, with no book text in it.
 */

import { buildPageManifest } from './buildPages';
import { chooseSource } from './activeSource';

export type BlockKind = 'heading' | 'paragraph' | 'verse' | 'list' | 'note' | 'placeholder';

export interface PageBlock {
  id: string;
  kind: BlockKind;
  /** Unicode text (Marathi/Sanskrit Devanagari). Absent for placeholders. */
  text?: string;
  /** For a verse or a list: its lines or items, as the book has them. */
  lines?: string[];
  ordered?: boolean;
  /** For a heading: 1 a chapter, 2 a section, 3 a sub-section, and so on. */
  level?: number;
}

export interface Chapter {
  id: string;
  title: string;
  /** The chapter only demonstrates the reader; it is not book content. */
  demo?: true;
}

/**
 * One line of the book's printed index. `children` is present only where the source nests it: a section of the source
 * becomes a node with children, a contents entry becomes a node without. The hierarchy is the source's own structure,
 * never guessed from how the printed page is indented.
 */
export interface IndexNode {
  /** Stable: a section's id, or `<contents block id>#<position>` for an entry. */
  id: string;
  title: string;
  /** The page number as printed, when the book gives the entry one. */
  page?: string;
  children?: IndexNode[];
}

export interface ManifestPage {
  /** Stable for the life of the book. Bookmarks and reading progress store this, never the index. */
  id: string;
  chapterId: string;
  /** The page number printed in the book, when the source records it. */
  label?: string;
  /** Block ids, in reading order. */
  blocks: string[];
}

export interface BookManifest {
  bookId: string;
  chapters: Chapter[];
  /** The printed index, kept apart from the pages: it is a screen of its own and never a reader page. See bookIndex.ts. */
  index?: IndexNode[];
  /** In reading order; the order here is the page order. */
  pages: ManifestPage[];
  blocks: Record<string, PageBlock>;
  /** Every block of the authored text, in order. Pages must cover it exactly once. */
  source: string[];
  /** Old page id -> the current pages that replace it (one: renamed or merged; several: split). See bookmarkMigration.ts. */
  replacedBy?: Record<string, string[]>;
  /** True when generated from a test source: the reader labels every page as test content. */
  isTestContent?: boolean;
  /** True while the source would be refused by the release check (unreviewed pages, unconfirmed rights ...): the reader marks every page as a preview. */
  unreleased?: boolean;
  /** The source revision and content fingerprint this was generated from. */
  revision?: number;
  sourceHash?: string;
}

/**
 * What happens when text does not fit its page (larger text size, small screen, landscape): the page
 * keeps its identity and bounds, its body scrolls inside the page, and nothing is clipped, hidden,
 * shrunk or moved to another page. `detectOverflow` reports it so the UI can show a scroll cue.
 */
export const OVERFLOW_POLICY = 'scroll-inside-page' as const;

export function detectOverflow(contentHeight: number, availableHeight: number) {
  const excess = Math.max(0, Math.ceil(contentHeight - availableHeight));
  return { overflows: excess > 0, excess };
}

/** Returns a list of problems; an empty list means the manifest is sound. */
export function validateManifest(m: BookManifest): string[] {
  const errors: string[] = [];
  const chapterIndex = new Map<string, number>();
  m.chapters.forEach((c, i) => {
    if (chapterIndex.has(c.id)) errors.push(`duplicate chapter id ${c.id}`);
    chapterIndex.set(c.id, i);
  });

  const pageIds = new Set<string>();
  const placed = new Map<string, string>(); // block id -> page id
  const order: string[] = [];
  let lastChapter = -1;
  for (const page of m.pages) {
    if (pageIds.has(page.id)) errors.push(`duplicate page id ${page.id}`);
    pageIds.add(page.id);
    const ci = chapterIndex.get(page.chapterId);
    if (ci === undefined) errors.push(`page ${page.id} names unknown chapter ${page.chapterId}`);
    else {
      if (ci < lastChapter) errors.push(`page ${page.id} goes back to an earlier chapter`);
      lastChapter = Math.max(lastChapter, ci);
    }
    if (page.blocks.length === 0) errors.push(`page ${page.id} is empty`);
    for (const b of page.blocks) {
      if (!m.blocks[b]) errors.push(`page ${page.id} uses unknown block ${b}`);
      if (placed.has(b)) errors.push(`block ${b} is on both ${placed.get(b)} and ${page.id}`);
      placed.set(b, page.id);
      order.push(b);
    }
  }

  const source = new Set(m.source);
  if (source.size !== m.source.length) errors.push('source lists a block more than once');
  for (const b of m.source) if (!placed.has(b)) errors.push(`block ${b} is missing from every page`);
  for (const b of placed.keys()) if (!source.has(b)) errors.push(`block ${b} is on a page but not in the source`);
  const sourceOrder = m.source.filter((b) => placed.has(b));
  const placedOrder = order.filter((b) => source.has(b));
  if (sourceOrder.join('|') !== placedOrder.join('|')) errors.push('pages do not keep the source order');
  return errors;
}

export const pageIndexOf = (m: BookManifest, pageId: string) => m.pages.findIndex((p) => p.id === pageId);

/**
 * The pages the reader shows, generated from a book source. By default that is the artificial test source. A preview
 * build made with EXPO_PUBLIC_BOOK_SOURCE=real shows the real files in content/book instead (see realSource.ts); every
 * page of it is marked as an unreviewed preview until the release check is clean.
 */
export const BOOK_MANIFEST: BookManifest = buildPageManifest(chooseSource(process.env.EXPO_PUBLIC_BOOK_SOURCE, process.env.EXPO_PUBLIC_DEMO_PAGES === '1'));
