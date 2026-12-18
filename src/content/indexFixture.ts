import type { BookManifest } from './pageManifest';
import type { IndexItem } from './bookIndex';

/**
 * DESIGN FIXTURE. This is not the book's index and none of it is book content: the titles are invented stand-ins, marked
 * as samples, so the index screen can be designed and tested with several parts and nested sections before the complete
 * printed index has been transcribed. It is used only by tests and by a design preview build
 * (EXPO_PUBLIC_INDEX_FIXTURE=1), and the screen then shows a banner saying so. A normal build never reads it.
 */
const entry = (id: string, n: number, page: string, pageId?: string): IndexItem => ({ id: `fixture.${id}`, title: `[नमुना] नोंद ${n}`, page, ...(pageId ? { pageId } : {}) });

/** Two parts, one with sections nested two deep; the last entry of each has no page in the app (pending). */
export function designFixtureIndex(manifest: BookManifest): IndexItem[] {
  const ids = manifest.pages.map((p) => p.id);
  const at = (i: number) => (ids.length > 0 ? ids[Math.min(i, ids.length - 1)] : undefined);
  return [
    {
      id: 'fixture.part1',
      title: '[नमुना] भाग १',
      children: [
        entry('e1', 1, '१', at(0)),
        {
          id: 'fixture.part1.sec1',
          title: '[नमुना] विभाग अ',
          children: [
            entry('e2', 2, '४', at(1)),
            { id: 'fixture.part1.sec1.sub', title: '[नमुना] उपविभाग', children: [entry('e3', 3, '७', at(2)), entry('e4', 4, '९', at(3))] },
          ],
        },
        entry('e5', 5, '१२'),
      ],
    },
    {
      id: 'fixture.part2',
      title: '[नमुना] भाग २',
      children: [entry('e6', 6, '१५', at(4)), { id: 'fixture.part2.sec1', title: '[नमुना] विभाग ब', children: [entry('e7', 7, '१८'), entry('e8', 8, '२०')] }],
    },
  ];
}
