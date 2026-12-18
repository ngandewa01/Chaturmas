import { router } from 'expo-router';
import React, { useEffect } from 'react';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { act, cleanup, fireEvent, render, waitFor } from '@testing-library/react-native';
import ReaderScreen from '@/app/reader';
import { BookmarksProvider, useBookmarks } from '@/state/BookmarksProvider';
import { ReaderRepo } from '@/persistence/readerStore';
import { tapZone } from '@/components/BookPage';
import { BOOK_MANIFEST } from '@/content/pageManifest';
import { ThemeProvider } from '@/theme/ThemeProvider';

jest.mock('@expo/vector-icons', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { Text: RNText } = require('react-native');
  return { Ionicons: (props: { name: string }) => <RNText>{props.name}</RNText> };
});
let mockParams: { page?: string } = {};
jest.mock('expo-router', () => ({ router: { back: jest.fn(), push: jest.fn(), navigate: jest.fn() }, useLocalSearchParams: () => mockParams }));
// The page turn is the real one; what the reader gives it is kept, for the tests to read.
const mockTurnProps: { bleed?: unknown; shrink?: unknown }[] = [];
jest.mock('@/components/BookPage', () => {
  const actual = jest.requireActual('@/components/BookPage');
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { createElement } = require('react');
  return {
    ...actual,
    PageTurnView: (props: { bleed?: unknown; shrink?: unknown }) => {
      mockTurnProps.push(props);
      return createElement(actual.PageTurnView, props);
    },
  };
});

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

/** A fresh in-memory store for each opened reader, so no test sees another's bookmarks. */
const freshRepo = () => {
  const mem = new Map<string, string>();
  return new ReaderRepo({ getItem: async (k) => mem.get(k) ?? null, setItem: async (k, v) => void mem.set(k, v) }, BOOK_MANIFEST, 'main');
};

const open = async (insets = { top: 0, left: 0, right: 0, bottom: 0 }) => {
  const repo = freshRepo();
  const q = await render(
    <SafeAreaProvider initialMetrics={{ frame: { x: 0, y: 0, width: 360, height: 780 }, insets }}>
      <GestureHandlerRootView>
        <ThemeProvider initial="light">
          <BookmarksProvider repo={repo}>
            <Saved />
            <ReaderScreen />
          </BookmarksProvider>
        </ThemeProvider>
      </GestureHandlerRootView>
    </SafeAreaProvider>,
  );
  await waitFor(() => expect(q.getByTestId('reader-menu-toggle')).toBeTruthy()); // the saved position has loaded
  return q;
};

/** The book layout shows only the page until the middle of it is tapped (the status row is that tap for tests). */
const openWithMenu = async () => {
  const q = await open();
  await fireEvent.press(q.getByTestId('reader-menu-toggle'));
  return q;
};

describe('the reader is the modern text reader only', () => {
  it('offers no choice of reading mode and no scan or zoom controls', async () => {
    jest.useFakeTimers();
    const q = await openWithMenu();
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
    const q = await openWithMenu();
    expect(q.getAllByText('संपूर्ण चातुर्मास').length).toBeGreaterThan(0);
    expect(q.getByText(`पान 1 / ${BOOK_MANIFEST.pages.length}`)).toBeTruthy();
    expect(q.getByLabelText('आधुनिक मजकूर, पान 1')).toBeTruthy();
    expect(q.getByTestId('prev-page')).toBeTruthy();
    expect(q.getByTestId('next-page')).toBeTruthy();
    jest.useRealTimers();
  });

  it('moves to the next page and back, and stops at the ends', async () => {
    jest.useFakeTimers();
    const q = await openWithMenu();
    await fireEvent.press(q.getByTestId('next-page'));
    await act(async () => {
      jest.runAllTimers();
    });
    expect(q.getByText(`पान 2 / ${BOOK_MANIFEST.pages.length}`)).toBeTruthy();
    for (let i = 0; i < 5; i++) await fireEvent.press(q.getByTestId('next-page'));
    await act(async () => {
      jest.runAllTimers();
    });
    const last = BOOK_MANIFEST.pages.length;
    expect(q.getByText(`पान ${last} / ${last}`)).toBeTruthy();
    jest.useRealTimers();
  });

  it('has a clear way back to the index, which returns to the index screen without changing the page', async () => {
    const q = await openWithMenu();
    expect(q.getByTestId('reader-index').props.accessibilityLabel).toBe('अनुक्रमणिका');
    await fireEvent.press(q.getByTestId('reader-index'));
    expect(router.navigate).toHaveBeenCalledWith('/toc');
    expect(q.getByText(`पान 1 / ${BOOK_MANIFEST.pages.length}`)).toBeTruthy();
  });

  it('opens the settings with text size and spacing, and no mode switch', async () => {
    jest.useFakeTimers();
    const q = await openWithMenu();
    await fireEvent.press(q.getByTestId('reader-settings'));
    expect(q.getByTestId('font-larger')).toBeTruthy();
    await fireEvent.press(q.getByTestId('tab-layout'));
    expect(q.getByTestId('spacing-more')).toBeTruthy();
    expect(q.getByTestId('layout-scroll')).toBeTruthy();
    expect(q.queryByTestId('mode-original')).toBeNull();
    jest.useRealTimers();
  });

  it('bookmarks a page by its stable manifest id, and the bookmark returns to the reader', async () => {
    jest.useFakeTimers();
    const q = await openWithMenu();
    await fireEvent.press(q.getAllByLabelText('पान 1 जोडा')[0]);
    expect(saved?.bookmarks.map((b) => b.id)).toEqual([BOOK_MANIFEST.pages[0].id]);
    expect(saved?.bookmarks[0].route).toBe('/reader');
    await fireEvent.press(q.getAllByLabelText('पान 1 काढा')[0]); // and it comes off again
    expect(saved?.bookmarks).toEqual([]);
    jest.useRealTimers();
  });
});

describe('text layout and settings', () => {
  const flat = (style: unknown) => Object.assign({}, ...[style].flat(Infinity).filter(Boolean));

  it('sets Devanagari line breaking and keeps the paragraph size in step with the settings', async () => {
    jest.useFakeTimers();
    const q = await openWithMenu();
    const text = q.getAllByTestId('page-text')[0];
    expect(text.props.textBreakStrategy).toBe('highQuality');
    expect(text.props.android_hyphenationFrequency).toBe('none');
    expect(flat(text.props.style)).toMatchObject({ fontSize: 18, lineHeight: Math.round(18 * 1.8), textAlign: 'left' }); // justified text was clipped at line ends on a phone
    await fireEvent.press(q.getByTestId('reader-settings'));
    await fireEvent.press(q.getByTestId('font-larger'));
    await fireEvent.press(q.getByTestId('tab-layout'));
    await fireEvent.press(q.getByTestId('spacing-more'));
    expect(flat(q.getAllByTestId('page-text')[0].props.style)).toMatchObject({ fontSize: 20, lineHeight: 40 });
    await fireEvent.press(q.getByTestId('tab-font'));
    await fireEvent.press(q.getByTestId('font-sans'));
    expect(flat(q.getAllByTestId('page-text')[0].props.style).fontFamily).toBe('NotoSansDevanagari_400Regular');
    jest.useRealTimers();
  });

  it('puts the chapter heading on the first page of the chapter only, and marks each page as a sample', async () => {
    jest.useFakeTimers();
    const q = await openWithMenu();
    const chapter = BOOK_MANIFEST.chapters[0].title;
    expect(q.getAllByText(chapter)).toHaveLength(1); // pages 2 and 3 continue the chapter
    expect(q.getAllByText(/नमुना पान/).length).toBeGreaterThan(0);
    jest.useRealTimers();
  });

  it('disables text size and spacing buttons at their limits', async () => {
    jest.useFakeTimers();
    const q = await openWithMenu();
    await fireEvent.press(q.getByTestId('reader-settings'));
    for (let i = 0; i < 8; i++) await fireEvent.press(q.getByTestId('font-larger'));
    expect(q.getByTestId('font-larger').props.accessibilityState.disabled).toBe(true);
    expect(q.getByTestId('font-smaller').props.accessibilityState.disabled).toBe(false);
    await fireEvent.press(q.getByTestId('tab-layout'));
    for (let i = 0; i < 4; i++) await fireEvent.press(q.getByTestId('spacing-more'));
    expect(q.getByTestId('spacing-more').props.accessibilityState.disabled).toBe(true);
    expect(flat(q.getAllByTestId('page-text')[0].props.style)).toMatchObject({ fontSize: 26, lineHeight: 52 });
    jest.useRealTimers();
  });

  it('gives a scrolling page room for glyphs that reach past the line end (the clipped "ही")', async () => {
    jest.useFakeTimers();
    const q = await openWithMenu();
    const body = q.getAllByLabelText('आधुनिक मजकूर, पान 1')[0];
    const margin = flat(body.props.style).marginHorizontal;
    expect(margin).toBeLessThan(0); // the clipping box is wider than the text column
    expect(flat(body.props.contentContainerStyle).paddingHorizontal).toBe(-margin); // and the text keeps its margin
    jest.useRealTimers();
  });
});

describe('Kindle-style reading: the page first, the menu on a tap', () => {
  it('opens with only the page and a one-line footer, no header or page buttons', async () => {
    jest.useFakeTimers();
    const q = await open();
    expect(q.queryByTestId('reader-settings')).toBeNull();
    expect(q.queryByTestId('prev-page')).toBeNull();
    expect(q.queryByTestId('next-page')).toBeNull();
    expect(q.getByText(`पान 1 / ${BOOK_MANIFEST.pages.length}`)).toBeTruthy();
    expect(q.getByText('20%')).toBeTruthy();
    jest.useRealTimers();
  });

  it('shows the menu on a tap and hides it on the next', async () => {
    jest.useFakeTimers();
    const q = await open();
    await fireEvent.press(q.getByTestId('reader-menu-toggle'));
    expect(q.getByTestId('reader-settings')).toBeTruthy();
    expect(q.getByTestId('prev-page')).toBeTruthy();
    await fireEvent.press(q.getByTestId('reader-menu-toggle'));
    expect(q.queryByTestId('reader-settings')).toBeNull();
    jest.useRealTimers();
  });

  it('lets the page curl draw out to the edges of the screen, under the system bars and over the status line', async () => {
    jest.useFakeTimers();
    mockTurnProps.length = 0;
    await open({ top: 24, left: 6, right: 10, bottom: 16 });
    // Past the page's margin (8) and the safe area on each side, and the one-line status (32) below the page.
    expect(mockTurnProps[mockTurnProps.length - 1].bleed).toEqual({ left: 8 + 6, right: 8 + 10, top: 8 + 24, bottom: 32 + 16 });
    jest.useRealTimers();
  });

  it('measures the status line under the page, which grows with the system font size, for the curl and the menu', async () => {
    jest.useFakeTimers();
    mockTurnProps.length = 0;
    const q = await open({ top: 24, left: 6, right: 10, bottom: 16 });
    const last = () => mockTurnProps[mockTurnProps.length - 1];
    // At a large font size the line is taller than its least height (32): the curl reaches over all of it.
    await fireEvent(q.getByTestId('reader-menu-toggle'), 'layout', { nativeEvent: { layout: { x: 0, y: 0, width: 360, height: 50 } } });
    expect(last().bleed).toEqual({ left: 8 + 6, right: 8 + 10, top: 8 + 24, bottom: 50 + 16 });
    // The menu's shrink uses the measured line too: its bottom panel (120 high until measured) covers the page by
    // its height less the line's.
    await fireEvent.press(q.getByTestId('reader-menu-toggle'));
    expect(last().shrink).toEqual({ top: 128, bottom: 120 - 50 });
    jest.useRealTimers();
  });

  it('maps a tap to a zone: outer 28% turn the page, the middle is the menu', () => {
    expect(tapZone(10, 360)).toBe(-1);
    expect(tapZone(180, 360)).toBe(0);
    expect(tapZone(350, 360)).toBe(1);
    expect(tapZone(0.28 * 360, 360)).toBe(0); // the boundary belongs to the middle
    expect(tapZone(0.72 * 360, 360)).toBe(0);
  });
});

describe('page scrubber in the menu', () => {
  const drag = async (q: Awaited<ReturnType<typeof openWithMenu>>, x: number) => {
    const bar = q.getByTestId('page-scrubber');
    await fireEvent(bar, 'layout', { nativeEvent: { layout: { x: 0, y: 0, width: 300, height: 48 } } });
    await fireEvent(bar, 'responderGrant', { nativeEvent: { locationX: x } });
    return bar;
  };

  it('shows the page under the thumb while dragging and goes there when it lifts', async () => {
    jest.useFakeTimers();
    const q = await openWithMenu();
    const last = BOOK_MANIFEST.pages.length;
    const bar = await drag(q, 300); // the far end
    expect(q.getByTestId('scrubber-label').props.children).toContain(`पान ${last} / ${last}`);
    await fireEvent(bar, 'responderRelease', { nativeEvent: { locationX: 300 } });
    expect(q.getAllByLabelText(`आधुनिक मजकूर, पान ${last}`).length).toBeGreaterThan(0);
    expect(q.getByTestId('scrubber-label').props.children).toContain(`पान ${last} / ${last}`);
    jest.useRealTimers();
  });

  it('keeps the page when the thumb is lifted where it started, and is adjustable for screen readers', async () => {
    jest.useFakeTimers();
    const q = await openWithMenu();
    const bar = await drag(q, 0);
    await fireEvent(bar, 'responderRelease', { nativeEvent: { locationX: 0 } });
    expect(q.getAllByLabelText('आधुनिक मजकूर, पान 1').length).toBeGreaterThan(0);
    expect(bar.props.accessibilityRole).toBe('adjustable');
    await fireEvent(bar, 'accessibilityAction', { nativeEvent: { actionName: 'increment' } });
    expect(q.getAllByLabelText('आधुनिक मजकूर, पान 2').length).toBeGreaterThan(0);
    jest.useRealTimers();
  });
});

describe('the settings sheet and the bars', () => {
  it('takes over from the menu bars while open, and gives them back when closed', async () => {
    jest.useFakeTimers();
    const q = await openWithMenu();
    await fireEvent.press(q.getByTestId('reader-settings'));
    expect(q.getByTestId('tab-font')).toBeTruthy();
    expect(q.queryByTestId('page-scrubber')).toBeNull(); // the page above is fully visible
    await fireEvent.press(q.getByTestId('reader-settings-close'));
    expect(q.getByTestId('page-scrubber')).toBeTruthy();
    jest.useRealTimers();
  });
});

describe('the reader uses the generated pages', () => {
  const next = async (q: Awaited<ReturnType<typeof openWithMenu>>) => {
    await fireEvent.press(q.getByTestId('next-page'));
    await act(async () => {
      jest.runAllTimers();
    });
  };

  it('takes its page count, chapter headings and content from the generated manifest', async () => {
    jest.useFakeTimers();
    const q = await openWithMenu();
    const m = BOOK_MANIFEST;
    expect(m.pages).toHaveLength(5);
    for (let i = 0; i < m.pages.length; i++) {
      expect(q.getByText(`पान ${i + 1} / ${m.pages.length}`)).toBeTruthy();
      expect(q.getAllByLabelText(`आधुनिक मजकूर, पान ${i + 1}`).length).toBeGreaterThan(0);
      for (const id of m.pages[i].blocks) {
        const block = m.blocks[id];
        if (block.kind === 'heading') expect(q.getAllByText(block.text!).length).toBeGreaterThan(0); // the chapter heading is on its own page
      }
      if (i < m.pages.length - 1) await next(q);
    }
    jest.useRealTimers();
  });

  it('bookmarks the generated page id, and a text size or face change leaves it, and the page, alone', async () => {
    jest.useFakeTimers();
    const q = await openWithMenu();
    for (let i = 0; i < 3; i++) await next(q); // page 4: the start of chapter 2
    expect(q.getByText('चाचणी प्रकरण २ (नमुना)')).toBeTruthy();
    await fireEvent.press(q.getAllByLabelText('पान 4 जोडा')[0]);
    expect(saved?.bookmarks.map((b) => b.id)).toEqual(['main.p004']);
    await fireEvent.press(q.getByTestId('reader-settings'));
    await fireEvent.press(q.getByTestId('font-larger'));
    await fireEvent.press(q.getByTestId('font-sans'));
    await fireEvent.press(q.getByTestId('reader-settings-close'));
    expect(q.getByText('पान 4 / 5')).toBeTruthy(); // same page, same position
    expect(q.getByText('चाचणी प्रकरण २ (नमुना)')).toBeTruthy();
    expect(q.getAllByLabelText('पान 4 काढा').length).toBeGreaterThan(0); // still bookmarked under the same id
    expect(saved?.bookmarks.map((b) => b.id)).toEqual(['main.p004']);
    jest.useRealTimers();
  });

  it('the scrubber spans the generated pages', async () => {
    jest.useFakeTimers();
    const q = await openWithMenu();
    const bar = q.getByTestId('page-scrubber');
    expect(bar.props.accessibilityValue).toMatchObject({ min: 1, max: 5 });
    await fireEvent(bar, 'layout', { nativeEvent: { layout: { x: 0, y: 0, width: 400, height: 48 } } });
    await fireEvent(bar, 'responderGrant', { nativeEvent: { locationX: 200 } }); // the middle: page 3 of 5
    expect(q.getByTestId('scrubber-label').props.children).toContain('पान 3 / 5');
    await fireEvent(bar, 'responderRelease', { nativeEvent: { locationX: 200 } });
    expect(q.getAllByLabelText('आधुनिक मजकूर, पान 3').length).toBeGreaterThan(0);
    expect(q.getByText('चाचणी उपविभाग')).toBeTruthy();
    jest.useRealTimers();
  });
});

describe('in-page scrolling tells the page turn (texture refresh, M2.29)', () => {
  it('a scrollable page reports scroll begin and end without error', async () => {
    jest.useFakeTimers();
    const q = await open();
    const page = q.getAllByLabelText('आधुनिक मजकूर, पान 1')[0];
    for (const event of ['scrollBeginDrag', 'scrollEndDrag', 'momentumScrollBegin', 'momentumScrollEnd']) {
      await fireEvent(page, event, { nativeEvent: { contentOffset: { x: 0, y: 40 } } });
    }
    expect(typeof page.props.onScrollEndDrag).toBe('function');
    expect(typeof page.props.onMomentumScrollEnd).toBe('function');
    jest.useRealTimers();
  });
});

