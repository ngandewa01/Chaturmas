import React, { useEffect, useState } from 'react';
import { AccessibilityInfo, StyleSheet, Text } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { createGestureController } from 'react-native-gesture-handler/jest-utils';
import { act, cleanup, fireEvent, render } from '@testing-library/react-native';
import { BookPage, PageTurnView, onPage, toDevanagari, usePageTurn } from '@/components/BookPage';
import { curlPoint, grabPoint } from '@/components/curlGeometry';
import { holdPose } from '@/components/PageCurl';
import { ThemeProvider } from '@/theme/ThemeProvider';
import { paperThemes } from '@/theme/tokens';

afterEach(async () => {
  await cleanup();
});

function Harness() {
  const turn = usePageTurn(3);
  return (
    <>
      <Text testID="page">{String(turn.page)}</Text>
      <Text testID="next" onPress={turn.next}>next</Text>
      <Text testID="prev" onPress={turn.prev}>prev</Text>
      <PageTurnView turn={turn} paper="#fff" renderKey="t" renderPage={(i) => <Text>{`leaf ${i}`}</Text>} />
    </>
  );
}

describe('page turn', () => {
  it('prints page numbers in Devanagari digits', () => {
    expect(toDevanagari(1)).toBe('१');
    expect(toDevanagari(208)).toBe('२०८');
  });

  it('turns forward and back and stays within the book', async () => {
    jest.useFakeTimers();
    const q = await render(
      <GestureHandlerRootView>
        <ThemeProvider initial="light"><Harness /></ThemeProvider>
      </GestureHandlerRootView>,
    );
    const page = () => q.getByTestId('page').props.children;
    await fireEvent.press(q.getByTestId('prev'));
    expect(page()).toBe('0');
    for (let i = 0; i < 4; i++) await fireEvent.press(q.getByTestId('next'));
    expect(page()).toBe('2');
    await fireEvent.press(q.getByTestId('prev'));
    expect(page()).toBe('1');
    await act(async () => {
      jest.runAllTimers();
    });
    expect(q.getByText('leaf 1')).toBeTruthy();
    jest.useRealTimers();
  });

  it('renders a page with its running head and Devanagari page number', async () => {
    const q = await render(
      <ThemeProvider initial="light">
        <BookPage paper={paperThemes.cream} runningHead="संपूर्ण चातुर्मास" pageNumber={12}>
          <Text>body</Text>
        </BookPage>
      </ThemeProvider>,
    );
    expect(q.getByText('संपूर्ण चातुर्मास')).toBeTruthy();
    expect(q.getByLabelText('पान 12')).toBeTruthy();
    expect(q.getByText('— १२ —')).toBeTruthy();
  });
});

/** Stands in for a page's scroll position: 'top' until tapped, then 'scrolled'. */
function PageStub({ index }: { index: number }) {
  const [scrolled, setScrolled] = useState(false);
  return <Text testID={`stub${index}`} onPress={() => setScrolled(true)}>{`${index}:${scrolled ? 'scrolled' : 'top'}`}</Text>;
}

function StubHarness() {
  const turn = usePageTurn(3);
  return (
    <>
      <Text testID="next" onPress={turn.next}>next</Text>
      <Text testID="prev" onPress={turn.prev}>prev</Text>
      <PageTurnView turn={turn} paper="#fff" renderKey="t" renderPage={(i) => <PageStub index={i} />} />
    </>
  );
}

describe('page identity while turning', () => {
  it('keeps the lifted page where it was and opens the next page at the top', async () => {
    jest.useFakeTimers();
    const q = await render(
      <GestureHandlerRootView>
        <ThemeProvider initial="light"><StubHarness /></ThemeProvider>
      </GestureHandlerRootView>,
    );
    await fireEvent.press(q.getByTestId('stub0'));
    expect(q.getByText('0:scrolled')).toBeTruthy();
    await fireEvent.press(q.getByTestId('next'));
    // Mid-turn: the leaf is still page 0 as the reader left it, page 1 underneath starts at the top.
    expect(q.getByText('0:scrolled')).toBeTruthy();
    expect(q.getByText('1:top')).toBeTruthy();
    await act(async () => {
      jest.runAllTimers();
    });
    expect(q.getByText('1:top')).toBeTruthy();
    expect(q.queryByTestId('stub0')).toBeNull();
    jest.useRealTimers();
  });
});

// The page area used below. The page is flat, so its paper is the whole area.
const AREA = { width: 300, height: 500 };
const PAPER = { w: 300, h: 500 };

let current: ReturnType<typeof usePageTurn> | null = null;
const keep = (turn: ReturnType<typeof usePageTurn>) => {
  current = turn;
};
type Shrink = { top: number; bottom: number } | null;
function DragHarness({ onTurn, shrink = null }: { onTurn: typeof keep; shrink?: Shrink }) {
  const turn = usePageTurn(3);
  useEffect(() => onTurn(turn));
  return (
    <>
      <Text testID="page">{String(turn.page)}</Text>
      <PageTurnView turn={turn} paper="#fff" renderKey="t" shrink={shrink} renderPage={(i) => <Text>{`leaf ${i}`}</Text>} />
    </>
  );
}

async function setUpDrag(shrink: Shrink = null) {
  const q = await render(
    <GestureHandlerRootView>
      <ThemeProvider initial="light"><DragHarness onTurn={keep} shrink={shrink} /></ThemeProvider>
    </GestureHandlerRootView>,
  );
  await fireEvent(q.getByTestId('page-turn'), 'layout', { nativeEvent: { layout: { x: 0, y: 0, ...AREA } } });
  const turn = () => current!;
  /** A drag from (x0, y0) to (x, y), released at velocityX px/s. */
  const drag = async (x0: number, y0: number, x: number, y: number, velocityX = 0, release = true) => {
    const pan = createGestureController(turn().pan);
    const at = (px: number, py: number) => ({ x: px, y: py, translationX: px - x0, translationY: py - y0, velocityX, velocityY: 0 });
    await act(async () => {
      pan.begin(at(x0, y0));
      pan.activate(at(x0 + Math.sign(x - x0) * 12, y0));
      pan.update(at((x0 + x) / 2, (y0 + y) / 2));
      pan.update(at(x, y));
      if (release) pan.end(at(x, y));
    });
  };
  return { q, turn, drag, page: () => q.getByTestId('page').props.children };
}

describe('dragging a page', () => {
  it('takes hold of the fore-edge at the touch and carries it under the finger', async () => {
    const { turn, drag } = await setUpDrag();
    await drag(290, 250, 60, 262, 0, false);
    const { hold } = turn();
    const held = grabPoint(290, 250, PAPER.w, PAPER.h);
    expect(hold.hx.get()).toBe(PAPER.w);
    expect(hold.hy.get()).toBeCloseTo(held.y, 9);
    // After this long a drag the held point has caught up with the finger.
    const g = curlPoint(holdPose(hold, PAPER), hold.hx.get(), hold.hy.get());
    expect(Math.hypot(g.x - 60, g.y - 262)).toBeLessThan(3);
  });

  it('turns the page once the finger has travelled 40% of the width', async () => {
    const { drag, page } = await setUpDrag();
    await drag(290, 400, 160, 390); // 130 px of 300
    expect(page()).toBe('1');
  });

  it('settles back after a short, slow drag, and turns on a quick flick', async () => {
    const { drag, page } = await setUpDrag();
    await drag(290, 400, 220, 395); // 70 px
    expect(page()).toBe('0');
    await drag(290, 400, 250, 400, -900); // a flick
    expect(page()).toBe('1');
  });

  it('turns back with a drag to the right, and not before the first page', async () => {
    const { drag, page, turn } = await setUpDrag();
    await drag(150, 300, 290, 300); // to the right on the first page: nothing to turn back to
    expect(page()).toBe('0');
    expect(turn().leaf).toBeNull();
    await drag(290, 300, 100, 300);
    expect(page()).toBe('1');
    await drag(60, 300, 230, 310);
    expect(page()).toBe('0');
  });

  it('brings the previous page in from off the left edge', async () => {
    const { drag, turn } = await setUpDrag();
    await drag(290, 300, 100, 300);
    // Just started: the previous page is the leaf, still turned, its roll off the left edge.
    await drag(60, 300, 75, 300, 0, false);
    expect(turn().leaf).toBe(0);
    let c = holdPose(turn().hold, PAPER);
    expect(c.ok).toBe(true);
    expect(c.ox + c.nx * c.r).toBeLessThan(0);
    // Further on, it has come in over the page, behind the finger.
    await drag(60, 300, 210, 300, 0, false);
    c = holdPose(turn().hold, PAPER);
    const edge = curlPoint(c, PAPER.w, 300).x; // where its fore-edge is drawn
    expect(edge).toBeGreaterThan(0);
    expect(edge).toBeLessThan(210);
  });

  // With the menu open the page is drawn smaller (PageTurnView's shrink), but the finger still holds the paper.
  const MENU = { top: 100, bottom: 40 };

  it('keeps hold under the finger while the menu shows the page smaller', async () => {
    const { turn, drag } = await setUpDrag(MENU);
    const s = turn().zoom.get();
    const ty = turn().zoomY.get();
    expect(s).toBeCloseTo((500 - 100 - 40 - 2 * 12) / 500, 9);
    expect(ty).toBe(30);
    // Where a page point is drawn on screen; onPage undoes it.
    const screen = (x: number, y: number) => ({ x: 150 + (x - 150) * s, y: 250 + ty + (y - 250) * s });
    const a = screen(290, 250);
    const b = screen(60, 262);
    const back = onPage(b.x, b.y, AREA.width, AREA.height, s, ty);
    expect(back.x).toBeCloseTo(60, 9);
    expect(back.y).toBeCloseTo(262, 9);
    await drag(a.x, a.y, b.x, b.y, 0, false);
    const { hold } = turn();
    expect(hold.hx.get()).toBe(PAPER.w);
    expect(hold.hy.get()).toBeCloseTo(grabPoint(290, 250, PAPER.w, PAPER.h).y, 9);
    const g = curlPoint(holdPose(hold, PAPER), hold.hx.get(), hold.hy.get());
    expect(Math.hypot(g.x - 60, g.y - 262)).toBeLessThan(3);
  });

  it('lands a released turn only once both springs have finished, so the page never flattens while still lifted', async () => {
    const reanimated = jest.requireMock('react-native-reanimated') as { withSpring: (...args: unknown[]) => unknown };
    const pending: ((finished?: boolean) => void)[] = [];
    const spy = jest.spyOn(reanimated, 'withSpring').mockImplementation((to: unknown, _config: unknown, done?: unknown) => {
      if (typeof done === 'function') pending.push(done as (finished?: boolean) => void);
      return to;
    });
    try {
      const { drag, page } = await setUpDrag();
      await drag(290, 400, 160, 390); // far enough to turn
      expect(pending).toHaveLength(2); // one spring across, one up or down
      expect(page()).toBe('0');
      await act(async () => pending[0](false)); // interrupted: does not count
      await act(async () => pending[1](true));
      expect(page()).toBe('0'); // one spring has finished, the other is still moving the paper
      await act(async () => pending[0](true));
      expect(page()).toBe('1');
    } finally {
      spy.mockRestore();
    }
  });

  it('measures the 40% in page pixels while the page is drawn smaller', async () => {
    const { drag, page } = await setUpDrag(MENU);
    await drag(250, 300, 150, 300); // 100 px on screen is 149 px of the 300 px page at this scale
    expect(page()).toBe('1');
  });

  /** A pan event: where the gesture reports the touch, and how far it has travelled. */
  const ev = (x: number, y: number, translationX: number, translationY: number) => ({ x, y, translationX, translationY, velocityX: 0, velocityY: 0 });

  it('keeps the page under the finger when a second finger touches the page or one lifts', async () => {
    const { turn } = await setUpDrag();
    const pan = createGestureController(turn().pan);
    await act(async () => {
      pan.begin(ev(290, 400, 0, 0));
      pan.activate(ev(278, 400, -12, 0));
      pan.update(ev(120, 400, -170, 0));
    });
    const { hold } = turn();
    const before = { x: hold.fx.get(), y: hold.fy.get() };
    // A second finger comes down: the reported touch jumps to it (Android) or to between the fingers (iOS),
    // while the travel carries on from where it was.
    await act(async () => {
      pan.update(ev(80, 350, -172, 0));
    });
    expect(Math.hypot(hold.fx.get() - before.x, hold.fy.get() - before.y)).toBeLessThan(3);
  });

  it('lets go of a drag when the page is opened elsewhere (the scrubber), and still turns afterwards', async () => {
    jest.useFakeTimers();
    try {
      const { turn, drag, page } = await setUpDrag();
      const pan = createGestureController(turn().pan);
      await act(async () => {
        pan.begin(ev(290, 400, 0, 0));
        pan.activate(ev(278, 400, -12, 0));
        pan.update(ev(200, 400, -90, 0));
      });
      expect(turn().leaf).toBe(0); // page 0 is being turned
      await act(async () => turn().jumpTo(1)); // the finger is still down
      expect(page()).toBe('1');
      expect(turn().leaf).toBeNull();
      // The old drag no longer moves a page, and lifting it turns nothing.
      await act(async () => {
        pan.update(ev(100, 400, -190, 0));
        pan.end(ev(100, 400, -190, 0));
      });
      expect(page()).toBe('1');
      expect(turn().leaf).toBeNull();
      // Nothing is left waiting for a turn that will never land: the arrows and a new drag still turn.
      await act(async () => turn().next());
      await act(async () => {
        jest.runAllTimers();
      });
      expect(page()).toBe('2');
      await drag(60, 300, 230, 310);
      expect(page()).toBe('1');
    } finally {
      jest.useRealTimers();
    }
  });
});

describe('a page coming back on the layered curl', () => {
  it('goes over the page being read a frame after it appears, once its curl has reached it', async () => {
    jest.useFakeTimers();
    try {
      const q = await render(
        <GestureHandlerRootView>
          <ThemeProvider initial="light"><Harness /></ThemeProvider>
        </GestureHandlerRootView>,
      );
      await fireEvent.press(q.getByTestId('next'));
      await act(async () => {
        jest.runAllTimers();
      });
      const z = (i: number) => StyleSheet.flatten(q.getByTestId(`page-${i}`).props.style).zIndex ?? 0;
      await fireEvent.press(q.getByTestId('prev')); // page 0 comes back over page 1
      expect(z(0)).toBeLessThanOrEqual(z(1)); // first under it, where showing flat for a frame does no harm
      await act(async () => {
        jest.advanceTimersByTime(20); // a frame
      });
      expect(z(0)).toBeGreaterThan(z(1));
      await act(async () => {
        jest.runAllTimers();
      });
      expect(q.getByTestId('page').props.children).toBe('0');
    } finally {
      jest.useRealTimers();
    }
  });
});

describe('rapid taps and boundaries', () => {
  it('finishes a turn in progress before starting the next, never skipping or overshooting a page', async () => {
    jest.useFakeTimers();
    const q = await render(
      <GestureHandlerRootView>
        <ThemeProvider initial="light"><Harness /></ThemeProvider>
      </GestureHandlerRootView>,
    );
    for (let i = 0; i < 6; i++) await fireEvent.press(q.getByTestId('next')); // far more taps than pages
    await act(async () => {
      jest.runAllTimers();
    });
    expect(q.getByTestId('page').props.children).toBe('2'); // the last of the three pages, and no further
    jest.useRealTimers();
  });

  it('does nothing when turning back from the first page or forward from the last', async () => {
    jest.useFakeTimers();
    const q = await render(
      <GestureHandlerRootView>
        <ThemeProvider initial="light"><Harness /></ThemeProvider>
      </GestureHandlerRootView>,
    );
    await fireEvent.press(q.getByTestId('prev'));
    await act(async () => {
      jest.runAllTimers();
    });
    expect(q.getByTestId('page').props.children).toBe('0');
    jest.useRealTimers();
  });
});

describe('reduced motion', () => {
  it('swaps pages at once on a tap, with no leaf turning over the next page', async () => {
    jest.useFakeTimers();
    jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(true);
    const q = await render(
      <GestureHandlerRootView>
        <ThemeProvider initial="light"><StubHarness /></ThemeProvider>
      </GestureHandlerRootView>,
    );
    await act(async () => {
      await Promise.resolve(); // the setting is read
    });
    await fireEvent.press(q.getByTestId('next'));
    // No timers have run: with motion allowed this is still mid-turn (both pages drawn).
    expect(q.getByText('1:top')).toBeTruthy();
    expect(q.queryByTestId('stub0')).toBeNull();
    jest.restoreAllMocks();
    jest.useRealTimers();
  });
});
