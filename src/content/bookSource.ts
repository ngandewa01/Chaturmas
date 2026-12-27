/**
 * The authored source of the book: structure and text only, no page layout. One source file set describes
 * the whole book; `buildPageManifest` (buildPages.ts) turns it into the pages the reader shows.
 *
 *   BookSource ──validateSource──> issues       (nothing is built from a source with errors)
 *        │
 *        └──buildPageManifest──> BookManifest   (generated; never edited by hand)
 *
 * Nothing in this file says what the book contains. The physical book is the authority for every word, every
 * chapter title and every page boundary; the checks only prove the copy is complete and consistent.
 */

export const SCHEMA_VERSION = 1;

/** The state of the right to use the text. Release is refused unless this is 'confirmed'. */
export interface Rights {
  status: 'unconfirmed' | 'confirmed';
  /** Who holds the rights, how they were confirmed and by whom. Required when confirmed. */
  holder?: string;
  basis?: string;
  confirmedBy?: string;
  confirmedOn?: string; // YYYY-MM-DD
  /**
   * What the permission covers, each stated separately. A permission to digitise is not a permission to
   * reproduce the text in an app, and neither is a permission to distribute it commercially. Release needs all three.
   */
  scope?: { digitisation: boolean; inAppReproduction: boolean; commercialDistribution: boolean };
}

/**
 * What the text was read from (for example the physical copy and who holds it). Required for release so the text can
 * always be traced to a source. No author, publisher or edition details are kept: the app does not need them.
 */
export interface Edition {
  transcribedFrom?: string;
}

export interface Revision {
  number: number; // 1, 2, 3 ... one per accepted change to the text
  date: string; // YYYY-MM-DD
  note: string; // what changed
}

/** A person's sign-off that a page matches the physical book. */
export interface Verification {
  by: string;
  on: string; // YYYY-MM-DD
}

/**
 * Starts a printed page of the book. Page ids are authored and then never reused or renumbered, because
 * bookmarks store them. If a page is split, merged or renumbered in a later revision, the new page lists the
 * old ids in `replaces`, so an old bookmark can be moved to it.
 */
export interface PageStart {
  id: string;
  /** The page number printed in the book, as printed (Devanagari or Latin digits). */
  label?: string;
  /** How many blocks (including headings) the physical page holds, counted from the book. Catches omissions. */
  expectedBlocks?: number;
  verified?: Verification;
  replaces?: string[];
}

interface BlockBase {
  /** Stable for the life of the book, unique across the whole source. */
  id: string;
  /** Set on the block that begins a page. The first block of the book must begin one. */
  pageStart?: PageStart;
  /** A line that really does repeat in the book (a refrain); otherwise a repeated text is reported. */
  allowRepeat?: boolean;
}

export interface ParagraphBlock extends BlockBase {
  kind: 'paragraph';
  text: string;
}
export interface ListBlock extends BlockBase {
  kind: 'list';
  ordered: boolean;
  items: string[];
}
/** Only where the book has verse. `lines` keep the book's own line breaks. */
export interface VerseBlock extends BlockBase {
  kind: 'verse';
  lines: string[];
}
/** An editorial note. Only where explicitly supplied, and only with a named approver. */
export interface NoteBlock extends BlockBase {
  kind: 'note';
  text: string;
  approvedBy: string;
  approvedOn: string; // YYYY-MM-DD
}
/** One line of a printed contents page: the title and the page number printed beside it, both as the book has them. */
export interface ContentsEntry {
  title: string;
  /** As printed (Devanagari or Latin digits). Absent when the book gives the entry no number of its own. */
  page?: string;
}
/** A table of contents as the book prints it. The app uses it to list and open entries; it is not a list of the app's own pages. */
export interface ContentsBlock extends BlockBase {
  kind: 'contents';
  entries: ContentsEntry[];
}
/** Test content only: stands in for a block of text. Refused in a real source. */
export interface PlaceholderBlock extends BlockBase {
  kind: 'placeholder';
}
export type SourceBlock = ParagraphBlock | ListBlock | VerseBlock | NoteBlock | ContentsBlock | PlaceholderBlock;

/** A section or subsection, nested as deep as the book needs. Its title becomes a heading block. */
export interface Section {
  id: string;
  title: string;
  /** Carries a page start when the heading itself begins a page. */
  pageStart?: PageStart;
  blocks: SourceBlock[];
  sections: Section[];
}

export interface SourceChapter {
  id: string;
  title: string;
  /** Number as printed, if the book numbers its chapters. Must ascend through the book when present. */
  number?: number;
  pageStart?: PageStart;
  /**
   * 'index' marks the printed contents of the book. Its sections and contents entries become the app's index screen and
   * never a reader page. An index chapter holds only contents tables; a contents table can only be in an index chapter.
   */
  matter?: 'index';
  /** Marks pages that only demonstrate the reader (page turning). Never part of the book: refused for release, labelled on the page. */
  demo?: true;
  /** Blocks before the first section. */
  blocks: SourceBlock[];
  sections: Section[];
}

export interface BookSource {
  schemaVersion: typeof SCHEMA_VERSION;
  bookId: string;
  title: string;
  language: 'mr';
  /** True only for artificial test data. A test source can never pass the release check. */
  isTestContent: boolean;
  rights: Rights;
  edition?: Edition;
  revision: Revision;
  chapters: SourceChapter[];
}

/** What a flattened block carries, in reading order. Headings come from chapter and section titles. */
export type FlatBlock =
  | { id: string; kind: 'heading'; text: string; chapterId: string; level: number; pageStart?: PageStart; allowRepeat?: boolean }
  | { id: string; kind: Exclude<SourceBlock['kind'], 'placeholder'>; text?: string; lines?: string[]; ordered?: boolean; entries?: ContentsEntry[]; chapterId: string; pageStart?: PageStart; allowRepeat?: boolean }
  | { id: string; kind: 'placeholder'; chapterId: string; pageStart?: PageStart; allowRepeat?: boolean };

/** Chapter ids that are the printed index (see SourceChapter.matter). */
export const indexChapterIds = (source: BookSource) => new Set(source.chapters.filter((c) => c.matter === 'index').map((c) => c.id));

/** The id of the heading block made from a chapter or section title. */
export const headingId = (id: string) => `${id}.h`;

/** Reading order: a chapter's heading, its own blocks, then each section the same way, depth first. */
export function flattenSource(source: BookSource): FlatBlock[] {
  const out: FlatBlock[] = [];
  const addBlocks = (blocks: SourceBlock[], chapterId: string) => {
    for (const b of blocks) {
      const base = { id: b.id, chapterId, pageStart: b.pageStart, allowRepeat: b.allowRepeat };
      if (b.kind === 'paragraph' || b.kind === 'note') out.push({ ...base, kind: b.kind, text: b.text });
      else if (b.kind === 'list') out.push({ ...base, kind: 'list', lines: b.items, ordered: b.ordered });
      else if (b.kind === 'verse') out.push({ ...base, kind: 'verse', lines: b.lines });
      else if (b.kind === 'contents') out.push({ ...base, kind: 'contents', entries: b.entries });
      else out.push({ ...base, kind: 'placeholder' });
    }
  };
  const addSection = (s: Section, chapterId: string, level: number) => {
    out.push({ id: headingId(s.id), kind: 'heading', text: s.title, chapterId, level, pageStart: s.pageStart });
    addBlocks(s.blocks, chapterId);
    for (const child of s.sections) addSection(child, chapterId, level + 1);
  };
  for (const c of source.chapters) {
    out.push({ id: headingId(c.id), kind: 'heading', text: c.title, chapterId: c.id, level: 1, pageStart: c.pageStart });
    addBlocks(c.blocks, c.id);
    for (const s of c.sections) addSection(s, c.id, 2);
  }
  return out;
}

/** All the text of a flat block, for comparing and hashing. */
export const textOf = (b: FlatBlock): string =>
  'entries' in b && b.entries ? b.entries.map((e) => `${e.title}\t${e.page ?? ''}`).join('\n') : 'lines' in b && b.lines ? b.lines.join('\n') : 'text' in b && b.text ? b.text : '';
