# Book source (not yet started)

This folder is where the real book source goes, as JSON, **only after** the right to digitise and distribute the
text is confirmed. It is empty on purpose. See `docs/content-ingestion-workflow.md` and the rights record `docs/CONTENT_SOURCE_AND_RIGHTS.md`.

```
content/book/book.json              book-level data, rights, revision, chapterOrder
content/book/chapters/<id>.json     one file per chapter
```

`src/__tests__/contentfiles.test.ts` validates whatever is here on every test run (and in CI). No file here
means there is no real content yet. Nothing in this folder is ever generated; the reader's pages are built from it.
