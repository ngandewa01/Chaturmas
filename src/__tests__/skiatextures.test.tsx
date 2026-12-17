import React from 'react';
import { StyleSheet, Text } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { act, cleanup, fireEvent, render } from '@testing-library/react-native';
import { PageTurnView, usePageTurn } from '@/components/BookPage';
import { ThemeProvider } from '@/theme/ThemeProvider';

// A stand-in for Skia: every mockCaptured image is a counted, disposable object.
const mockCaptured: { page: string; disposed: boolean }[] = [];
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
    SkiaCurl: () => null,
  }),
}));

function Harness({ renderKey = 'a' }: { renderKey?: string }) {
  const turn = usePageTurn(3);
  return (
    <>
      <Text testID="next" onPress={turn.next}>next</Text>
      <Text testID="prev" onPress={turn.prev}>prev</Text>
      <PageTurnView turn={turn} paper="#fff" renderKey={renderKey} renderPage={(i) => <Text>{`page ${i}`}</Text>} />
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
    const z = (i: number) => StyleSheet.flatten(q.getByTestId(`page-${i}`).props.style).zIndex ?? 0;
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
});
