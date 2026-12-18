# Content validation

Two functions in `src/content/validateSource.ts`, both returning a list of `{ code, at, message }` (empty means clean),
plus `validateManifest` for the generated pages. All are covered by `src/__tests__/contentsource.test.ts`.

## `validateSource(source)`: is the source consistent?

| Code | Catches |
|---|---|
| `unsupported-schema`, `bad-language`, `bad-revision` | wrong schema version, language not `mr`, revision number or date invalid |
| `missing-id` | a chapter, section, block or page start with no id |
| `bad-id` | an id that is not lower-case letters, digits and dots |
| `duplicate-id` | an id used twice across chapters, sections, blocks, or a page id used twice |
| `empty-block` | blank paragraph, note, list item, verse line or title; a list or verse with nothing in it; a chapter or section with no content |
| `bad-text` | malformed Unicode (below) |
| `unapproved-note` | an editorial note without `approvedBy` and `approvedOn` |
| `placeholder-in-book` | a placeholder block in a source that is not test content |
| `bad-order` | chapter numbers not ascending; printed page labels not ascending or not numbers |
| `missing-page` | the first block of the book does not start a page (so blocks have no page) |
| `count-mismatch` | a page's `expectedBlocks` differs from its blocks: content omitted or extra |
| `bad-alias` | a page lists as `replaces` an id that is still a current page |
| `bad-verification` | `verified` without who and when |
| `repeated-text` | two blocks with the same text (after whitespace normalisation), unless `allowRepeat` |

Malformed text (`textProblems`) means: not NFC; U+FFFD (damaged text); a lone surrogate; control characters; zero-width
space or byte-order mark; leading, trailing or repeated spaces; a zero-width joiner or non-joiner at the edge of a
word; or a Devanagari vowel sign, virama, nukta or anusvara with no letter before it. A joiner inside a word is
legitimate and allowed. It checks form only; it does not judge spelling.

## `assembleSource(book, chapterFiles)`

`invalid-chapter-ref` when `chapterOrder` lists a chapter with no file, or a file is not listed (it would silently be
left out of the book); `duplicate-id` for a chapter listed or provided twice.

## `validateForRelease(source)`

`test-content`, `rights` (not confirmed, or confirmed without holder, basis, who and when), `rights-scope` (confirmed, but the
permission does not state that it covers digitisation, in-app reproduction and commercial distribution, each separately; the
message names what is missing), `source-record` (no `edition.transcribedFrom`: what physical source the text was read from),
`unchecked-page` (no `expectedBlocks`), `unverified-page` (no sign-off). Run after `validateSource` is clean. The release gate is
not yet wired into a build: the app ships the artificial test source, which it refuses; whoever connects real files to the app
must call `validateForRelease` there (see `docs/CONTENT_SOURCE_AND_RIGHTS.md`).

## `validateManifest(manifest)` (generated pages)

Duplicate page or chapter ids, a page naming an unknown chapter or block, chapters out of order, empty pages, a block
on two pages (repeated) or on none (omitted), and pages not keeping source order. `buildPageManifest` refuses a source
with errors (`SourceInvalid`), and the tests re-run `validateManifest` on what it generates.

## Not detectable by software

A word read wrongly from the book, a paragraph that is complete but belongs elsewhere, or a page that is consistent but
not the book's page. That is what the page-by-page review against the physical book and the recorded block counts are
for. Nothing here proves the text is right.

## Reading the generated pages: what is tested (M2.24)

| Test | Proves |
|---|---|
| `pageblocks.test.tsx` "draws every block of every page" | for each page the drawn block ids equal the page's blocks in order, and across all pages equal `manifest.source`: none omitted, none repeated |
| same file, headings, list, verse, note, placeholder | each block kind is drawn as specified; the editorial note is muted and labelled; headings scale with the text size |
| same file, "never silently omits" | a block of an unknown kind is shown as a marker and still counted |
| same file, "reflows inside the page" | with a different size, spacing and face the page holds the same blocks in the same order |
| `reader.test.tsx` "uses the generated pages" | page count, chapter headings, scrubber span and bookmark ids come from the manifest; a size or face change keeps the page and its bookmark |
| `contentsource.test.ts` "bookmark migration" | kept, renamed, split (ambiguous), split with the id kept, merged and removed cases, and a whole list |

`validateSource` also stops a source that would produce an empty page or a wrong block count from ever becoming pages.

## Contents tables and page labels (M2.31)

`contents` blocks: `empty-block` (no entries, or an empty title), `bad-text` (malformed text, or a page that is not a number), `bad-order`
(a page number lower than the one before). Page labels: a label in brackets, "(५)", belongs to the front-matter sequence and plain numbers
to the body; each sequence must ascend, so a front-matter page and a body page can both be numbered 5 without clashing.
