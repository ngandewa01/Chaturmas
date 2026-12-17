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
                                                        BookManifest        src/content/pageManifest.ts  (generated)
                                                            │ page ids, chapters, blocks
                                                            ▼
                    reader: fixed pages · bookmarks (page id) · Aa settings · page curl   (UI unchanged)
```

Source text and generated pages are separate: the manifest is never edited by hand and is rebuilt from the source.
Today the reader's three placeholder pages are generated from `TEST_SOURCE` this way, which exercises the whole
chain with no real content.

## Content schema (`bookSource.ts`, schemaVersion 1)

```
BookSource
 ├─ bookId, title, language "mr", schemaVersion
 ├─ isTestContent        true only for artificial data; can never be released
 ├─ rights               { status unconfirmed|confirmed, holder, basis, confirmedBy, confirmedOn }
 ├─ revision             { number ≥ 1, date, note }
 └─ chapters[]           SourceChapter { id, title, number?, pageStart?, blocks[], sections[] }
        └─ sections[]    Section { id, title, pageStart?, blocks[], sections[] }   (nested as deep as needed)
              └─ blocks[]   paragraph { text } | list { ordered, items[] } | verse { lines[] }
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
| Page ids across revisions | Authored once, never reused or renumbered. If a later revision splits, merges or renames a page, the new page lists the old ids in `replaces`; `resolvePageId` moves an old bookmark to it, and `compareRevisions` lists pages that would be orphaned. |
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
| `src/content/buildPages.ts` | `buildPageManifest`, `contentHash`, `resolvePageId` |
| `src/content/revisions.ts` | `compareRevisions` |
| `src/content/pageManifest.ts` | The generated shape the reader consumes, `validateManifest` |
| `src/content/testSource.ts` | Artificial test source behind the reader's placeholder pages |

See `docs/content-ingestion-workflow.md` and `docs/content-validation.md`.

## Decisions that need the physical book

1. Whether digitisation and distribution are permitted, by whom, and the written basis (`rights`).
2. The real chapter and section structure, titles and numbering (nothing here assumes any).
3. Whether the book has verse, lists or tables, and how verse line breaks are to be kept.
4. The printed page numbers and whether our pages are the book's pages one to one.
5. Whether the book has footnotes, marginal notes, illustrations or tables that need block kinds not yet in the schema.
6. Orthography questions: spelling conventions, Sanskrit passages, danda characters and numerals (Devanagari or Latin).
7. Who verifies pages against the book, and how many people.
