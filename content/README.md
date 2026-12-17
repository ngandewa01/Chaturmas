# Book source

The real book source, as JSON. Rights rest on the owner's statement only (see `docs/CONTENT_SOURCE_AND_RIGHTS.md`), and nothing here
has been reviewed against the physical book, so nothing here may ship until `validateForRelease` is clean. The app does not load
these files yet.

```
content/book/book.json              book-level data, rights, revision, chapterOrder
content/book/chapters/<id>.json     one file per chapter (currently only main.fm: the contents page, printed page ५)
```

`src/__tests__/contentfiles.test.ts` validates whatever is here on every test run (and in CI). Nothing in this folder is ever
generated; the reader's pages are built from it. Process: `docs/content-ingestion-workflow.md`.
