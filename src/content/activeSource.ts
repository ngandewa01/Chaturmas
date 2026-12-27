import type { BookSource } from './bookSource';
import { TEST_SOURCE } from './testSource';

/**
 * Which source the reader shows. Anything but 'real' gives the artificial test source (the default for every build and
 * test). 'real' (EXPO_PUBLIC_BOOK_SOURCE=real at build time) is for preview builds of the unreviewed real files only.
 */
export function chooseSource(which: string | undefined, demoPages = false): BookSource {
  if (which !== 'real') return TEST_SOURCE;
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const real = (require('./realSource') as typeof import('./realSource')).loadRealSource();
  if (!demoPages) return real;
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  return (require('./demoPages') as typeof import('./demoPages')).withDemoPages(real);
}
