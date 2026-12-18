import React from 'react';
import { cleanup, fireEvent, render, waitFor } from '@testing-library/react-native';
import { router } from 'expo-router';
import { IndexScreen } from '@/screens/IndexScreen';
import { BookmarksProvider } from '@/state/BookmarksProvider';
import { ReaderRepo } from '@/persistence/readerStore';
import { BOOK_MANIFEST, type IndexNode } from '@/content/pageManifest';
import { resolveIndex } from '@/content/bookIndex';
import { designFixtureIndex } from '@/content/indexFixture';
import { ThemeProvider } from '@/theme/ThemeProvider';

jest.mock('@expo/vector-icons', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { Text: RNText } = require('react-native');
  return { Ionicons: (props: { name: string }) => <RNText>{props.name}</RNText> };
});
jest.mock('expo-router', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { useEffect } = require('react');
  return { router: { push: jest.fn(), back: jest.fn() }, useFocusEffect: (cb: () => void) => useEffect(cb, [cb]) };
});

afterEach(async () => {
  await cleanup();
  (router.push as jest.Mock).mockClear();
});

const NODES: IndexNode[] = [
  {
    id: 'a',
    title: 'पहिला भाग',
    children: [
      { id: 'a#0', title: 'चाचणी एक', page: '1' },
      { id: 'a.s', title: 'उपविभाग', children: [{ id: 'a#1', title: 'चाचणी तीन', page: '3' }, { id: 'a#2', title: 'चाचणी नऊ', page: '9' }] },
    ],
  },
  { id: 'b', title: 'दुसरा भाग', children: [{ id: 'b#0', title: 'चाचणी पाच', page: '5' }] },
];
const manifest = { ...BOOK_MANIFEST, index: NODES };

async function setup(opts: { items?: ReturnType<typeof resolveIndex>; fixture?: boolean; position?: string; bookmarks?: string[]; man?: typeof manifest } = {}) {
  const man = opts.man ?? manifest;
  const mem = new Map<string, string>();
  const repo = new ReaderRepo({ getItem: async (k) => mem.get(k) ?? null, setItem: async (k, v) => void mem.set(k, v) }, BOOK_MANIFEST, 'main');
  await repo.load();
  for (const id of opts.bookmarks ?? []) repo.toggleBookmark(id);
  if (opts.position) repo.setPosition(opts.position);
  const q = await render(
    <ThemeProvider initial="light">
      <BookmarksProvider repo={repo}>
        <IndexScreen manifest={man} items={opts.items ?? resolveIndex(man)} fixture={opts.fixture} />
      </BookmarksProvider>
    </ThemeProvider>,
  );
  await waitFor(() => expect(q.getByText('अनुक्रमणिका')).toBeTruthy());
  return { q, repo };
}

describe('the index screen', () => {
  it('shows the title, the count, and opens the first part (nothing is being read)', async () => {
    const { q } = await setup();
    expect(q.getByText('अनुक्रमणिका')).toBeTruthy();
    expect(q.getByText('संपूर्ण चातुर्मास')).toBeTruthy(); // the book, under the screen title
    expect(q.getByTestId('index-count').props.children).toBe('4 नोंदी');
    expect(q.getByText('चाचणी एक')).toBeTruthy();
    expect(q.queryByText('चाचणी पाच')).toBeNull(); // the second part is closed
    expect(q.queryByTestId('index-continue')).toBeNull();
  });

  it('opens an entry in the reader on its own page, by the stable page id', async () => {
    const { q } = await setup();
    await fireEvent.press(q.getByTestId('index-entry-a#0'));
    expect(router.push).toHaveBeenCalledWith({ pathname: '/reader', params: { page: 'main.p001' } });
    await fireEvent.press(q.getByTestId('index-group-b'));
    await fireEvent.press(q.getByTestId('index-entry-b#0'));
    expect(router.push).toHaveBeenLastCalledWith({ pathname: '/reader', params: { page: 'main.p005' } });
  });

  it('opens an entry nested two parts deep on the right page', async () => {
    const { q } = await setup({ position: 'main.p003' }); // the section holding the position is open
    await fireEvent.press(q.getByTestId('index-entry-a#1'));
    expect(router.push).toHaveBeenCalledWith({ pathname: '/reader', params: { page: 'main.p003' } });
  });

  it('shows an entry whose page is not in the app as pending, and pressing it does nothing', async () => {
    const { q } = await setup({ position: 'main.p003' });
    const pending = q.getByTestId('index-entry-a#2');
    expect(pending.props.accessibilityState).toEqual(expect.objectContaining({ disabled: true }));
    expect(pending.props.accessibilityLabel).toContain('पान अजून जोडलेले नाही');
    await fireEvent.press(pending);
    expect(router.push).not.toHaveBeenCalled();
  });

  it('opens and closes a section, and reports it to screen readers', async () => {
    const { q } = await setup();
    const group = q.getByTestId('index-group-b');
    expect(group.props.accessibilityState).toEqual(expect.objectContaining({ expanded: false }));
    await fireEvent.press(group);
    expect(q.getByText('चाचणी पाच')).toBeTruthy();
    expect(q.getByTestId('index-group-b').props.accessibilityState).toEqual(expect.objectContaining({ expanded: true }));
    await fireEvent.press(q.getByTestId('index-group-b'));
    expect(q.queryByText('चाचणी पाच')).toBeNull();
    await fireEvent.press(q.getByTestId('index-group-a'));
    expect(q.queryByText('चाचणी एक')).toBeNull();
  });

  it('searches Marathi titles, opens the parts that hold a result, and clears', async () => {
    const { q } = await setup();
    await fireEvent.changeText(q.getByTestId('index-search'), 'पाच');
    expect(q.getByTestId('index-count').props.children).toBe('1 नोंदी सापडल्या');
    expect(q.getByText('चाचणी पाच')).toBeTruthy(); // its part opened by the search
    expect(q.queryByText('चाचणी एक')).toBeNull();
    await fireEvent.changeText(q.getByTestId('index-search'), 'अस्तित्वात नाही');
    expect(q.getByTestId('index-count').props.children).toBe('काही सापडले नाही');
    await fireEvent.press(q.getByTestId('index-search-clear'));
    expect(q.getByTestId('index-count').props.children).toBe('4 नोंदी');
  });

  it('offers Continue Reading from the saved position, on the entry that holds it, and opens that page', async () => {
    const { q } = await setup({ position: 'main.p004' }); // after the entry starting on page 3
    const cont = q.getByTestId('index-continue');
    expect(cont.props.accessibilityLabel).toBe('वाचन सुरू ठेवा: चाचणी तीन, पान 4');
    await fireEvent.press(cont);
    expect(router.push).toHaveBeenCalledWith({ pathname: '/reader', params: { page: 'main.p004' } });
    expect(q.getByTestId('index-entry-a#1').props.accessibilityLabel).toContain('सध्याचे वाचन');
    expect(q.getByTestId('index-entry-a#0').props.accessibilityLabel).toContain('वाचून झाले');
  });

  it('shows a bookmark on the entry whose pages hold a bookmarked page', async () => {
    const { q } = await setup({ position: 'main.p003', bookmarks: ['main.p004'] });
    expect(q.getByTestId('index-entry-a#1').props.accessibilityLabel).toContain('खूण केली आहे');
    expect(q.getByTestId('index-entry-a#0').props.accessibilityLabel).not.toContain('खूण केली आहे');
    expect(q.getByTestId('index-group-a').props.accessibilityLabel).toContain('खूण केलेली पाने आहेत');
  });

  it('shows reading progress on a part that has openable entries', async () => {
    const { q } = await setup({ position: 'main.p003' });
    expect(q.getAllByRole('progressbar').length).toBeGreaterThan(0);
  });

  it('says the index is not added yet when the book has none', async () => {
    const { q } = await setup({ man: { ...manifest, index: [] }, items: [] });
    expect(q.getByTestId('index-empty')).toBeTruthy();
    expect(q.queryByTestId('index-search-clear')).toBeNull();
  });

  it('marks the unreviewed preview, and clearly marks the design fixture as not the book', async () => {
    const preview = await setup({ man: { ...manifest, unreleased: true } });
    expect(preview.q.getByTestId('index-preview-label')).toBeTruthy();
    await cleanup();
    const fix = await setup({ items: designFixtureIndex(manifest), fixture: true });
    expect(fix.q.getByTestId('index-fixture-banner')).toBeTruthy();
    expect(fix.q.queryByTestId('index-preview-label')).toBeNull();
    await fireEvent.press(fix.q.getByTestId('index-entry-fixture.e1'));
    expect(router.push).toHaveBeenCalledWith({ pathname: '/reader', params: { page: 'main.p001' } });
  });

  it('keeps no state in the reader: opening an entry only navigates', async () => {
    const { q, repo } = await setup();
    await fireEvent.press(q.getByTestId('index-entry-a#0'));
    expect(repo.positionPageId()).toBeNull();
  });
});
