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

The state of every fact below is kept in `docs/CONTENT_SOURCE_AND_RIGHTS.md`; the first chapter intake (end of this file) does not start until that record's rights section is complete.


Set `rights.status` to `confirmed` only when the holder has granted permission to digitise and distribute, with
`holder`, `basis` (for example "written permission, letter dated ..."), `confirmedBy`, `confirmedOn` and a `scope` that states, separately, that digitisation, in-app reproduction and commercial
distribution are each covered. Until then
the source may exist for private checking but `validateForRelease` refuses it, and it must not ship in a build.

## 1. Files

```
content/book/book.json              schemaVersion, bookId, title, language, isTestContent: false, rights, edition, revision, chapterOrder[]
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
full with their scope, the physical source recorded (`edition.transcribedFrom`), every page with `expectedBlocks` and a sign-off. A release that is not on this list is a test build.

## First-chapter intake (repeatable for every chapter)

Nothing here starts until `docs/CONTENT_SOURCE_AND_RIGHTS.md` shows the rights as confirmed in writing, with scope. Nothing in
it may be taken from the internet, from memory or from another edition; only the physical book is read.

1. **Receive.** The owner supplies the pages of one chapter (photographs or scans of the physical pages are working copies for
   the transcriber only: they are not stored in this repository, not shown in the app, and not scanned-page reading). Record
   in the intake log (below) the chapter, the printed page range, the copy used and the date received.
2. **Set up.** Fill `edition` in `book.json` from the title page and imprint exactly as printed; leave out anything the book
   does not state. Create the chapter file with ids that are labels (`<book>.<chapter>.<n>`), never counters.
3. **Transcribe** into Marathi Unicode (NFC), page by page, keeping the book's wording, spelling, punctuation, paragraph and verse
   line breaks and its own religious terms exactly, even where they look unusual. Do not correct, modernise, summarise or
   fill gaps. Mark anything unreadable in the intake log (never guess a word into the text). The printed page number goes in
   `pageStart.label`; the number of blocks on that physical page, headings included, in `expectedBlocks`.
4. **Map to blocks:** chapter and section titles as `title`; paragraphs; verse (`lines`) only where the book sets verse; lists
   only where the book lists; a `note` only where the owner explicitly supplies an editorial note and names the approver.
5. **Validate:** `npx jest src/__tests__/contentfiles.test.ts src/__tests__/contentsource.test.ts` (also run by CI).
   Fix every error; a count mismatch means text was omitted or added.
6. **Review (second person, against the physical page, word by word).** Check punctuation (danda, quotes), spelling, conjuncts
   and matras, numerals, and religious terminology against the book. Corrections go back to step 3. When a page matches, the
   reviewer's name and date go into that page's `verified { by, on }`. The transcriber may not verify their own pages.
7. **Sign-off.** The owner approves the chapter in the intake log (name, date). Bump `revision` with a note. Only then does
   a chapter count as accepted; it is still not release-ready until `validateForRelease` is empty for the whole book source.
8. **Build and look.** Run the reader test build with the chapter and compare each rendered page to the physical page.

Intake log (kept next to the rights record; one row per chapter): chapter | printed pages | copy used | received on | transcribed by |
reviewed by | owner sign-off | open questions. It starts empty: no chapter has been received.

