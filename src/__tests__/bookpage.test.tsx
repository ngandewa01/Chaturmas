import React from 'react';
import { Text } from 'react-native';
import { act, cleanup, fireEvent, render } from '@testing-library/react-native';
import { BookPage, PageTurnView, toDevanagari, usePageTurn } from '@/components/BookPage';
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
    const q = await render(<ThemeProvider initial="light"><Harness /></ThemeProvider>);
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
