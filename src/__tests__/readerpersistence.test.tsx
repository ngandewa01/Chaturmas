import React from 'react';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { act, cleanup, fireEvent, render, waitFor } from '@testing-library/react-native';
import ReaderScreen from '@/app/reader';
import { BookmarksProvider } from '@/state/BookmarksProvider';
import { ReaderRepo, STORE_KEY } from '@/persistence/readerStore';
import { BOOK_MANIFEST } from '@/content/pageManifest';
import { ThemeProvider } from '@/theme/ThemeProvider';

jest.mock('@expo/vector-icons', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { Text: RNText } = require('react-native');
  return { Ionicons: (props: { name: string }) => <RNText>{props.name}</RNText> };
});
let mockParams: { page?: string } = {};
jest.mock('expo-router', () => ({ router: { back: jest.fn(), push: jest.fn() }, useLocalSearchParams: () => mockParams }));

afterEach(async () => {
  await cleanup();
  jest.useRealTimers();
});

const mem = new Map<string, string>();
beforeEach(() => {
  mem.clear();
  mockParams = {};
});
const newRepo = () => new ReaderRepo({ getItem: async (k) => mem.get(k) ?? null, setItem: async (k, v) => void mem.set(k, v) }, BOOK_MANIFEST, 'main', Date.now, 5);
const N = BOOK_MANIFEST.pages.length;

/** Opens the reader on a repo that shares `mem`, as a new app launch would. */
const launch = async () => {
  const repo = newRepo();
  const q = await render(
    <SafeAreaProvider initialMetrics={{ frame: { x: 0, y: 0, width: 360, height: 780 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } }}>
      <GestureHandlerRootView>
        <ThemeProvider initial="light">
          <BookmarksProvider repo={repo}>
            <ReaderScreen />
          </BookmarksProvider>
        </ThemeProvider>
      </GestureHandlerRootView>
    </SafeAreaProvider>,
  );
  await waitFor(() => expect(q.getByTestId('reader-menu-toggle')).toBeTruthy());
  await fireEvent.press(q.getByTestId('reader-menu-toggle'));
  return { q, repo };
};
const settle = () => act(async () => void jest.runAllTimers());

describe('the reader saves and restores its place', () => {
  it('opens on page 1 the first time', async () => {
    jest.useFakeTimers();
    const { q } = await launch();
    expect(q.getByText(`पान 1 / ${N}`)).toBeTruthy();
  });

  it('reopens on the last page turned to, and a bookmark made there is still there', async () => {
    jest.useFakeTimers();
    let s = await launch();
    await fireEvent.press(s.q.getByTestId('next-page'));
    await fireEvent.press(s.q.getByTestId('next-page'));
    await settle();
    expect(s.q.getByText(`पान 3 / ${N}`)).toBeTruthy();
    await fireEvent.press(s.q.getByLabelText('पान 3 जोडा'));
    await act(async () => {
      await s.repo.flush();
    });
    await cleanup(); // the app is closed

    s = await launch(); // and opened again
    expect(s.q.getByText(`पान 3 / ${N}`)).toBeTruthy();
    expect(s.q.getByLabelText('पान 3 काढा')).toBeTruthy();
  });

  it('saves the position when the reader closes', async () => {
    jest.useFakeTimers();
    const { q } = await launch();
    await fireEvent.press(q.getByTestId('next-page'));
    await settle();
    await act(async () => {
      await cleanup();
    });
    expect(JSON.parse(mem.get(STORE_KEY) as string).books.main.position.pageId).toBe(BOOK_MANIFEST.pages[1].id);
  });

  it('opens the bookmarked page when launched from a bookmark, even if another page was last read', async () => {
    jest.useFakeTimers();
    mem.set(STORE_KEY, JSON.stringify({ version: 1, books: { main: { revision: 2, seq: 1, bookmarks: [], position: { pageId: BOOK_MANIFEST.pages[0].id, at: 1, revision: 2 } } } }));
    mockParams = { page: BOOK_MANIFEST.pages[2].id };
    const { q } = await launch();
    expect(q.getByText(`पान 3 / ${N}`)).toBeTruthy();
  });

  it('ignores an unknown page in the link and uses the saved position', async () => {
    jest.useFakeTimers();
    mockParams = { page: 'main.p999' };
    const { q } = await launch();
    expect(q.getByText(`पान 1 / ${N}`)).toBeTruthy();
  });

  it('opens on page 1 when the saved page is no longer in the book', async () => {
    jest.useFakeTimers();
    mem.set(STORE_KEY, JSON.stringify({ version: 1, books: { main: { revision: null, seq: 0, bookmarks: [], position: { pageId: 'main.gone', at: 1, revision: null } } } }));
    const { q } = await launch();
    expect(q.getByText(`पान 1 / ${N}`)).toBeTruthy();
  });
});
