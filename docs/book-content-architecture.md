# Book content architecture (M2.23)

Everything here is structure and checks. **No book text exists in the repository**, no chapter list or index is
assumed, and the only data is artificial test data (`src/content/testSource.ts`, and "चाचणी" examples in tests).
The physical book is the authority for every word, title and page boundary.

## Layers

```
 physical book ──(transcribed later, rights confirmed)──▶ SOURCE        content/book/*.json   (authored, reviewed)
                                                            │ assembleSource  (book.json + chapter files)
                                                            │ validateSource  (errors stop everything)
                                                            ▼
                                                        BookSource          src/content/bookSource.ts
                                                            │ buildPageManifest  (pure, deterministic)
                                                            ▼
                                                        BookManifest        src/content/pageManifest.ts  (generated: BOOK_MANIFEST)
                                                            │ page count · page ids · blocks · chapters
                                  ┌─────────────────────────┴──────────────────────────┐
                                  ▼                                                      ▼
              READER RENDERING  src/components/PageBlocks.tsx              NAVIGATION + BOOKMARK STATE
              one view per block, in order                                 page index ↔ page id (manifest.pages[i].id)
              (heading · paragraph · list · verse · note · placeholder)    scrubber / prev / next use pages.length
                                                                           bookmarks store the page id
                                                                                   │ on a new revision
                                                                                   ▼
                                                                          bookmarkMigration.ts (kept · moved · ambiguous · removed)
```

Source text and generated pages are separate: the manifest is never edited by hand and is rebuilt from the source.
Today the reader's five pages are generated from `TEST_SOURCE` this way (M2.24): the reader draws the generated
blocks, so the whole chain runs with no real content.

## Content schema (`bookSource.ts`, schemaVersion 1)

```
BookSource
 ├─ bookId, title, language "mr", schemaVersion
 ├─ isTestContent        true only for artificial data; can never be released
 ├─ rights               { status unconfirmed|confirmed, holder, basis, confirmedBy, confirmedOn, scope { digitisation, inAppReproduction, commercialDistribution } }
 ├─ edition?             { transcribedFrom? }  what the text was read from (required for release); no author or publisher data
 ├─ revision             { number ≥ 1, date, note }
 └─ chapters[]           SourceChapter { id, title, number?, pageStart?, blocks[], sections[] }
        └─ sections[]    Section { id, title, pageStart?, blocks[], sections[] }   (nested as deep as needed)
              └─ blocks[]   paragraph { text } | list { ordered, items[] } | verse { lines[] } | contents { entries[{ title, page? }] }
                            | note { text, approvedBy, approvedOn } | placeholder (test only)
```

- Any block may carry `pageStart { id, label?, expectedBlocks?, verified?, replaces? }` to begin a page, and
  `allowRepeat` for text the book genuinely repeats (a refrain).
- Chapter and section **titles become heading blocks** (`<id>.h`), so they sit on pages and are counted like text.
- A book does not have to use sections, lists or verse. The schema allows them "where actually present"; none is
  required, and none is assumed.
- Editorial notes exist only for text supplied and approved by a named person.
- Text is Unicode Marathi in NFC form. Ids are lower-case letters, digits and dots, unique across the whole source.

Example (artificial):

```json
{ "id": "tst.c1", "title": "चाचणी प्रकरण एक", "number": 1,
  "pageStart": { "id": "tst.p1", "label": "१", "expectedBlocks": 3 },
  "blocks": [ { "id": "tst.b1", "kind": "paragraph", "text": "चाचणी परिच्छेद एक." },
              { "id": "tst.b2", "kind": "list", "ordered": true, "items": ["चाचणी अ", "चाचणी ब"] } ],
  "sections": [] }
```

## Pagination

Pages are **fixed and authored**: a page is exactly the run of blocks from one `pageStart` to the next, which
should be the physical book's own page. `buildPageManifest` is a pure function of the source (same source, same
manifest, byte for byte). It takes no text size, text face, screen size or orientation.

| Situation | Behaviour |
|---|---|
| Text size, line spacing or text face changes | Pages, page ids and block order do not change. The text reflows **inside** its page; if it no longer fits, the page body scrolls (`OVERFLOW_POLICY = scroll-inside-page`). Nothing is clipped, moved to another page or split. |
| Chapter boundary | A chapter's heading is its first block; the page that holds it is the chapter's first page. A page belongs to the chapter of its first block. A chapter may start mid-page only if the book does (then the page's `chapterId` is the earlier chapter's). |
| Bookmark | Stores the page id (`tst.p2`), never the index or the revision. |
| Page ids across revisions | Authored once, never reused or renumbered. A changed page lists the old ids it replaces; see **Bookmark migration** below. |
| No duplicate or missing text | Every block is on exactly one page (checked on the source and on the generated manifest). `expectedBlocks`, counted from the physical page, catches an omitted or extra block. |

Not built, and not needed for fixed pagination: a reflowing mode that re-splits pages by text size. If it is ever
wanted, it must derive sub-page ids from the authored page id (for example `p012#2`) and bookmarks must still store
the authored id.

## Where things are

| File | Role |
|---|---|
| `src/content/bookSource.ts` | Source types, `flattenSource`, heading ids |
| `src/content/validateSource.ts` | `validateSource`, `validateForRelease`, `textProblems` |
| `src/content/assemble.ts` | `BookFile` and chapter files joined with reference checks |
| `src/content/buildPages.ts` | `buildPageManifest`, `contentHash` |
| `src/content/revisions.ts` | `compareRevisions` |
| `src/content/pageManifest.ts` | The generated shape the reader consumes, `validateManifest` |
| `src/content/bookmarkMigration.ts` | `resolveBookmark`, `migrateBookmarks`: where an old bookmark lands |
| `src/content/testSource.ts` | Artificial test source: the book the reader shows until real content exists |
| `src/components/PageBlocks.tsx` | Draws one generated page, block by block |

See `docs/content-ingestion-workflow.md` and `docs/content-validation.md`.

## Decisions that need the physical book

1. Whether digitisation, in-app reproduction and commercial distribution are each permitted, by whom, and the written basis (`rights`); and what the text is read from (`edition.transcribedFrom`). Tracked in `docs/CONTENT_SOURCE_AND_RIGHTS.md`.
2. The real chapter and section structure, titles and numbering (nothing here assumes any).
3. Whether the book has verse, lists or tables, and how verse line breaks are to be kept.
4. The printed page numbers and whether our pages are the book's pages one to one.
5. Whether the book has footnotes, marginal notes, illustrations or tables that need block kinds not yet in the schema.
6. Orthography questions: spelling conventions, Sanskrit passages, danda characters and numerals (Devanagari or Latin).
7. Who verifies pages against the book, and how many people.

## Bookmark migration across revisions

A bookmark stores a page id. When a new revision changes the pages, `resolveBookmark(manifest, oldId)` decides where it
goes. The rule is deterministic, and a bookmark is **never moved to a page the book does not clearly say it became**.

| Case in the new revision | How it is written | Result |
|---|---|---|
| Page id unchanged | the id is still a page | `kept` |
| Page renamed | the new page has `replaces: [old]` | `moved` to it |
| Old page split, the old id kept on one part | the old id is still a page | `kept` (stays where it was) |
| Old page split, old id gone | two or more new pages list the old id in `replaces` | `ambiguous`: `candidates` are returned, nothing is chosen. The app must ask the reader or drop the bookmark |
| Several old pages merged | one new page lists all of them in `replaces` | each `moved` to that page |
| Page removed entirely | no page has the id or replaces it | `removed` |

`migrateBookmarks` applies this to a list: kept and moved ids come back in the original order without duplicates, and
the ambiguous and removed ones are set aside to show the user. Bookmarks are in memory only today (persistence arrives
later), so this is not yet wired to a stored list; it is tested and ready for when they are saved.

## Reader integration (M2.24)

The reader reads **only the generated manifest** (`BOOK_MANIFEST`): its page count, the page ids it bookmarks, the
chapter headings and the blocks of each page come from there. Nothing in the reader names a chapter, a page or a
sentence. Test content is labelled on every page ("नमुना पान N") while `isTestContent` is set.


## The printed index (M2.31)

The printed contents is the book's **index**: a screen of its own (`/toc`, अनुक्रमणिका), never a reader page.

- **Source.** A chapter marked `"matter": "index"` holds only `contents` blocks (entries of `{ title, page? }`, as printed; `page` left out
  when the book gives an entry no number). Its sections nest as the source nests them: that nesting, and only that, is the index hierarchy.
  It is never guessed from the indentation of the printed page. `validateSource` refuses a contents table outside an index chapter, anything
  else inside one (`index-structure`), empty entries, a page that is not a number, and page numbers that go backwards.
- **Manifest.** `buildPageManifest` leaves index chapters out of `pages`, `chapters` and `source`, so the reader shows book text only, and
  puts them in `manifest.index` (`IndexNode[]`: `{ id, title, page?, children? }`; an entry's id is `<contents block id>#<position>`).
  There is no second content source: the index is derived from the same files and the same manifest.
- **Opening.** `resolveIndex` (`src/content/bookIndex.ts`) gives an entry the stable id of the page whose printed label equals its page. A
  page that is not in the app, or a label carried by more than one page, leaves the entry *pending* (shown, not openable). Nothing is guessed.
- **Label sequences.** Bracketed front-matter labels such as "(५)" and the body's plain numbers are two sequences; each ascends on its own.
- **Design fixture.** `src/content/indexFixture.ts` holds invented, `[नमुना]`-marked entries for design and tests only. A normal build never reads
  it; `EXPO_PUBLIC_INDEX_FIXTURE=1` shows it behind a banner saying it is not the book's index.

See `docs/M2.31-index-screen.md` for the screen.
