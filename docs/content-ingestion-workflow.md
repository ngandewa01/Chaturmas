# Content ingestion workflow

For entering the real book later. **Nothing here starts until the right to digitise and distribute the text is
confirmed in writing** (see step 0). No text may be copied from the internet; the physical book is the only source.
Examples below are artificial.

```
 0 rights ─▶ 1 set up files ─▶ 2 transcribe a chapter ─▶ 3 validate ─▶ 4 review vs book ─▶ 5 accept (revision++) ─▶ 6 build pages
                                        ▲                      │ errors                     │ differences
                                        └──────────────────────┴────────────────────────────┘
```

## 0. Rights

Set `rights.status` to `confirmed` only when the holder has granted permission to digitise and distribute, with
`holder`, `basis` (for example "written permission, letter dated ..."), `confirmedBy` and `confirmedOn`. Until then
the source may exist for private checking but `validateForRelease` refuses it, and it must not ship in a build.

## 1. Files

```
content/book/book.json              schemaVersion, bookId, title, language, isTestContent: false, rights, revision, chapterOrder[]
content/book/chapters/<id>.json     one SourceChapter per file
```

Chapter order lives in `chapterOrder`, not in file names. UTF-8, NFC, no BOM. Do not edit `src/content/pageManifest.ts`
output by hand: pages are generated.

## 2. Transcribing

- Type or scan-and-correct from the physical book, one chapter file at a time. Keep the book's own paragraphs, verse
  line breaks and list items.
- Give every chapter, section and block a stable id (`<book>.<chapter>.<n>`), never reused. Do not number by position
  in a way that a later insertion would disturb: ids are labels, not counters.
- Mark the block that starts each printed page with `pageStart { id, label }`, `label` being the number printed in the
  book. Count the blocks on that physical page (headings included) and record `expectedBlocks`.
- Do not "fix" the book: spelling, punctuation and wording follow the book, even where unusual. Editorial notes are
  `note` blocks with a named approver, and only if explicitly supplied.

## 3. Validate before import

`npx jest src/__tests__/contentfiles.test.ts src/__tests__/contentsource.test.ts` assembles the files, runs
`validateSource` and builds and re-checks the pages. The same test runs in CI on every push, so a broken source cannot
be merged unnoticed. It catches: duplicate or missing ids, empty blocks, invalid chapter references, wrong ordering,
missing page mappings, wrong block counts (omitted or extra text), repeated paragraphs and malformed Unicode. It
cannot catch a misread word; step 4 does.

## 4. Review against the book

A second person reads each page against the physical page and, when it matches, adds
`verified { by, on }` to that `pageStart`. Corrections go back to step 2.

## 5. Accepting a change and tracking revisions

Each accepted change to the text bumps `revision.number` and writes a `revision.note`. Before accepting, compare the
new source with the old (`compareRevisions`): added, removed and changed blocks are listed, and any page id that
disappeared without a `replaces` entry is reported, because bookmarks would break. Git keeps the full history; the
revision number and `contentHash` identify exactly which text a build holds (the manifest records both).

## 6. Build

`buildPageManifest(source)` generates the pages; the reader consumes the manifest. Keeping the source in `content/` and
the generated manifest in memory (or a generated file, never committed by hand) keeps the two apart.

## Release gate

`validateForRelease` must be empty before real text goes into a release build: not test content, rights confirmed in
full, every page with `expectedBlocks` and a sign-off. A release that is not on this list is a test build.
