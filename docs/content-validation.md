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

`test-content`, `rights` (not confirmed, or confirmed without holder, basis, who and when), `unchecked-page` (no
`expectedBlocks`), `unverified-page` (no sign-off). Run after `validateSource` is clean.

## `validateManifest(manifest)` (generated pages)

Duplicate page or chapter ids, a page naming an unknown chapter or block, chapters out of order, empty pages, a block
on two pages (repeated) or on none (omitted), and pages not keeping source order. `buildPageManifest` refuses a source
with errors (`SourceInvalid`), and the tests re-run `validateManifest` on what it generates.

## Not detectable by software

A word read wrongly from the book, a paragraph that is complete but belongs elsewhere, or a page that is consistent but
not the book's page. That is what the page-by-page review against the physical book and the recorded block counts are
for. Nothing here proves the text is right.
