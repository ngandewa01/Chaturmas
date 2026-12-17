import React, { useEffect } from 'react';
import { StyleSheet, Text } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { act, cleanup, fireEvent, render } from '@testing-library/react-native';
import { PageTurnView, canvasBleed, usePageScrollEvents, usePageTurn, type PageScrollEvents } from '@/components/BookPage';
import type { Bleed } from '@/components/PageCurl';
import { ThemeProvider } from '@/theme/ThemeProvider';

// A stand-in for Skia: every mockCaptured image is a counted, disposable object. The canvas draws nothing; what it
// is given is kept (mockCurls).
const mockCaptured: { page: string; disposed: boolean }[] = [];
const mockCurls: { bleed: Bleed }[] = [];
let mockFailCapture = false;
let mockGate: Promise<void> | null = null; // when set, a capture waits for it, so a test can interrupt one mid-way
jest.mock('@/components/skiaLoader', () => ({
  loadSkiaCurl: () => ({
    makeImageFromView: async () => {
      if (mockFailCapture) throw new Error('capture unavailable');
      if (mockGate) await mockGate;
      const image = { page: String(mockCaptured.length), disposed: false, dispose() { this.disposed = true; } };
      mockCaptured.push(image);
      return image;
    },
    SkiaCurl: (props: { bleed: Bleed }) => {
      mockCurls.push(props);
      return null;
    },
  }),
}));

// A page that scrolls inside itself reports its scroll events, as TextPage does; tests drive them through `scrollOf`.
const scrollOf: Record<number, PageScrollEvents> = {};
function ScrollingPage({ index }: { index: number }) {
  const events = usePageScrollEvents();
  useEffect(() => {
    scrollOf[index] = events;
  }, [index, events]);
  return <Text>{`page ${index}`}</Text>;
}

function Harness({ renderKey = 'a' }: { renderKey?: string }) {
  const turn = usePageTurn(3);
  return (
    <>
      <Text testID="next" onPress={turn.next}>next</Text>
      <Text testID="prev" onPress={turn.prev}>prev</Text>
      <PageTurnView turn={turn} paper="#fff" renderKey={renderKey} renderPage={(i) => <ScrollingPage index={i} />} />
    </>
  );
}

const wrap = (key: string) => (
  <GestureHandlerRootView>
    <ThemeProvider initial="light"><Harness renderKey={key} /></ThemeProvider>
  </GestureHandlerRootView>
);

/** Lets the 250 ms rest timer fire and its async captures finish. */
async function rest() {
  await act(async () => {
    jest.advanceTimersByTime(300);
  });
  await act(async () => {
    await Promise.resolve();
  });
}

beforeEach(() => {
  mockCaptured.length = 0;
  mockCurls.length = 0;
  mockFailCapture = false;
  mockGate = null;
  jest.useFakeTimers();
});
afterEach(async () => {
  await cleanup();
  jest.useRealTimers();
});

describe('page texture lifecycle', () => {
  it('captures the neighbouring pages at rest, and disposes the ones a later capture replaces', async () => {
    const q = await render(wrap('a'));
    await rest();
    expect(mockCaptured).toHaveLength(2); // page 0 and page 1 (there is no page -1)
    expect(mockCaptured.every((i) => !i.disposed)).toBe(true);

    await fireEvent.press(q.getByTestId('next'));
    await act(async () => {
      jest.runAllTimers();
    });
    await rest();
    expect(mockCaptured).toHaveLength(5); // pages 0, 1 and 2 mockCaptured again
    expect(mockCaptured.slice(0, 2).every((i) => i.disposed)).toBe(true); // the superseded images were released
    expect(mockCaptured.slice(2).every((i) => !i.disposed)).toBe(true); // the current ones are kept
  });

  it('recaptures when the page would look different (for example a new text size), and releases the old images', async () => {
    const q = await render(wrap('a'));
    await rest();
    await q.rerender(wrap('a:24'));
    await rest();
    expect(mockCaptured).toHaveLength(4);
    expect(mockCaptured.slice(0, 2).every((i) => i.disposed)).toBe(true);
  });

  it('disposes every image when the reader closes', async () => {
    const q = await render(wrap('a'));
    await rest();
    await q.unmount();
    expect(mockCaptured.length).toBeGreaterThan(0);
    expect(mockCaptured.every((i) => i.disposed)).toBe(true);
  });

  it('disposes what an abandoned capture produced when a turn begins mid-capture', async () => {
    let open: () => void = () => {};
    mockGate = new Promise<void>((resolve) => {
      open = resolve;
    });
    const q = await render(wrap('a'));
    await act(async () => {
      jest.advanceTimersByTime(300); // the rest timer fires: the first capture starts and waits on the gate
    });
    await fireEvent.press(q.getByTestId('next')); // a turn begins: the capture is abandoned
    await act(async () => {
      open();
      await Promise.resolve();
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(mockCaptured.length).toBeGreaterThan(0); // the capture did finish its pending image...
    expect(mockCaptured.every((i) => i.disposed)).toBe(true); // ...and released it instead of leaking it
  });

  it('keeps the page being read on top under the GPU curl as a turn starts, in either direction', async () => {
    // The canvas draws its first frame a little after it appears; until then the flat pages under it show.
    const q = await render(wrap('a'));
    await rest();
    await fireEvent.press(q.getByTestId('next'));
    await act(async () => {
      jest.runAllTimers();
    });
    await rest(); // on page 1, with pages 0, 1 and 2 captured: turns now use the GPU curl
    // (A page behind the one being read is hidden from screen readers, and so from the default queries.)
    const z = (i: number) => StyleSheet.flatten(q.getByTestId(`page-${i}`, { includeHiddenElements: true }).props.style).zIndex ?? 0;
    // Back: page 0 comes in over page 1, but the canvas draws that. Page 0, earlier in order, must not be raised.
    await fireEvent.press(q.getByTestId('prev'));
    expect(z(0)).toBeLessThanOrEqual(z(1));
    await act(async () => {
      jest.runAllTimers();
    });
    await rest();
    // Forward: the page being read is the leaf, raised over the next page.
    await fireEvent.press(q.getByTestId('next'));
    expect(z(0)).toBeGreaterThan(z(1));
  });

  it('keeps working, with nothing leaked, when capture is not available', async () => {
    mockFailCapture = true;
    const q = await render(wrap('a'));
    await rest();
    expect(mockCaptured).toHaveLength(0);
    expect(q.getByText('page 0')).toBeTruthy(); // the page still shows; the layered curl is the fallback
  });

  describe('a page scrolled inside itself (R1)', () => {
    const settle = () =>
      act(async () => {
        jest.advanceTimersByTime(150); // longer than SCROLL_SETTLE_MS
        await Promise.resolve();
        await Promise.resolve();
        await Promise.resolve();
      });
    const live = () => mockCaptured.filter((i) => !i.disposed).length;

    it('captures a scrolled page again once it settles, replacing and disposing only that page\'s texture', async () => {
      await render(wrap('a'));
      await rest();
      expect(mockCaptured).toHaveLength(2); // pages 0 and 1
      await act(async () => {
        scrollOf[0].begin(0);
        scrollOf[0].end(0);
      });
      await settle();
      expect(mockCaptured).toHaveLength(3); // only page 0 was captured again, not its neighbour
      expect(mockCaptured[0].disposed).toBe(true); // the stale texture was released
      expect(mockCaptured[1].disposed).toBe(false); // the neighbour's texture is untouched
      expect(live()).toBe(2);
    });

    it('captures nothing while the scroll is moving, and once after many scroll events', async () => {
      await render(wrap('a'));
      await rest();
      await act(async () => {
        scrollOf[0].begin(0);
      });
      await act(async () => {
        jest.advanceTimersByTime(2000); // the finger or momentum is still moving
      });
      expect(mockCaptured).toHaveLength(2);
      await act(async () => {
        for (let i = 0; i < 10; i++) {
          scrollOf[0].end(0);
          scrollOf[0].begin(0); // drag end then momentum begin, over and over
        }
        scrollOf[0].end(0);
      });
      await settle();
      expect(mockCaptured).toHaveLength(3); // one capture for all of it
    });

    it('a capture that a newer scroll overtakes never replaces the newer texture', async () => {
      await render(wrap('a'));
      await rest();
      let open: () => void = () => {};
      mockGate = new Promise<void>((resolve) => {
        open = resolve;
      });
      await act(async () => {
        scrollOf[0].end(0);
      });
      await act(async () => {
        jest.advanceTimersByTime(150); // the capture starts and waits on the gate
      });
      await act(async () => {
        scrollOf[0].begin(0); // the user scrolls again: that capture is out of date
      });
      mockGate = null;
      await act(async () => {
        open();
        await Promise.resolve();
        await Promise.resolve();
        await Promise.resolve();
      });
      expect(mockCaptured[2].disposed).toBe(true); // the older capture was discarded...
      expect(mockCaptured[0].disposed).toBe(false); // ...and the stored texture was not replaced by it
      await act(async () => {
        scrollOf[0].end(0);
      });
      await settle();
      expect(mockCaptured).toHaveLength(4);
      expect(mockCaptured[3].disposed).toBe(false); // the latest settled position is the one kept
      expect(mockCaptured[0].disposed).toBe(true);
      expect(live()).toBe(2);
    });

    it('a turn begun right after a scroll uses the live pages, not the stale texture; a settled page uses its texture', async () => {
      const q = await render(wrap('a'));
      await rest();
      await fireEvent.press(q.getByTestId('next'));
      expect(q.getByText('GPU curl')).toBeTruthy(); // not scrolled: the captured textures are used
      await act(async () => {
        jest.runAllTimers();
      });
      await rest();
      await act(async () => {
        scrollOf[1].begin(1);
        scrollOf[1].end(1);
      });
      await fireEvent.press(q.getByTestId('next')); // before the page settles
      expect(q.getByText('pages not ready: layered curl')).toBeTruthy();
    });

    it('disposes every texture, and abandons a pending scroll capture, when the reader closes', async () => {
      const q = await render(wrap('a'));
      await rest();
      await act(async () => {
        scrollOf[0].end(0);
      });
      await q.unmount();
      await act(async () => {
        jest.advanceTimersByTime(500);
      });
      expect(mockCaptured).toHaveLength(2); // the pending recapture never ran
      expect(mockCaptured.every((i) => i.disposed)).toBe(true);
    });

    it('a page that does not scroll behaves as before: no extra captures', async () => {
      await render(wrap('a'));
      await rest();
      await act(async () => {
        jest.advanceTimersByTime(5000);
      });
      expect(mockCaptured).toHaveLength(2);
    });
  });
});

describe('screen readers (TalkBack, VoiceOver)', () => {
  // RNTL's queries leave out what is hidden from screen readers, as they do; `includeHiddenElements` finds every page drawn.
  type Screen = Awaited<ReturnType<typeof render>>;
  const reachable = (q: Screen) => [0, 1, 2].filter((i) => q.queryAllByText(`page ${i}`).length > 0);
  const drawn = (q: Screen) => [0, 1, 2].filter((i) => q.queryAllByText(`page ${i}`, { includeHiddenElements: true }).length > 0);
  const landAndRest = async () => {
    await act(async () => {
      jest.runAllTimers();
    });
    await rest();
  };

  it('reach only the page being read, not the neighbours mounted behind it for their textures', async () => {
    const q = await render(wrap('a'));
    await rest();
    await fireEvent.press(q.getByTestId('next'));
    await landAndRest(); // on page 1, with pages 0 and 2 behind it
    expect(drawn(q)).toEqual([0, 1, 2]);
    expect(reachable(q)).toEqual([1]);
  });

  it('reach the two pages of a layered turn, but not the leaf of a GPU turn, which the canvas draws', async () => {
    const q = await render(wrap('a'));
    await fireEvent.press(q.getByTestId('next')); // before the first capture: the layered curl
    expect(q.getByText('pages not ready: layered curl')).toBeTruthy();
    expect(drawn(q)).toEqual([0, 1, 2]);
    expect(reachable(q)).toEqual([0, 1]); // the leaf and the page under it, drawn live; not page 2, behind
    expect(q.queryAllByText('page 0')).toHaveLength(1); // the copies of the leaf on its lifted paper are hidden
    await landAndRest();
    await fireEvent.press(q.getByTestId('next')); // page 1 over page 2, on the GPU curl
    expect(q.getByText('GPU curl')).toBeTruthy();
    expect(drawn(q)).toEqual([1, 2]);
    expect(reachable(q)).toEqual([2]);
  });
});

describe('the GPU canvas while the menu shows the page smaller', () => {
  // The page area of a 360 x 780 screen (344 x 740), out to whose edges the canvas may draw (BLEED).
  const AREA = { width: 344, height: 740 };
  const BLEED: Bleed = { left: 8, right: 8, top: 8, bottom: 32 };
  let shown: ReturnType<typeof usePageTurn> | null = null;
  function ShrinkHarness({ shrink }: { shrink: { top: number; bottom: number } | null }) {
    const turn = usePageTurn(3);
    useEffect(() => {
      shown = turn;
    });
    return (
      <>
        <Text testID="next" onPress={turn.next}>next</Text>
        <PageTurnView turn={turn} paper="#fff" renderKey="a" shrink={shrink} bleed={BLEED} renderPage={(i) => <Text>{`page ${i}`}</Text>} />
      </>
    );
  }
  /** Opens the page area, lets its textures be captured, and starts a turn on the GPU curl: the bleed the canvas gets. */
  const canvasDuringTurn = async (shrink: { top: number; bottom: number } | null) => {
    const q = await render(
      <GestureHandlerRootView>
        <ThemeProvider initial="light"><ShrinkHarness shrink={shrink} /></ThemeProvider>
      </GestureHandlerRootView>,
    );
    await fireEvent(q.getByTestId('page-turn'), 'layout', { nativeEvent: { layout: { x: 0, y: 0, ...AREA } } });
    await rest();
    await fireEvent.press(q.getByTestId('next'));
    expect(q.getByText('GPU curl')).toBeTruthy();
    return mockCurls[mockCurls.length - 1].bleed;
  };

  it('reaches further, so that scaled down with the page it still meets the edges of the screen', async () => {
    const bleed = await canvasDuringTurn({ top: 128, bottom: 88 }); // the menu's header and the part of its panel over the page
    const s = shown!.zoom.get();
    const shift = shown!.zoomY.get();
    expect(s).toBeCloseTo(500 / 740, 9);
    expect(shift).toBe(20);
    expect(bleed).toEqual(canvasBleed(BLEED, AREA.width, AREA.height, s, shift));
    // Its corners, as drawn: scaled about the page area's centre and moved down, they are the screen's.
    const w = AREA.width;
    const h = AREA.height;
    expect(w / 2 + (-bleed.left - w / 2) * s).toBeCloseTo(-BLEED.left, 9);
    expect(w / 2 + (w + bleed.right - w / 2) * s).toBeCloseTo(w + BLEED.right, 9);
    expect(h / 2 + shift + (-bleed.top - h / 2) * s).toBeCloseTo(-BLEED.top, 9);
    expect(h / 2 + shift + (h + bleed.bottom - h / 2) * s).toBeCloseTo(h + BLEED.bottom, 9);
  });

  it('reaches just the bleed it is given while the page is full size', async () => {
    expect(await canvasDuringTurn(null)).toBe(BLEED);
  });
});
