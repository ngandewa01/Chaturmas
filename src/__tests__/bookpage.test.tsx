import React, { useState } from 'react';
import { Text } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { act, cleanup, fireEvent, render } from '@testing-library/react-native';
import { BookPage, PageTurnView, edgeAngle, shouldCommit, toDevanagari, usePageTurn } from '@/components/BookPage';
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
      <PageTurnView turn={turn} renderPage={(i) => <Text>{`leaf ${i}`}</Text>} />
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
      <PageTurnView turn={turn} renderPage={(i) => <PageStub index={i} />} />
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
  it('keeps the fore-edge under the finger', () => {
    expect(edgeAngle(300, 300)).toBeCloseTo(0); // edge at the right: page flat
    expect(edgeAngle(150, 300)).toBeCloseTo(-60); // halfway across: cos(60°) = 0.5
    expect(edgeAngle(0, 300)).toBeCloseTo(-90); // edge at the spine: edge-on
    expect(edgeAngle(-40, 300)).toBeCloseTo(-90); // clamped past the spine
    expect(edgeAngle(360, 300)).toBeCloseTo(0); // clamped past the right edge
  });

  it('completes a forward turn past halfway or on a left flick, and settles back otherwise', () => {
    expect(shouldCommit(1, -70, 0)).toBe(true); // edge past the middle
    expect(shouldCommit(1, -50, 0)).toBe(false); // edge not yet at the middle
    expect(shouldCommit(1, -20, 0)).toBe(false);
    expect(shouldCommit(1, -20, -800)).toBe(true); // quick flick left
    expect(shouldCommit(1, -70, 800)).toBe(false); // flicked back to the right
  });

  it('completes a backward turn past halfway or on a right flick', () => {
    expect(shouldCommit(-1, -20, 0)).toBe(true);
    expect(shouldCommit(-1, -70, 0)).toBe(false);
    expect(shouldCommit(-1, -50, 0)).toBe(true);
    expect(shouldCommit(-1, -70, 800)).toBe(true);
    expect(shouldCommit(-1, -20, -800)).toBe(false);
  });
});
