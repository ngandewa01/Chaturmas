import { BookSource, SourceChapter, flattenSource } from '@/content/bookSource';
import { Issue, labelNumber, textProblems, validateForRelease, validateSource } from '@/content/validateSource';
import { SourceInvalid, buildPageManifest, contentHash } from '@/content/buildPages';
import { migrateBookmarks, resolveBookmark } from '@/content/bookmarkMigration';
import { BookFile, assembleSource } from '@/content/assemble';
import { compareRevisions } from '@/content/revisions';
import { BOOK_MANIFEST, validateManifest } from '@/content/pageManifest';
import { TEST_SOURCE } from '@/content/testSource';

// ARTIFICIAL TEST DATA. "चाचणी" means "test". None of this is from the book.
const make = (): BookSource => ({
  schemaVersion: 1,
  bookId: 'tst',
  title: 'चाचणी पुस्तक',
  language: 'mr',
  isTestContent: false,
  rights: { status: 'unconfirmed' },
  revision: { number: 1, date: '2026-01-01', note: 'artificial' },
  chapters: [
    {
      id: 'tst.c1',
      title: 'चाचणी प्रकरण एक',
      number: 1,
      pageStart: { id: 'tst.p1', label: '१', expectedBlocks: 3 },
      blocks: [
        { id: 'tst.b1', kind: 'paragraph', text: 'चाचणी परिच्छेद एक.' },
        { id: 'tst.b2', kind: 'list', ordered: true, items: ['चाचणी अ', 'चाचणी ब'] },
      ],
      sections: [
        {
          id: 'tst.s1',
          title: 'चाचणी विभाग',
          pageStart: { id: 'tst.p2', label: '२', expectedBlocks: 3 },
          blocks: [
            { id: 'tst.b3', kind: 'verse', lines: ['चाचणी ओळ एक', 'चाचणी ओळ दोन'] },
            { id: 'tst.b4', kind: 'paragraph', text: 'चाचणी परिच्छेद दोन.' },
          ],
          sections: [],
        },
      ],
    },
    {
      id: 'tst.c2',
      title: 'चाचणी प्रकरण दोन',
      number: 2,
      pageStart: { id: 'tst.p3', label: '३', expectedBlocks: 2 },
      blocks: [{ id: 'tst.b5', kind: 'paragraph', text: 'चाचणी परिच्छेद तीन.' }],
      sections: [],
    },
  ],
});
const codes = (issues: Issue[]) => issues.map((i) => i.code);
const withIssue = (mutate: (s: BookSource) => void) => {
  const s = make();
  mutate(s);
  return validateSource(s);
};

describe('a sound source', () => {
  it('has no issues, and flattens headings and blocks in reading order', () => {
    expect(validateSource(make())).toEqual([]);
    expect(flattenSource(make()).map((b) => b.id)).toEqual(['tst.c1.h', 'tst.b1', 'tst.b2', 'tst.s1.h', 'tst.b3', 'tst.b4', 'tst.c2.h', 'tst.b5']);
  });

  it('builds pages from the declared page starts, and the manifest it makes is sound', () => {
    const m = buildPageManifest(make());
    expect(m.pages.map((p) => [p.id, p.blocks])).toEqual([
      ['tst.p1', ['tst.c1.h', 'tst.b1', 'tst.b2']],
      ['tst.p2', ['tst.s1.h', 'tst.b3', 'tst.b4']],
      ['tst.p3', ['tst.c2.h', 'tst.b5']],
    ]);
    expect(m.pages.map((p) => p.chapterId)).toEqual(['tst.c1', 'tst.c1', 'tst.c2']);
    expect(validateManifest(m)).toEqual([]);
    expect(m.blocks['tst.b3']).toMatchObject({ kind: 'verse', lines: ['चाचणी ओळ एक', 'चाचणी ओळ दोन'] });
  });

  it('is deterministic, and nothing about text size or text face can reach it', () => {
    const once = JSON.stringify(buildPageManifest(make()));
    expect(JSON.stringify(buildPageManifest(make()))).toBe(once);
    expect(buildPageManifest.length).toBe(1); // the only input is the source: no size, face or screen
  });

  it('keeps every block on exactly one page: none omitted, none repeated', () => {
    const m = buildPageManifest(make());
    const placed = m.pages.flatMap((p) => p.blocks);
    expect(placed).toEqual(m.source);
    expect(new Set(placed).size).toBe(placed.length);
  });

  it('the reader placeholder pages are generated from the test source', () => {
    expect(BOOK_MANIFEST.pages.map((p) => p.id)).toEqual(['main.p001', 'main.p002', 'main.p003', 'main.p004', 'main.p005']);
    expect(BOOK_MANIFEST.isTestContent).toBe(true);
    expect(TEST_SOURCE.isTestContent).toBe(true);
    expect(BOOK_MANIFEST.sourceHash).toBe(contentHash(TEST_SOURCE));
  });
});

describe('ids', () => {
  it('reports duplicate ids across chapters, sections and blocks', () => {
    expect(codes(withIssue((s) => (s.chapters[1].blocks[0].id = 'tst.b1')))).toContain('duplicate-id');
    expect(codes(withIssue((s) => (s.chapters[0].sections[0].id = 'tst.c1')))).toContain('duplicate-id');
  });
  it('reports duplicate page ids', () => {
    expect(codes(withIssue((s) => (s.chapters[1].pageStart!.id = 'tst.p1')))).toContain('duplicate-id');
  });
  it('reports missing and badly formed ids', () => {
    expect(codes(withIssue((s) => (s.chapters[0].blocks[0].id = '')))).toContain('missing-id');
    expect(codes(withIssue((s) => (s.chapters[0].blocks[0].id = 'Has Space')))).toContain('bad-id');
  });
});

describe('empty and malformed content', () => {
  it('reports empty paragraphs, lists, verses and chapters', () => {
    expect(codes(withIssue((s) => ((s.chapters[0].blocks[0] as { text: string }).text = '  ')))).toContain('empty-block');
    expect(codes(withIssue((s) => ((s.chapters[0].blocks[1] as { items: string[] }).items = [])))).toContain('empty-block');
    expect(codes(withIssue((s) => ((s.chapters[0].blocks[1] as { items: string[] }).items = ['चाचणी', ''])))).toContain('empty-block');
    expect(codes(withIssue((s) => ((s.chapters[0].sections[0].blocks[0] as { lines: string[] }).lines = [])))).toContain('empty-block');
    expect(codes(withIssue((s) => { s.chapters[1].blocks = []; }))).toContain('empty-block');
  });
  it('reports a note without a named approver', () => {
    expect(codes(withIssue((s) => s.chapters[1].blocks.push({ id: 'tst.n1', kind: 'note', text: 'चाचणी टीप', approvedBy: '', approvedOn: '2026-01-01' })))).toContain('unapproved-note');
    expect(withIssue((s) => s.chapters[1].blocks.push({ id: 'tst.n1', kind: 'note', text: 'चाचणी टीप', approvedBy: 'Reviewer', approvedOn: '2026-01-01' })).filter((i) => i.code === 'unapproved-note')).toEqual([]);
  });
  it('refuses a placeholder in a real source', () => {
    expect(codes(withIssue((s) => s.chapters[1].blocks.push({ id: 'tst.x', kind: 'placeholder' })))).toContain('placeholder-in-book');
  });
  it('finds invalid or damaged Unicode', () => {
    expect(textProblems('चाचणी')).toEqual([]);
    expect(textProblems('चाचणी\u200D')).toEqual(expect.arrayContaining(['has a joiner at the edge of a word']));
    expect(textProblems('क्‍ष').length).toBe(0); // a joiner inside a word is legitimate
    expect(textProblems('a\uFFFDb').join()).toMatch(/replacement character/);
    expect(textProblems('\uD800x').join()).toMatch(/lone surrogate/);
    expect(textProblems('a\u0000b').join()).toMatch(/control/);
    expect(textProblems('a  b').join()).toMatch(/repeated spaces/);
    expect(textProblems(' a').join()).toMatch(/leading or trailing/);
    expect(textProblems('चाचणी ा').join()).toMatch(/no letter before it/); // a vowel sign after a space
    expect(textProblems('\u093E').join()).toMatch(/no letter before it/);
    expect(textProblems('\u0915\u093C').join()).not.toMatch(/no letter/); // nukta after a letter is fine
    expect(textProblems('\u0958')).toContain('not in Unicode NFC form'); // precomposed qa is not NFC (it decomposes)
    expect(codes(withIssue((s) => ((s.chapters[0].blocks[0] as { text: string }).text = 'चाचणी \u0000')))).toContain('bad-text');
  });
});

describe('ordering and page mapping', () => {
  it('reports chapters out of order', () => {
    expect(codes(withIssue((s) => (s.chapters[1].number = 1)))).toContain('bad-order');
  });
  it('reports printed page labels out of order or not numbers', () => {
    expect(codes(withIssue((s) => (s.chapters[1].pageStart!.label = '२')))).toContain('bad-order');
    expect(codes(withIssue((s) => (s.chapters[1].pageStart!.label = 'ix')))).toContain('bad-order');
    expect(labelNumber('१२')).toBe(12);
    expect(labelNumber('12')).toBe(12);
    expect(labelNumber('1a')).toBeNull();
  });
  it('reports a book whose first block starts no page, and the page mapping that follows', () => {
    expect(codes(withIssue((s) => (s.chapters[0].pageStart = undefined)))).toContain('missing-page');
  });
  it('reports a page whose block count differs from the physical page (omitted or extra content)', () => {
    const issues = withIssue((s) => s.chapters[0].blocks.pop());
    expect(codes(issues)).toContain('count-mismatch');
    expect(issues.find((i) => i.code === 'count-mismatch')!.at).toBe('tst.p1');
  });
  it('reports a replaced page id that is still current', () => {
    expect(codes(withIssue((s) => (s.chapters[1].pageStart!.replaces = ['tst.p1'])))).toContain('bad-alias');
  });
  it('reports repeated paragraphs unless the book really repeats them', () => {
    const issues = withIssue((s) => s.chapters[1].blocks.push({ id: 'tst.b9', kind: 'paragraph', text: 'चाचणी   परिच्छेद एक.'.replace(/ {2,}/g, ' ') }));
    expect(codes(issues)).toContain('repeated-text');
    const ok = withIssue((s) => s.chapters[1].blocks.push({ id: 'tst.b9', kind: 'paragraph', text: 'चाचणी परिच्छेद एक.', allowRepeat: true }));
    expect(codes(ok)).not.toContain('repeated-text');
  });
  it('reports an unsupported schema, bad revision and bad language', () => {
    expect(codes(withIssue((s) => ((s as { schemaVersion: number }).schemaVersion = 9)))).toContain('unsupported-schema');
    expect(codes(withIssue((s) => (s.revision.number = 0)))).toContain('bad-revision');
    expect(codes(withIssue((s) => (s.revision.date = 'yesterday')))).toContain('bad-revision');
    expect(codes(withIssue((s) => ((s as { language: string }).language = 'en')))).toContain('bad-language');
  });
  it('will not build pages from a source with errors', () => {
    const s = make();
    s.chapters[1].blocks[0].id = 'tst.b1';
    expect(() => buildPageManifest(s)).toThrow(SourceInvalid);
  });
});

describe('release gate', () => {
  it('refuses test content, unconfirmed rights, unchecked and unverified pages', () => {
    expect(codes(validateForRelease(TEST_SOURCE))).toEqual(expect.arrayContaining(['test-content', 'rights']));
    const s = make();
    s.chapters[1].pageStart!.expectedBlocks = undefined;
    const issues = validateForRelease(s);
    expect(codes(issues)).toEqual(expect.arrayContaining(['rights', 'unverified-page', 'unchecked-page']));
  });
  it('passes only with confirmed rights, counts and sign-off on every page', () => {
    const s = make();
    s.rights = { status: 'confirmed', holder: 'H', basis: 'written permission', confirmedBy: 'Owner', confirmedOn: '2026-01-02', scope: { digitisation: true, inAppReproduction: true, commercialDistribution: true } };
    s.edition = { transcribedFrom: 'artificial test record, not a book' };
    for (const c of s.chapters) {
      for (const start of [c.pageStart, ...c.sections.map((x) => x.pageStart)]) if (start) start.verified = { by: 'Reviewer', on: '2026-01-03' };
    }
    expect(validateForRelease(s)).toEqual([]);
  });
  it('confirmed rights without the details are still refused', () => {
    const s = make();
    s.rights = { status: 'confirmed' };
    expect(validateForRelease(s).filter((i) => i.code === 'rights')).toHaveLength(1);
  });
});

describe('release gate: scope of the permission and the source record', () => {
  const ready = () => {
    const s = make();
    s.rights = { status: 'confirmed', holder: 'H', basis: 'written permission', confirmedBy: 'Owner', confirmedOn: '2026-01-02', scope: { digitisation: true, inAppReproduction: true, commercialDistribution: true } };
    s.edition = { transcribedFrom: 'artificial test record, not a book' };
    for (const c of s.chapters) for (const start of [c.pageStart, ...c.sections.map((x) => x.pageStart)]) if (start) start.verified = { by: 'Reviewer', on: '2026-01-03' };
    return s;
  };
  it('is clean when everything is stated', () => {
    expect(validateForRelease(ready())).toEqual([]);
  });
  it('refuses confirmed rights that do not state their scope', () => {
    const s = ready();
    delete s.rights.scope;
    const issue = validateForRelease(s).find((i) => i.code === 'rights-scope');
    expect(issue?.message).toContain('digitisation, inAppReproduction, commercialDistribution');
  });
  it('names each scope that is missing or false', () => {
    const s = ready();
    s.rights.scope = { digitisation: true, inAppReproduction: true, commercialDistribution: false };
    expect(validateForRelease(s).find((i) => i.code === 'rights-scope')?.message).toMatch(/commercialDistribution$/);
    s.rights.scope = { digitisation: false, inAppReproduction: true, commercialDistribution: true };
    expect(validateForRelease(s).find((i) => i.code === 'rights-scope')?.message).toMatch(/digitisation$/);
  });
  it('does not report the scope while the rights are simply unconfirmed (one clear reason)', () => {
    const s = ready();
    s.rights = { status: 'unconfirmed' };
    expect(codes(validateForRelease(s))).toEqual(['rights']);
  });
  it('refuses a source with no record of what it was transcribed from', () => {
    for (const edition of [undefined, {}, { transcribedFrom: '  ' }]) {
      const s = ready();
      s.edition = edition;
      expect(codes(validateForRelease(s))).toEqual(['source-record']);
    }
  });
});

describe('printed page labels in two sequences', () => {
  it('keeps bracketed front-matter labels apart from the body labels', () => {
    const s = make();
    s.chapters[0].pageStart!.label = '(५)';
    s.chapters[0].sections[0].pageStart!.label = '१';
    s.chapters[1].pageStart!.label = '२';
    expect(validateSource(s)).toEqual([]);
  });
  it('still refuses labels that go backwards inside one sequence', () => {
    const s = make();
    s.chapters[0].pageStart!.label = '(५)';
    s.chapters[0].sections[0].pageStart!.label = '(४)';
    expect(codes(validateSource(s))).toContain('bad-order');
  });
});

describe('a printed contents table', () => {
  const withContents = (entries: { title: string; page?: string }[]) => {
    const s = make();
    s.chapters.push({
      id: 'tst.ix',
      title: 'चाचणी अनुक्रमणिका',
      matter: 'index',
      pageStart: { id: 'tst.pix', label: '(१)', expectedBlocks: 3 },
      blocks: [],
      sections: [{ id: 'tst.ix.s', title: 'चाचणी भाग अनुक्रम', blocks: [{ id: 'tst.bc', kind: 'contents', entries }], sections: [] }],
    });
    return s;
  };
  it('accepts entries with ascending printed pages, and entries with no page of their own', () => {
    expect(validateSource(withContents([{ title: 'चाचणी एक', page: '१' }, { title: 'चाचणी दोन' }, { title: 'चाचणी तीन', page: '१०' }]))).toEqual([]);
  });
  it('refuses no entries, an empty title, a page that is not a number, and pages that go backwards', () => {
    expect(codes(validateSource(withContents([])))).toContain('empty-block');
    expect(codes(validateSource(withContents([{ title: ' ', page: '१' }])))).toContain('empty-block');
    expect(codes(validateSource(withContents([{ title: 'चाचणी', page: 'दहा' }])))).toContain('bad-text');
    expect(codes(validateSource(withContents([{ title: 'चाचणी एक', page: '११०' }, { title: 'चाचणी दोन', page: '१०१' }])))).toContain('bad-order');
  });
  it('keeps the index and the book text apart: a contents table only in an index chapter, and only contents tables there', () => {
    const inBody = make();
    inBody.chapters[0].blocks.push({ id: 'tst.bc', kind: 'contents', entries: [{ title: 'चाचणी', page: '१' }] });
    inBody.chapters[0].pageStart!.expectedBlocks = (inBody.chapters[0].pageStart!.expectedBlocks ?? 0) + 1;
    expect(codes(validateSource(inBody))).toEqual(['index-structure']);
    const text = withContents([{ title: 'चाचणी', page: '१' }]);
    text.chapters[2].sections[0].blocks.push({ id: 'tst.bp', kind: 'paragraph', text: 'चाचणी मजकूर.' });
    expect(codes(validateSource(text))).toContain('index-structure');
  });
  it('is not a reader page: the pages are the book text only, and the entries are kept as nested index nodes', () => {
    const before = buildPageManifest(make());
    const m = buildPageManifest(withContents([{ title: 'चाचणी एक', page: '१' }, { title: 'चाचणी दोन' }]));
    expect(m.pages.map((p) => p.id)).toEqual(before.pages.map((p) => p.id));
    expect(m.chapters.map((c) => c.id)).toEqual(before.chapters.map((c) => c.id));
    expect(m.source).toEqual(before.source);
    expect(validateManifest(m)).toEqual([]);
    expect(m.index).toEqual([
      { id: 'tst.ix.s', title: 'चाचणी भाग अनुक्रम', children: [{ id: 'tst.bc#0', title: 'चाचणी एक', page: '१' }, { id: 'tst.bc#1', title: 'चाचणी दोन' }] },
    ]);
    expect(before.index).toBeUndefined();
  });
});

describe('stable page ids and revisions', () => {
  it('inserting a page leaves the other page ids alone', () => {
    const before = buildPageManifest(make());
    const s = make();
    s.chapters[0].sections[0].blocks.push({ id: 'tst.b6', kind: 'paragraph', text: 'चाचणी नवीन.', pageStart: { id: 'tst.p2a', expectedBlocks: 1 } });
    s.chapters[0].sections[0].pageStart!.expectedBlocks = 3;
    const after = buildPageManifest(s);
    expect(after.pages.map((p) => p.id)).toEqual(['tst.p1', 'tst.p2', 'tst.p2a', 'tst.p3']);
    for (const p of before.pages) expect(resolveBookmark(after, p.id)).toEqual({ status: 'kept', pageId: p.id });
  });
  it('moves an old bookmark to the page that replaced it, and knows when it cannot', () => {
    const s = make();
    s.chapters[1].pageStart = { id: 'tst.p3b', label: '३', expectedBlocks: 2, replaces: ['tst.p3'] };
    const m = buildPageManifest(s);
    expect(resolveBookmark(m, 'tst.p3')).toEqual({ status: 'moved', pageId: 'tst.p3b', from: 'tst.p3' });
    expect(resolveBookmark(m, 'tst.gone')).toEqual({ status: 'removed', from: 'tst.gone' });
  });
  it('shows what a revision changed, and which bookmarks it would orphan', () => {
    const prev = make();
    const next = make();
    next.revision = { number: 2, date: '2026-02-01', note: 'fix' };
    (next.chapters[0].blocks[0] as { text: string }).text = 'चाचणी परिच्छेद सुधारित.';
    next.chapters[1].pageStart = { id: 'tst.p3x', label: '३', expectedBlocks: 2 }; // renamed without `replaces`
    const diff = compareRevisions(prev, next);
    expect(diff.changedBlocks).toEqual(['tst.b1']);
    expect(diff.orphanedPages).toEqual(['tst.p3']);
    expect(diff.revisionAdvanced).toBe(true);
    expect(contentHash(prev)).not.toBe(contentHash(next));
    expect(contentHash(prev)).toBe(contentHash(make()));
  });
});

describe('source files', () => {
  const book = (): BookFile => {
    const { chapters, ...rest } = make();
    return { ...rest, chapterOrder: chapters.map((c) => c.id) };
  };
  const files = (): SourceChapter[] => make().chapters;
  it('assembles a book file and its chapter files in the stated order, whatever the file order', () => {
    const { source, issues } = assembleSource(book(), files().reverse());
    expect(issues).toEqual([]);
    expect(source!.chapters.map((c) => c.id)).toEqual(['tst.c1', 'tst.c2']);
    expect(validateSource(source!)).toEqual([]);
  });
  it('reports invalid chapter references: a listed chapter with no file, and a file nobody lists', () => {
    const b = book();
    b.chapterOrder.push('tst.c9');
    expect(assembleSource(b, files()).issues.map((i) => i.code)).toEqual(['invalid-chapter-ref']);
    const b2 = book();
    b2.chapterOrder = ['tst.c1'];
    expect(assembleSource(b2, files()).issues[0].message).toMatch(/left out of the book/);
    const b3 = book();
    b3.chapterOrder.push('tst.c1');
    expect(assembleSource(b3, files()).issues.map((i) => i.code)).toContain('duplicate-id');
    const dup = [...files(), files()[0]];
    expect(assembleSource(book(), dup).issues.map((i) => i.code)).toContain('duplicate-id');
  });
});

describe('bookmark migration across revisions', () => {
  // Old book: pages a1..a4. Each case builds a new revision and asks where the old ids land.
  const oldIds = ['bk.a1', 'bk.a2', 'bk.a3', 'bk.a4'];
  const source = (starts: { id: string; replaces?: string[] }[]): BookSource => ({
    ...make(),
    bookId: 'bk',
    chapters: [
      {
        id: 'bk.c1',
        title: 'चाचणी',
        pageStart: { id: starts[0].id, replaces: starts[0].replaces },
        blocks: starts.slice(1).map((s, i) => ({ id: `bk.b${i}`, kind: 'paragraph' as const, text: `चाचणी परिच्छेद ${i}`, pageStart: { id: s.id, replaces: s.replaces } })),
        sections: [],
      },
    ],
  });
  const build = (starts: { id: string; replaces?: string[] }[]) => buildPageManifest(source(starts));

  it('page id unchanged: kept', () => {
    const m = build(oldIds.map((id) => ({ id })));
    expect(oldIds.map((id) => resolveBookmark(m, id).status)).toEqual(['kept', 'kept', 'kept', 'kept']);
  });
  it('page id renamed: moved to the new id', () => {
    const m = build([{ id: 'bk.a1' }, { id: 'bk.n2', replaces: ['bk.a2'] }, { id: 'bk.a3' }, { id: 'bk.a4' }]);
    expect(resolveBookmark(m, 'bk.a2')).toEqual({ status: 'moved', pageId: 'bk.n2', from: 'bk.a2' });
  });
  it('one old page split into several: ambiguous, never moved by guess', () => {
    const m = build([{ id: 'bk.a1' }, { id: 'bk.a2x', replaces: ['bk.a2'] }, { id: 'bk.a2y', replaces: ['bk.a2'] }, { id: 'bk.a3' }, { id: 'bk.a4' }]);
    expect(resolveBookmark(m, 'bk.a2')).toEqual({ status: 'ambiguous', candidates: ['bk.a2x', 'bk.a2y'], from: 'bk.a2' });
  });
  it('a split that keeps the old id on one part: the bookmark stays where it was', () => {
    const m = build([{ id: 'bk.a1' }, { id: 'bk.a2' }, { id: 'bk.a2b' }, { id: 'bk.a3' }, { id: 'bk.a4' }]);
    expect(resolveBookmark(m, 'bk.a2')).toEqual({ status: 'kept', pageId: 'bk.a2' });
  });
  it('several old pages merged into one: each moves to it', () => {
    const m = build([{ id: 'bk.a1' }, { id: 'bk.m', replaces: ['bk.a2', 'bk.a3'] }, { id: 'bk.a4' }]);
    expect(resolveBookmark(m, 'bk.a2')).toMatchObject({ status: 'moved', pageId: 'bk.m' });
    expect(resolveBookmark(m, 'bk.a3')).toMatchObject({ status: 'moved', pageId: 'bk.m' });
  });
  it('page removed entirely: removed', () => {
    const m = build([{ id: 'bk.a1' }, { id: 'bk.a3' }, { id: 'bk.a4' }]);
    expect(resolveBookmark(m, 'bk.a2')).toEqual({ status: 'removed', from: 'bk.a2' });
  });
  it('migrates a whole list: keeps the order, merges duplicates, sets ambiguous and removed aside', () => {
    const m = build([{ id: 'bk.a1' }, { id: 'bk.m', replaces: ['bk.a2', 'bk.a3'] }, { id: 'bk.s1', replaces: ['bk.a4'] }, { id: 'bk.s2', replaces: ['bk.a4'] }]);
    const out = migrateBookmarks(m, ['bk.a3', 'bk.a1', 'bk.a2', 'bk.a4', 'bk.zz']);
    expect(out.ids).toEqual(['bk.m', 'bk.a1']); // a3 and a2 both land on bk.m, once
    expect(out.needsChoice.map((r) => r.from)).toEqual(['bk.a4']);
    expect(out.removed.map((r) => r.from)).toEqual(['bk.zz']);
  });
});
