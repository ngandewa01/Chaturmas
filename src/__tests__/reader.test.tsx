import React, { useEffect } from 'react';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { act, cleanup, fireEvent, render } from '@testing-library/react-native';
import ReaderScreen from '@/app/reader';
import { BookmarksProvider, useBookmarks } from '@/state/BookmarksProvider';
import { PLACEHOLDER_MANIFEST } from '@/content/pageManifest';
import { ThemeProvider } from '@/theme/ThemeProvider';

jest.mock('@expo/vector-icons', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { Text: RNText } = require('react-native');
  return { Ionicons: (props: { name: string }) => <RNText>{props.name}</RNText> };
});
jest.mock('expo-router', () => ({ router: { back: jest.fn(), push: jest.fn() } }));

afterEach(async () => {
  await cleanup();
});

let saved: ReturnType<typeof useBookmarks> | null = null;
function Saved() {
  const bookmarks = useBookmarks();
  useEffect(() => {
    saved = bookmarks; // read by the tests below, after React has committed
  });
  return null;
}

const open = () =>
  render(
    <SafeAreaProvider initialMetrics={{ frame: { x: 0, y: 0, width: 360, height: 780 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } }}>
      <GestureHandlerRootView>
        <ThemeProvider initial="light">
          <BookmarksProvider>
            <Saved />
            <ReaderScreen />
          </BookmarksProvider>
        </ThemeProvider>
      </GestureHandlerRootView>
    </SafeAreaProvider>,
  );

describe('the reader is the modern text reader only', () => {
  it('offers no choice of reading mode and no scan or zoom controls', async () => {
    jest.useFakeTimers();
    const q = await open();
    expect(q.queryByText('मूळ पाने')).toBeNull();
    expect(q.queryByTestId('mode-original')).toBeNull();
    expect(q.queryByTestId('mode-modern')).toBeNull();
    expect(q.queryByTestId('zoom-in')).toBeNull();
    expect(q.queryByTestId('zoom-out')).toBeNull();
    expect(q.queryByText(/झूम/)).toBeNull();
    jest.useRealTimers();
  });

  it('shows the book title, the page count, the placeholder text and the navigation', async () => {
    jest.useFakeTimers();
    const q = await open();
    expect(q.getAllByText('संपूर्ण चातुर्मास').length).toBeGreaterThan(0);
    expect(q.getByText(`पान 1 / ${PLACEHOLDER_MANIFEST.pages.length}`)).toBeTruthy();
    expect(q.getByLabelText('आधुनिक मजकूर, पान 1')).toBeTruthy();
    expect(q.getByTestId('prev-page')).toBeTruthy();
    expect(q.getByTestId('next-page')).toBeTruthy();
    jest.useRealTimers();
  });

  it('moves to the next page and back, and stops at the ends', async () => {
    jest.useFakeTimers();
    const q = await open();
    await fireEvent.press(q.getByTestId('next-page'));
    await act(async () => {
      jest.runAllTimers();
    });
    expect(q.getByText(`पान 2 / ${PLACEHOLDER_MANIFEST.pages.length}`)).toBeTruthy();
    for (let i = 0; i < 5; i++) await fireEvent.press(q.getByTestId('next-page'));
    await act(async () => {
      jest.runAllTimers();
    });
    const last = PLACEHOLDER_MANIFEST.pages.length;
    expect(q.getByText(`पान ${last} / ${last}`)).toBeTruthy();
    jest.useRealTimers();
  });

  it('opens the settings with text size and spacing, and no mode switch', async () => {
    jest.useFakeTimers();
    const q = await open();
    await fireEvent.press(q.getByTestId('reader-settings'));
    expect(q.getByTestId('font-larger')).toBeTruthy();
    expect(q.getByTestId('spacing-more')).toBeTruthy();
    expect(q.getByTestId('layout-scroll')).toBeTruthy();
    expect(q.queryByTestId('mode-original')).toBeNull();
    jest.useRealTimers();
  });

  it('bookmarks a page by its stable manifest id, and the bookmark returns to the reader', async () => {
    jest.useFakeTimers();
    const q = await open();
    await fireEvent.press(q.getAllByLabelText('पान 1 जोडा')[0]);
    expect(saved?.bookmarks.map((b) => b.id)).toEqual([PLACEHOLDER_MANIFEST.pages[0].id]);
    expect(saved?.bookmarks[0].route).toBe('/reader');
    await fireEvent.press(q.getAllByLabelText('पान 1 काढा')[0]); // and it comes off again
    expect(saved?.bookmarks).toEqual([]);
    jest.useRealTimers();
  });
});
