import React, { useState } from 'react';
import { AccessibilityInfo, Text } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { act, cleanup, fireEvent, render } from '@testing-library/react-native';
import { BookPage, PageTurnView, shouldCommit, turnProgress, toDevanagari, usePageTurn } from '@/components/BookPage';
import { coneCurl, conePoint } from '@/components/curlGeometry';
import { ROLL_R, curlUniforms, foldPose, foldReach, foldShadow } from '@/components/PageCurl';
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
      <PageTurnView turn={turn} paper="#fff" edgeColor="#eee" renderKey="t" renderPage={(i) => <Text>{`leaf ${i}`}</Text>} />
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
      <PageTurnView turn={turn} paper="#fff" edgeColor="#eee" renderKey="t" renderPage={(i) => <PageStub index={i} />} />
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

describe('finger tracking', () => {
  it('maps a drag to how far the page has turned', () => {
    // Forward: starts flat, the finger moves left; 0.85 of the width carries it all the way.
    expect(turnProgress(1, 0, 300)).toBeCloseTo(0);
    expect(turnProgress(1, -127.5, 300)).toBeCloseTo(0.5);
    expect(turnProgress(1, -255, 300)).toBeCloseTo(1);
    expect(turnProgress(1, -400, 300)).toBe(1); // clamped
    expect(turnProgress(1, 40, 300)).toBe(0); // dragging the wrong way does nothing
    // Back: the page waits off the left edge (1) and follows the finger right.
    expect(turnProgress(-1, 0, 300)).toBeCloseTo(1);
    expect(turnProgress(-1, 127.5, 300)).toBeCloseTo(0.5);
    expect(turnProgress(-1, 400, 300)).toBe(0);
  });

  it('completes a forward turn past 40% or on a left flick, and settles back otherwise', () => {
    expect(shouldCommit(1, 0.5, 0)).toBe(true);
    expect(shouldCommit(1, 0.3, 0)).toBe(false);
    expect(shouldCommit(1, 0.1, -800)).toBe(true); // quick flick left
    expect(shouldCommit(1, 0.5, 800)).toBe(false); // flicked back to the right
  });

  it('completes a backward turn past 40% or on a right flick', () => {
    expect(shouldCommit(-1, 0.5, 0)).toBe(true);
    expect(shouldCommit(-1, 0.8, 0)).toBe(false);
    expect(shouldCommit(-1, 0.9, 800)).toBe(true);
    expect(shouldCommit(-1, 0.3, -800)).toBe(false);
  });
});

describe('page fold geometry', () => {
  const W = 300;
  const H = 500;

  it('starts flat at the bottom-right corner and ends as a vertical line on the left edge', () => {
    const start = foldPose(0, W, H, 1);
    expect(start.mx).toBeCloseTo(W);
    expect(start.my).toBeCloseTo(H);
    expect(start.len).toBeCloseTo(0);
    const end = foldPose(1, W, H, 1);
    expect(end.mx).toBeCloseTo(0); // fold on the left edge
    expect(end.phi).toBeCloseTo(0); // vertical fold
  });

  it('folds along the perpendicular bisector of the corner and where it was pulled', () => {
    const p = 0.4;
    const f = foldPose(p, W, H, 1);
    // The pulled corner F is the reflection of C=(W,H) across the fold; so M is their midpoint
    // and the normal points from F to C.
    const nx = Math.cos(f.phi);
    const ny = Math.sin(f.phi);
    const fx = W - 2 * W * p;
    expect(f.mx).toBeCloseTo((W + fx) / 2);
    expect(f.len).toBeGreaterThan(0);
    expect(nx * (W - fx) + ny * (H - (f.my * 2 - H))).toBeCloseTo(f.len); // (C-F) is along the normal
    expect(ny).toBeGreaterThan(0); // the corner rises, so the fold leans
  });

  it('lifts from the top corner as a mirror image of the bottom', () => {
    const bottom = foldPose(0.4, W, H, 1);
    const top = foldPose(0.4, W, H, 0);
    expect(top.mx).toBeCloseTo(bottom.mx);
    expect(top.my).toBeCloseTo(H - bottom.my);
    expect(top.phi).toBeCloseTo(-bottom.phi);
    expect(foldPose(0, W, H, 0).my).toBeCloseTo(0); // starts at the top-right corner
  });

  it('folds vertically all the way when taken at mid-height, and leans more the nearer the edge', () => {
    for (const p of [0.1, 0.5, 0.9]) expect(foldPose(p, W, H, 0.5).phi).toBeCloseTo(0);
    expect(foldPose(0.4, W, H, 0.5).my).toBeCloseTo(H / 2);
    expect(foldPose(0.4, W, H, 0.75).phi).toBeGreaterThan(0);
    expect(foldPose(0.4, W, H, 1).phi).toBeGreaterThan(foldPose(0.4, W, H, 0.75).phi);
  });

  it('leans with the finger: up and down tilt a mid-height fold opposite ways, and it ends vertical', () => {
    expect(foldPose(0.4, W, H, 0.5, 0.2).phi).toBeLessThan(0);
    expect(foldPose(0.4, W, H, 0.5, -0.2).phi).toBeGreaterThan(0);
    expect(foldPose(1, W, H, 0.5, 0.3).phi).toBeCloseTo(0);
  });

  it('gives the shader a unit normal; a corner lift is a cone and a middle grab a (nearly) cylinder', () => {
    const mid = curlUniforms(0.4, W, H, 0.5, 0);
    expect(mid.ok).toBe(true);
    expect(Math.hypot(mid.nx, mid.ny)).toBeCloseTo(1);
    const corner = curlUniforms(0.4, W, H, 1, 0);
    expect(corner.gamma).toBeCloseTo(0.12, 2);
    expect(mid.gamma).toBeLessThan(0.03); // the apex is far off the page, so the roll hardly widens
    expect(curlUniforms(0.4, W, H, 0.5, 0.3).gamma).toBeGreaterThan(mid.gamma); // leaning towards a corner makes it a cone again
    expect(mid.ay).toBeGreaterThan(H); // the middle grab's apex is below the page
  });

  it('puts the cone apex where the fold leaves the page, on the side of the grabbed corner', () => {
    for (const grab of [1, 0]) {
      for (const p of [0.1, 0.3, 0.5, 0.7]) {
        const c = coneCurl(p, W, H, grab, 0);
        expect(c.ok).toBe(true);
        const onEdge = Math.abs(c.ay) < 1e-6 || Math.abs(c.ay - H) < 1e-6 || Math.abs(c.ax) < 1e-6 || Math.abs(c.ax - W) < 1e-6;
        expect(onEdge).toBe(true);
        expect(Math.abs(c.ay - (grab === 1 ? H : 0))).toBeLessThan(1e-6); // bottom grab: apex on the bottom edge
        expect(c.tx * c.nx + c.ty * c.ny).toBeCloseTo(0); // t is along the fold, n across it
        expect(c.ty * (grab === 1 ? 1 : -1)).toBeLessThan(0); // t runs from the apex into the page
      }
    }
  });

  it('carries the pulled corner to the finger, within a few pixels while it is on the page', () => {
    for (const grab of [1, 0.5, 0]) {
      for (const p of [0.1, 0.3, 0.5]) {
        const c = coneCurl(p, W, H, grab, 0);
        const cy = grab * H;
        const ux = (W - c.ax) * c.tx + (cy - c.ay) * c.ty;
        const vv = (W - c.ax) * c.nx + (cy - c.ay) * c.ny;
        const g = conePoint(Math.hypot(ux, vv), Math.atan2(vv, ux), c.gamma);
        const f = foldPose(p, W, H, grab, 0);
        const fx = 2 * f.mx - W;
        const fy = 2 * f.my - cy;
        expect(Math.hypot(c.ax + c.tx * g.u + c.nx * g.v - fx, c.ay + c.ty * g.u + c.ny * g.v - fy)).toBeLessThan(20);
      }
    }
  });

  it('keeps the page flat when there is no fold, and the apex moves smoothly as the page turns', () => {
    expect(curlUniforms(0, W, H, 1, 0).ok).toBe(false);
    expect(curlUniforms(0, W, H, 1, 0).ax).toBeGreaterThan(W * 100);
    let prev = coneCurl(0.02, W, H, 1, 0);
    for (let p = 0.03; p < 0.9; p += 0.01) {
      const c = coneCurl(p, W, H, 1, 0);
      expect(Math.hypot(c.ax - prev.ax, c.ay - prev.ay)).toBeLessThan(15); // no jumps between frames
      expect(c.nx * prev.nx + c.ny * prev.ny).toBeGreaterThan(0.9);
      prev = c;
    }
  });

  it('grows the roll from nothing so a small lift does not jump', () => {
    expect(foldPose(0, W, H, 1).u0).toBeCloseTo(0);
    expect(foldPose(0.01, W, H, 1).u0).toBeGreaterThan(-5);
    expect(foldPose(0.5, W, H, 1).u0).toBeCloseTo(-(Math.PI * ROLL_R) / 2); // full roll
  });

  it('fades the shadow in and out and reaches every corner', () => {
    expect(foldShadow(0)).toBe(0);
    expect(foldShadow(0.5)).toBe(1);
    expect(foldShadow(1)).toBe(0);
    expect(foldReach(W, H)).toBeGreaterThanOrEqual(Math.hypot(W, H));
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
