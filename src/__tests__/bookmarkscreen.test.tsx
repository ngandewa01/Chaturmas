import React from 'react';
import { cleanup, fireEvent, render, waitFor } from '@testing-library/react-native';
import { router } from 'expo-router';
import BookmarksScreen from '@/app/(tabs)/bookmarks';
import { BookmarksProvider } from '@/state/BookmarksProvider';
import { ReaderRepo, STORE_KEY } from '@/persistence/readerStore';
import { BOOK_MANIFEST } from '@/content/pageManifest';
import { ThemeProvider } from '@/theme/ThemeProvider';

jest.mock('@expo/vector-icons', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { Text: RNText } = require('react-native');
  return { Ionicons: (props: { name: string }) => <RNText>{props.name}</RNText> };
});
jest.mock('expo-router', () => ({ router: { push: jest.fn() } }));

afterEach(async () => {
  await cleanup();
});

it('opens the reader on the page of the bookmark that was pressed', async () => {
  const [, p2, p3] = BOOK_MANIFEST.pages.map((p) => p.id);
  const raw = JSON.stringify({ version: 1, books: { main: { revision: 2, seq: 2, bookmarks: [{ uid: 'bm2', pageId: p3, createdAt: 2 }, { uid: 'bm1', pageId: p2, createdAt: 1 }], position: null } } });
  const repo = new ReaderRepo({ getItem: async (k) => (k === STORE_KEY ? raw : null), setItem: async () => {} }, BOOK_MANIFEST, 'main');
  const q = await render(
    <ThemeProvider initial="light">
      <BookmarksProvider repo={repo}>
        <BookmarksScreen />
      </BookmarksProvider>
    </ThemeProvider>,
  );
  await waitFor(() => expect(q.getByText('संपूर्ण चातुर्मास · पान 3')).toBeTruthy());
  await fireEvent.press(q.getByText('संपूर्ण चातुर्मास · पान 2'));
  expect(router.push).toHaveBeenCalledWith({ pathname: '/reader', params: { page: p2 } });
  await fireEvent.press(q.getByText('संपूर्ण चातुर्मास · पान 3'));
  expect(router.push).toHaveBeenLastCalledWith({ pathname: '/reader', params: { page: p3 } });
});
