import React from 'react';
import { Text } from 'react-native';
import { cleanup, fireEvent, render } from '@testing-library/react-native';
import { PageScrollView, pageAt, usePageScroll } from '@/components/PageScroll';
import { BookPage } from '@/components/BookPage';
import { ThemeProvider } from '@/theme/ThemeProvider';
import { paperThemes } from '@/theme/tokens';

afterEach(async () => {
  await cleanup();
});

const VIEWPORT = 600;
const PAGE = 616; // page height plus the gap between pages

function Harness({ startAt = 0 }: { startAt?: number }) {
  const scroll = usePageScroll(3);
  return (
    <>
      <Text testID="page">{String(scroll.page)}</Text>
      <Text testID="next" onPress={scroll.next}>next</Text>
      <Text testID="prev" onPress={scroll.prev}>prev</Text>
      <Text testID="start" onPress={() => scroll.start(startAt)}>start</Text>
      <PageScrollView scroll={scroll} count={3} renderPage={(i) => <Text testID={`p${i}`}>{`page ${i}`}</Text>} />
    </>
  );
}

const scrollEvent = (y: number, contentHeight = PAGE * 3) => ({
  nativeEvent: { contentOffset: { x: 0, y }, layoutMeasurement: { width: 360, height: VIEWPORT }, contentSize: { width: 360, height: contentHeight } },
});

async function mount(startAt?: number) {
  const q = await render(<ThemeProvider initial="light"><Harness startAt={startAt} /></ThemeProvider>);
  const list = q.getByTestId('page-scroll');
  await fireEvent(list, 'layout', { nativeEvent: { layout: { x: 0, y: 0, width: 360, height: VIEWPORT } } });
  return { q, list };
}

async function layPages(q: Awaited<ReturnType<typeof render>>) {
  for (let i = 0; i < 3; i++) {
    // The page's onLayout sits on its wrapper, the parent of the rendered text.
    await fireEvent(q.getByTestId(`p${i}`).parent!, 'layout', { nativeEvent: { layout: { x: 0, y: i * PAGE, width: 360, height: VIEWPORT } } });
  }
}

describe('scroll layout', () => {
  it('reads the page whose top has passed 40% of the screen', () => {
    const offsets = [0, PAGE, PAGE * 2];
    expect(pageAt(offsets, 0, VIEWPORT)).toBe(0);
    expect(pageAt(offsets, PAGE - 300, VIEWPORT)).toBe(0); // next page only just below the middle
    expect(pageAt(offsets, PAGE - 200, VIEWPORT)).toBe(1); // its top passed 40% of the screen
    expect(pageAt(offsets, PAGE * 2, VIEWPORT)).toBe(2);
    expect(pageAt([], 500, VIEWPORT)).toBe(0); // before any page has been measured
  });

  it('draws every page once the screen height is known', async () => {
    const { q } = await mount();
    expect(q.getByText('page 0')).toBeTruthy();
    expect(q.getByText('page 2')).toBeTruthy();
  });

  it('follows scrolling, and counts the bottom of the book as the last page', async () => {
    const { q, list } = await mount();
    await layPages(q);
    const page = () => q.getByTestId('page').props.children;
    await fireEvent.scroll(list, scrollEvent(PAGE));
    expect(page()).toBe('1');
    await fireEvent.scroll(list, scrollEvent(10));
    expect(page()).toBe('0');
    // Short last page: the end is reached before its top passes 40%.
    await fireEvent.scroll(list, scrollEvent(PAGE * 2 - 400, PAGE * 2 + 200));
    expect(page()).toBe('2');
  });

  it('arrows move one page and stop at the ends', async () => {
    const { q } = await mount();
    await layPages(q);
    const page = () => q.getByTestId('page').props.children;
    await fireEvent.press(q.getByTestId('prev'));
    expect(page()).toBe('0');
    for (let i = 0; i < 4; i++) await fireEvent.press(q.getByTestId('next'));
    expect(page()).toBe('2');
    await fireEvent.press(q.getByTestId('prev'));
    expect(page()).toBe('1');
  });

  it('opens at the page the book layout was on', async () => {
    const { q } = await mount(2);
    await fireEvent.press(q.getByTestId('start'));
    expect(q.getByTestId('page').props.children).toBe('2');
  });

  it('grows a page with its content in the scroll layout', async () => {
    const q = await render(
      <ThemeProvider initial="light">
        <BookPage paper={paperThemes.cream} runningHead="संपूर्ण चातुर्मास" pageNumber={1} minHeight={500}>
          <Text>body</Text>
        </BookPage>
      </ThemeProvider>,
    );
    expect(q.toJSON()).toMatchObject({ props: { style: { minHeight: 500 } } });
  });
});
