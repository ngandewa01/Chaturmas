import type { BookManifest } from './pageManifest';

export interface ContentsItem {
  title: string;
  /** The page number as printed, when the entry has one. */
  page?: string;
  /** The page of the app that holds it, when that printed page has been added. */
  pageId?: string;
}

/**
 * The entries of the book's printed contents, in order, each with the app page that starts at its printed page number
 * (if there is one yet). An entry whose page has not been added has no `pageId` and cannot be opened.
 */
export function contentsItems(manifest: BookManifest): ContentsItem[] {
  const byLabel = new Map(manifest.pages.filter((p) => p.label).map((p) => [p.label as string, p.id]));
  return manifest.pages
    .flatMap((p) => p.blocks)
    .flatMap((id) => manifest.blocks[id]?.entries ?? [])
    .map((e) => ({ title: e.title, page: e.page, pageId: e.page ? byLabel.get(e.page) : undefined }));
}
