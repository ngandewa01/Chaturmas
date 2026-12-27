import { BookSource, FlatBlock, SCHEMA_VERSION, flattenSource, indexChapterIds, textOf } from './bookSource';

export interface Issue {
  code: string;
  /** Where: a block, page or chapter id, or "source". */
  at: string;
  message: string;
}

const ID = /^[a-z0-9]+(\.[a-z0-9]+)*$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
// Dependent vowel signs, nukta, virama, anusvara and similar marks of Devanagari: they must follow a letter.
const COMBINING = /(^|\s)[\u0900-\u0903\u093A-\u093C\u093E-\u094F\u0951-\u0957\u0962\u0963]/u;
const DEVANAGARI_DIGITS = '०१२३४५६७८९';

/** The reasons a piece of text is malformed, empty when it is sound. Never changes the text. */
export function textProblems(text: string): string[] {
  const out: string[] = [];
  if (text.trim().length === 0) return ['empty'];
  if (text !== text.normalize('NFC')) out.push('not in Unicode NFC form');
  if (text.includes('\uFFFD')) out.push('contains the replacement character U+FFFD (damaged text)');
  if (!text.isWellFormed()) out.push('contains a lone surrogate');
  if (/[\u0000-\u001F\u007F-\u009F]/.test(text)) out.push('contains a control character');
  if (/\u200B|\uFEFF/.test(text)) out.push('contains a zero-width space or byte-order mark');
  if (text !== text.trim()) out.push('has leading or trailing whitespace');
  if (/ {2,}/.test(text)) out.push('has repeated spaces');
  if (/^[\u200C\u200D]|[\u200C\u200D]$|[\u200C\u200D]\s|\s[\u200C\u200D]/.test(text)) out.push('has a joiner at the edge of a word');
  if (COMBINING.test(text)) out.push('has a vowel sign or mark with no letter before it');
  return out;
}

/** The printed page number as an integer, from Latin or Devanagari digits; null if it is not a plain number. */
export function labelNumber(label: string): number | null {
  const latin = label.replace(/[०-९]/g, (d) => String(DEVANAGARI_DIGITS.indexOf(d)));
  return /^\d+$/.test(latin) ? Number(latin) : null;
}

const normalise = (t: string) => t.normalize('NFC').replace(/\s+/g, ' ').trim();

/**
 * Checks a source for everything that can be checked without the physical book: ids, structure, ordering,
 * page mapping, the counts the transcriber recorded from the book, repeated text and malformed Unicode.
 * An empty list means the source is consistent; it does not mean the text is right.
 */
export function validateSource(source: BookSource): Issue[] {
  const issues: Issue[] = [];
  const add = (code: string, at: string, message: string) => issues.push({ code, at, message });

  if (source.schemaVersion !== SCHEMA_VERSION) add('unsupported-schema', 'source', `schemaVersion ${String(source.schemaVersion)} is not ${SCHEMA_VERSION}`);
  if (!ID.test(source.bookId ?? '')) add('bad-id', 'source', `book id "${source.bookId}" must be lower-case letters, digits and dots`);
  if (source.language !== 'mr') add('bad-language', 'source', 'language must be "mr"');
  if (!Number.isInteger(source.revision?.number) || source.revision.number < 1) add('bad-revision', 'source', 'revision.number must be a whole number from 1');
  if (!DATE.test(source.revision?.date ?? '')) add('bad-revision', 'source', 'revision.date must be YYYY-MM-DD');
  for (const p of textProblems(source.title ?? '')) add('bad-text', 'source', `book title: ${p}`);

  // Ids: every chapter, section, block and page start, in one namespace.
  const seen = new Map<string, string>();
  const claim = (id: string | undefined, kind: string, at: string) => {
    if (id === undefined || id === '') return add('missing-id', at, `${kind} has no id`);
    if (!ID.test(id)) add('bad-id', id, `${kind} id "${id}" must be lower-case letters, digits and dots`);
    if (seen.has(id)) add('duplicate-id', id, `${kind} id "${id}" is already used by ${seen.get(id)}`);
    else seen.set(id, kind);
  };
  const pageIds = new Set<string>();
  const claimPage = (id: string | undefined, at: string) => {
    if (id === undefined || id === '') return add('missing-id', at, 'page start has no id');
    if (!ID.test(id)) add('bad-id', id, `page id "${id}" must be lower-case letters, digits and dots`);
    if (pageIds.has(id)) add('duplicate-id', id, `page id "${id}" is used twice`);
    pageIds.add(id);
  };

  if (source.chapters.length === 0) add('empty-block', 'source', 'the book has no chapters');
  let lastNumber = 0;
  for (const c of source.chapters) {
    claim(c.id, 'chapter', 'chapter');
    for (const p of textProblems(c.title ?? '')) add(p === 'empty' ? 'empty-block' : 'bad-text', c.id, `chapter title: ${p}`);
    if (c.number !== undefined) {
      if (!Number.isInteger(c.number) || c.number <= lastNumber) add('bad-order', c.id, `chapter number ${c.number} does not come after ${lastNumber}`);
      else lastNumber = c.number;
    }
    if (c.blocks.length === 0 && c.sections.length === 0) add('empty-block', c.id, 'chapter has no content');
  }
  const walkSections = (sections: BookSource['chapters'][number]['sections'], parent: string) => {
    for (const s of sections) {
      claim(s.id, 'section', parent);
      for (const p of textProblems(s.title ?? '')) add(p === 'empty' ? 'empty-block' : 'bad-text', s.id, `section title: ${p}`);
      if (s.blocks.length === 0 && s.sections.length === 0) add('empty-block', s.id, 'section has no content');
      walkSections(s.sections, s.id);
    }
  };
  for (const c of source.chapters) walkSections(c.sections, c.id);

  const flat = flattenSource(source);
  // Block ids (headings are made from chapter and section ids, already claimed).
  for (const b of flat) if (b.kind !== 'heading') claim(b.id, b.kind, b.chapterId);

  // Block content.
  const raw = [...source.chapters.flatMap((c) => [...c.blocks, ...c.sections.flatMap(function all(s): typeof c.blocks { return [...s.blocks, ...s.sections.flatMap(all)]; })])];
  for (const b of raw) {
    if (b.kind === 'paragraph' || b.kind === 'note') {
      for (const p of textProblems(b.text ?? '')) add(p === 'empty' ? 'empty-block' : 'bad-text', b.id, `${b.kind}: ${p}`);
    } else if (b.kind === 'list') {
      if (!b.items?.length) add('empty-block', b.id, 'list has no items');
      (b.items ?? []).forEach((item, i) => {
        for (const p of textProblems(item)) add(p === 'empty' ? 'empty-block' : 'bad-text', b.id, `list item ${i + 1}: ${p}`);
      });
    } else if (b.kind === 'verse') {
      if (!b.lines?.length) add('empty-block', b.id, 'verse has no lines');
      (b.lines ?? []).forEach((line, i) => {
        for (const p of textProblems(line)) add(p === 'empty' ? 'empty-block' : 'bad-text', b.id, `verse line ${i + 1}: ${p}`);
      });
    } else if (b.kind === 'contents') {
      if (!b.entries?.length) add('empty-block', b.id, 'contents has no entries');
      let last = 0;
      (b.entries ?? []).forEach((e, i) => {
        for (const p of textProblems(e.title ?? '')) add(p === 'empty' ? 'empty-block' : 'bad-text', b.id, `contents entry ${i + 1}: ${p}`);
        if (e.page === undefined) return;
        const n = labelNumber(e.page);
        if (n === null) add('bad-text', b.id, `contents entry ${i + 1}: page "${e.page}" is not a number`);
        else if (n < last) add('bad-order', b.id, `contents entry ${i + 1}: page ${e.page} comes after a higher page number, so a digit may be misread`);
        else last = n;
      });
    } else if (b.kind === 'placeholder') {
      if (!source.isTestContent) add('placeholder-in-book', b.id, 'a placeholder block can only appear in a test source');
    }
    if (b.kind === 'note' && (!b.approvedBy?.trim() || !DATE.test(b.approvedOn ?? ''))) {
      add('unapproved-note', b.id, 'an editorial note needs approvedBy and approvedOn (YYYY-MM-DD)');
    }
  }

  // The printed index and the book's text are kept apart: an index chapter holds only contents tables, and a contents table
  // belongs only in an index chapter.
  const indexIds = indexChapterIds(source);
  for (const b of flat) {
    if (b.kind === 'heading') continue;
    const inIndex = indexIds.has(b.chapterId);
    if (inIndex && b.kind !== 'contents') add('index-structure', b.id, `an index chapter can only hold contents tables, not ${b.kind}`);
    if (!inIndex && b.kind === 'contents') add('index-structure', b.id, 'a contents table can only be in a chapter marked matter "index"');
  }

  // Page mapping.
  if (flat.length > 0 && !flat[0].pageStart) add('missing-page', flat[0].id, 'the first block of the book does not start a page');
  const pages: { id: string; blocks: FlatBlock[]; start: NonNullable<FlatBlock['pageStart']> }[] = [];
  for (const b of flat) {
    if (b.pageStart) {
      claimPage(b.pageStart.id, b.id);
      pages.push({ id: b.pageStart.id, blocks: [b], start: b.pageStart });
    } else if (pages.length > 0) pages[pages.length - 1].blocks.push(b);
  }
  // Printed numbers may form two sequences: the front matter, whose numbers the book prints in brackets, "(५)", and the
  // body. Each sequence must ascend on its own, and a bracketed label never equals a body label.
  const lastLabel = { front: 0, body: 0 };
  for (const p of pages) {
    if (p.start.label !== undefined) {
      const bracketed = /^\(.*\)$/.test(p.start.label.trim());
      const n = labelNumber(bracketed ? p.start.label.trim().slice(1, -1) : p.start.label);
      const seq = bracketed ? 'front' : 'body';
      if (n === null) add('bad-order', p.id, `page label "${p.start.label}" is not a number`);
      else if (n <= lastLabel[seq]) add('bad-order', p.id, `page label ${p.start.label} does not come after ${lastLabel[seq]}`);
      else lastLabel[seq] = n;
    }
    if (p.start.expectedBlocks !== undefined && p.start.expectedBlocks !== p.blocks.length) {
      add('count-mismatch', p.id, `the book page holds ${p.start.expectedBlocks} blocks but the source has ${p.blocks.length}: something is missing or extra`);
    }
    for (const old of p.start.replaces ?? []) {
      if (pageIds.has(old)) add('bad-alias', p.id, `"${old}" is listed as replaced but is still a current page`);
    }
    if (p.start.verified && (!p.start.verified.by?.trim() || !DATE.test(p.start.verified.on ?? ''))) {
      add('bad-verification', p.id, 'verified needs by and on (YYYY-MM-DD)');
    }
  }

  // Repeated text: the same paragraph twice is usually a paste error.
  const firstSeen = new Map<string, string>();
  for (const b of flat) {
    if (b.kind === 'placeholder' || b.allowRepeat) continue;
    const key = normalise(textOf(b));
    if (key === '') continue;
    const was = firstSeen.get(key);
    if (was !== undefined) add('repeated-text', b.id, `has the same text as ${was} (mark allowRepeat if the book really repeats it)`);
    else firstSeen.set(key, b.id);
  }
  return issues;
}

/**
 * Extra gates before text may reach a release build: real content only, rights confirmed, every page counted
 * against the book and signed off. Run after `validateSource` is clean.
 */
export function validateForRelease(source: BookSource): Issue[] {
  const issues: Issue[] = [];
  const add = (code: string, at: string, message: string) => issues.push({ code, at, message });
  for (const c of source.chapters) if (c.demo) add('demo-content', c.id, 'demonstration pages are not part of the book and cannot be released');
  if (source.isTestContent) add('test-content', 'source', 'this is test content and cannot be released');
  const r = source.rights;
  if (r.status !== 'confirmed') add('rights', 'source', 'rights to digitise and distribute the text are not confirmed');
  else if (!r.holder?.trim() || !r.basis?.trim() || !r.confirmedBy?.trim() || !DATE.test(r.confirmedOn ?? '')) {
    add('rights', 'source', 'confirmed rights need holder, basis, confirmedBy and confirmedOn');
  }
  if (r.status === 'confirmed') {
    const missing = (['digitisation', 'inAppReproduction', 'commercialDistribution'] as const).filter((k) => r.scope?.[k] !== true);
    if (missing.length > 0) add('rights-scope', 'source', `the permission must state that it covers: ${missing.join(', ')}`);
  }
  if (!source.edition?.transcribedFrom?.trim()) add('source-record', 'source', 'edition.transcribedFrom (the physical source the text was read from) is not recorded');
  for (const b of flattenSource(source)) {
    if (!b.pageStart) continue;
    if (b.pageStart.expectedBlocks === undefined) add('unchecked-page', b.pageStart.id, 'page has no expectedBlocks counted from the physical book');
    if (!b.pageStart.verified) add('unverified-page', b.pageStart.id, 'page has not been verified against the physical book');
  }
  return issues;
}
