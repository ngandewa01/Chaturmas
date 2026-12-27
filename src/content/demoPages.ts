import type { BookSource } from './bookSource';

/**
 * DEMONSTRATION PAGES. Two dummy pages added after the real files, only in a preview build made with
 * EXPO_PUBLIC_DEMO_PAGES=1, so the page turn can be tried while the book has no pages of its own yet. At least two are
 * needed: a single page has nothing to turn to. They are not book content: the chapter is marked `demo`, each page says
 * so, and the release check refuses a source that contains them. A normal build never reads this file.
 */
export function withDemoPages(source: BookSource): BookSource {
  return {
    ...source,
    chapters: [
      ...source.chapters,
      {
        id: 'demo',
        title: 'नमुना पाने',
        demo: true,
        pageStart: { id: 'demo.p1', expectedBlocks: 3 },
        blocks: [
          { id: 'demo.b1', kind: 'paragraph', text: 'हे नमुना पान आहे. पान उलटण्याची हालचाल पाहण्यासाठी ते येथे ठेवले आहे; ते पुस्तकातील पान नाही.' },
          { id: 'demo.b2', kind: 'paragraph', text: 'पान उलटून पहा.' },
        ],
        sections: [
          {
            id: 'demo.s2',
            title: 'नमुना पान दोन',
            pageStart: { id: 'demo.p2', expectedBlocks: 3 },
            blocks: [
              { id: 'demo.b3', kind: 'paragraph', text: 'हे दुसरे नमुना पान आहे. मागे जाऊन पहिले पान पुन्हा पहा.' },
              { id: 'demo.b4', kind: 'paragraph', text: 'हा मजकूर केवळ प्रयोगासाठी आहे आणि पुस्तकाचा भाग नाही.' },
            ],
            sections: [],
          },
        ],
      },
    ],
  };
}
