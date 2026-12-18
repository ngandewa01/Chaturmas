import type { BookManifest } from './pageManifest';
import { resolveIndex, type IndexItem } from './bookIndex';

export interface ActiveIndex {
  items: IndexItem[];
  /** True only for the design preview: the items are samples, not the book's index. */
  fixture: boolean;
}

/** The index the app shows: the book's own, or (design preview builds only, EXPO_PUBLIC_INDEX_FIXTURE=1) the labelled design fixture. */
export function chooseIndex(manifest: BookManifest, flag: string | undefined): ActiveIndex {
  if (flag !== '1') return { items: resolveIndex(manifest), fixture: false };
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { designFixtureIndex } = require('./indexFixture') as typeof import('./indexFixture');
  return { items: designFixtureIndex(manifest), fixture: true };
}
