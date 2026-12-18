import React from 'react';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { cleanup, render, waitFor } from '@testing-library/react-native';
import ReaderScreen from '@/app/reader';
import { BookmarksProvider } from '@/state/BookmarksProvider';
import { ReaderRepo } from '@/persistence/readerStore';
import { BOOK_MANIFEST } from '@/content/pageManifest';
import { ThemeProvider } from '@/theme/ThemeProvider';

jest.mock('@expo/vector-icons', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { Text: RNText } = require('react-native');
  return { Ionicons: (props: { name: string }) => <RNText>{props.name}</RNText> };
});
jest.mock('expo-router', () => ({ router: { back: jest.fn(), push: jest.fn() }, useLocalSearchParams: () => ({}) }));
// The reader as a preview build shows it: the real files, which have no book pages yet (only the printed index).
jest.mock('@/content/pageManifest', () => {
  const actual = jest.requireActual('@/content/pageManifest');
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { chooseSource } = require('@/content/activeSource');
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { buildPageManifest } = require('@/content/buildPages');
  return { ...actual, BOOK_MANIFEST: buildPageManifest(chooseSource('real')) };
});

afterEach(async () => {
  await cleanup();
});

it('shows that the book has no pages yet, instead of a blank reader: the printed index is not a reader page', async () => {
  expect(BOOK_MANIFEST.pages).toHaveLength(0);
  const mem = new Map<string, string>();
  const repo = new ReaderRepo({ getItem: async (k) => mem.get(k) ?? null, setItem: async (k, v) => void mem.set(k, v) }, BOOK_MANIFEST, 'main');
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
  await waitFor(() => expect(q.getByText('पुस्तकाची पाने अजून जोडलेली नाहीत')).toBeTruthy());
  expect(q.queryByText('अनुक्रमणिका')).toBeNull();
  expect(q.queryByTestId('reader-menu-toggle')).toBeNull();
});
