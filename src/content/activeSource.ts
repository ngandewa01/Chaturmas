import type { BookSource } from './bookSource';
import { TEST_SOURCE } from './testSource';

/**
 * Which source the reader shows. Anything but 'real' gives the artificial test source (the default for every build and
 * test). 'real' (EXPO_PUBLIC_BOOK_SOURCE=real at build time) is for preview builds of the unreviewed real files only.
 */
export function chooseSource(which: string | undefined): BookSource {
  if (which !== 'real') return TEST_SOURCE;
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  return (require('./realSource') as typeof import('./realSource')).loadRealSource();
}
