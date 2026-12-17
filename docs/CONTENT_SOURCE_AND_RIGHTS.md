# Content source and rights record

**Status: nothing has been received and no permission has been confirmed.** This file is the single place that records what the
book is, where the text comes from and who may let us use it. Every unknown stays "UNKNOWN" or "PENDING" until someone with
the physical book or the rights holder supplies it. Nothing here may be filled in from memory, the internet or a guess. Until the
rights section is complete the app contains only artificial test pages, and no real text may be added to this repository.

## 1. The book

Author, editor, publisher, edition, year and ISBN are **not needed** and are not recorded here or in the source.

| Item | Value |
|---|---|
| Title as printed | UNKNOWN. The app is named "संपूर्ण चातुर्मास" (Sampurn Chaturmas) as a working title; whether that is the exact printed title is unconfirmed |
| Language and script | Marathi, Devanagari (the app's schema: `mr`) |
| Chapters, printed pages | Partly seen, not yet reviewed: one photograph of the printed contents page was received (see the intake log). It shows the book numbers its pages in Devanagari digits and organises the contents as titled items with page numbers under a first part, not as numbered chapters. No title or page number from it has been entered into the source |

The source schema keeps only `edition.transcribedFrom` (section 2).

## 2. Source material used for transcription

| Item | Value |
|---|---|
| Physical copy to be transcribed from | PENDING (which copy, whose, where) |
| Form supplied (page photographs, scans, typed text) | PENDING |
| Who transcribes | PENDING |
| Who reviews against the book | PENDING (must be a different person from the transcriber) |
| Recorded in the source as | `edition.transcribedFrom`: required for release, currently unset |

Rules: only the physical book is a source. No text from websites, other editions or memory. Page images, if supplied, are working
copies for the transcriber: they are not committed here and not displayed in the app.

## 3. Rights

| Question | Answer | Evidence / reference |
|---|---|---|
| Rights holder (author, heirs, publisher, trust) | UNKNOWN | none |
| Is the book in copyright, or does the holder say it is free to use | UNKNOWN. Not assumed either way | none |
| Digitisation (typing the text) authorised | NO PERMISSION RECORDED | none |
| In-app reproduction (showing the text in the app) authorised | NO PERMISSION RECORDED | none |
| Commercial distribution authorised (store listing, and the planned ad-free purchase) | NO PERMISSION RECORDED | none |
| Form of the permission (letter, e-mail, agreement), date, who signed | PENDING | none |
| Conditions (attribution text, territories, term, revocation, edits allowed) | PENDING | none |
| Confirmed by (our side), date | PENDING | none |

The app does not claim any permission. In the source, `rights.status` is `unconfirmed`; it may be set to `confirmed` only with
`holder`, `basis` (the evidence: for example "written permission, letter dated ..."), `confirmedBy`, `confirmedOn` and a `scope` stating
that digitisation, in-app reproduction and commercial distribution are each covered. The permission document itself should be kept
by the owner; this repository records only its reference.

## 4. Review and approval

| Item | Status |
|---|---|
| Transcription reviewer(s) | PENDING |
| Reviewer for punctuation, spelling and religious terminology | PENDING |
| Per-page sign-off (`verified { by, on }`) | none yet: no page exists |
| Owner approval of each accepted chapter | none yet |
| Release approval | none: the book is not release-ready |

## 5. What the code enforces (`validateForRelease`, `src/content/validateSource.ts`)

A source is refused for release unless all of these hold: it is not test content (`test-content`); rights are confirmed with holder,
basis, confirmer and date (`rights`); the permission states all three scopes (`rights-scope`); the physical source is recorded
(`source-record`); every page has `expectedBlocks` counted from the book (`unchecked-page`) and a reviewer sign-off
(`unverified-page`). `validateSource` already refuses empty text, malformed Unicode, unapproved notes, placeholders in a real book,
duplicate ids, wrong page order and block-count mismatches. Tests: `src/__tests__/contentsource.test.ts`.

Gaps that remain, on purpose or for a later milestone:
- The check is not yet wired into the app or a build step. The app builds its pages from the artificial test source, which the check
  refuses (and which the reader labels "नमुना"). Connecting real files to the app must include calling `validateForRelease` and
  refusing to build a release when it reports anything.
- Printed page labels are optional: not every page of a book is numbered, so a missing label is not an error. Whether the book's pages
  and ours map one to one is a decision for the physical book.
- The code cannot check that a rights `basis` is true, or that a transcription is correct. Those are the human review steps.

## 6. Information still needed

**From the physical book:** the exact printed title; the contents page, chapter names and numbering; whether pages are numbered and
how (Devanagari or Latin digits); whether it has verse, lists, tables, footnotes, margin notes or illustrations; spelling conventions,
Sanskrit passages and danda and numeral usage; the page range of the first chapter to transcribe.

**From the rights holder:** who they are; a written statement of permission for digitisation, in-app reproduction and commercial
distribution (each separately); its date, signatory, conditions (attribution, territory, term, revocation); and whether editorial
notes may be added.

**From the owner:** which physical copy is the source; who transcribes and who reviews; who signs off each chapter; whether the
ad-free purchase is to go ahead (it decides whether commercial permission is needed).

See `docs/content-ingestion-workflow.md` for the process once these are supplied.

## 7. Intake log

| # | Item | Printed page | Copy used | Received on | Status |
|---|---|---|---|---|---|
| 1 | One photograph of the contents page ("अनुक्रमणिका"), a page of the physical book, taken at an angle | printed (५) | PENDING (which copy and whose) | 2026-12-17, from the owner | **Received, not transcribed.** Held as a working copy outside this repository. Transcription into the source waits for confirmed rights (section 3); the photo is only a reference and is not shown in the app |

Notes for the reviewer when transcription is allowed: the photo is at an angle and some Devanagari digits in the page-number columns
are hard to tell apart; each number must be checked against the physical page, not read from the photo alone. The contents page is
laid out in several columns, so the reading order and which page number belongs to which title must be confirmed from the book.
