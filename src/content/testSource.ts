import type { BookSource } from './bookSource';

/**
 * TEST CONTENT. Artificial and deliberately obvious: every title and line says "चाचणी" (test), none of it is
 * from the book, and none of it is religious text. It exists so the reader and the content pipeline can be
 * exercised end to end with every block type: two chapters, nested sections, paragraphs on different pages, a
 * list, a verse-like block, an editorial note and a placeholder. It can never be released (isTestContent).
 *
 *   p001  chapter 1 heading, paragraph
 *   p002  section "अ" heading, paragraph, list
 *   p003  sub-section heading (nested), verse-like block, editorial note
 *   p004  chapter 2 heading, paragraph, placeholder
 *   p005  section heading, paragraph
 */
export const TEST_SOURCE: BookSource = {
  schemaVersion: 1,
  bookId: 'main',
  title: 'संपूर्ण चातुर्मास',
  language: 'mr',
  isTestContent: true,
  rights: { status: 'unconfirmed' },
  revision: { number: 2, date: '2026-12-18', note: 'artificial test content for every block type' },
  chapters: [
    {
      id: 'main.c01',
      title: 'चाचणी प्रकरण १ (नमुना)',
      number: 1,
      pageStart: { id: 'main.p001', label: '1', expectedBlocks: 2 },
      blocks: [{ id: 'main.b001', kind: 'paragraph', text: 'चाचणी परिच्छेद एक. हा केवळ चाचणीसाठीचा कृत्रिम मजकूर आहे; पुस्तकातील नाही.' }],
      sections: [
        {
          id: 'main.s01',
          title: 'चाचणी विभाग अ',
          pageStart: { id: 'main.p002', label: '2', expectedBlocks: 3 },
          blocks: [
            { id: 'main.b002', kind: 'paragraph', text: 'चाचणी परिच्छेद दोन. वेगळ्या पानावरील वेगळा कृत्रिम परिच्छेद.' },
            { id: 'main.b003', kind: 'list', ordered: true, items: ['चाचणी मुद्दा एक', 'चाचणी मुद्दा दोन', 'चाचणी मुद्दा तीन'] },
          ],
          sections: [
            {
              id: 'main.s01a',
              title: 'चाचणी उपविभाग',
              pageStart: { id: 'main.p003', label: '3', expectedBlocks: 3 },
              blocks: [
                { id: 'main.b004', kind: 'verse', lines: ['चाचणी ओळ एक — कृत्रिम', 'चाचणी ओळ दोन — कृत्रिम'] },
                { id: 'main.b005', kind: 'note', text: 'ही चाचणीसाठीची कृत्रिम संपादकीय टीप आहे; ती पुस्तकाचा भाग नाही.', approvedBy: 'चाचणी', approvedOn: '2026-12-18' },
              ],
              sections: [],
            },
          ],
        },
      ],
    },
    {
      id: 'main.c02',
      title: 'चाचणी प्रकरण २ (नमुना)',
      number: 2,
      pageStart: { id: 'main.p004', label: '4', expectedBlocks: 3 },
      blocks: [
        { id: 'main.b006', kind: 'paragraph', text: 'चाचणी परिच्छेद तीन. दुसऱ्या चाचणी प्रकरणातील कृत्रिम परिच्छेद.' },
        { id: 'main.b007', kind: 'placeholder' },
      ],
      sections: [
        {
          id: 'main.s02',
          title: 'चाचणी विभाग ब',
          pageStart: { id: 'main.p005', label: '5', expectedBlocks: 2 },
          blocks: [{ id: 'main.b008', kind: 'paragraph', text: 'चाचणी परिच्छेद चार. शेवटच्या चाचणी पानावरील कृत्रिम परिच्छेद.' }],
          sections: [],
        },
      ],
    },
  ],
};
