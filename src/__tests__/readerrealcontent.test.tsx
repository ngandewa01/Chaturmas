import React from 'react';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { cleanup, fireEvent, render, waitFor } from '@testing-library/react-native';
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
// The reader as a preview build shows it: the one real page, instead of the artificial test pages.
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

it('opens a one-page book on that page, with the menu, bookmark and disabled page buttons working', async () => {
  expect(BOOK_MANIFEST.pages).toHaveLength(1);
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
  await waitFor(() => expect(q.getByTestId('reader-menu-toggle')).toBeTruthy());
  expect(q.getAllByText('अनुक्रमणिका').length).toBeGreaterThan(0);
  expect(q.getByTestId('preview-label')).toBeTruthy();
  await fireEvent.press(q.getByTestId('reader-menu-toggle'));
  expect(q.getByText('पान 1 / 1')).toBeTruthy();
  expect(q.getByTestId('prev-page').props.accessibilityState).toEqual(expect.objectContaining({ disabled: true }));
  expect(q.getByTestId('next-page').props.accessibilityState).toEqual(expect.objectContaining({ disabled: true }));
  await fireEvent.press(q.getByLabelText('पान 1 जोडा'));
  expect(repo.isBookmarked('main.fm.p5')).toBe(true);
});
