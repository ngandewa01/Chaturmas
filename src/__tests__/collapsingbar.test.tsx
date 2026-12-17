import React, { useEffect } from 'react';
import { Text } from 'react-native';
import { cleanup, fireEvent, render } from '@testing-library/react-native';
import { SLIM_HEIGHT, TRAVEL, fullShift, slimReveal, slimWanted, travelAfter } from '@/components/CollapsingBar';
import { PageScrollView, usePageScroll } from '@/components/PageScroll';
import { ReaderSettings } from '@/components/ReaderSettings';
import { ThemeProvider } from '@/theme/ThemeProvider';

jest.mock('@expo/vector-icons', () => ({ Ionicons: () => null }));

afterEach(async () => {
  await cleanup();
});

const HEADER = 128;
const DEEP = HEADER + SLIM_HEIGHT * 2 + 100; // well past the point where direction decides

describe('header bar rules', () => {
  it('travel counts in the current direction and starts again when it reverses', () => {
    expect(travelAfter(0, 10)).toBe(10);
    expect(travelAfter(10, 15)).toBe(25);
    expect(travelAfter(25, -4)).toBe(-4); // reversed: only the new movement counts
    expect(travelAfter(-4, -6)).toBe(-10);
    expect(travelAfter(-10, 0)).toBe(-10);
  });

  it('keeps the slim bar near the top, then follows the scroll direction', () => {
    expect(slimWanted(0, 500, true, HEADER)).toBe(true); // at the top
    expect(slimWanted(HEADER + SLIM_HEIGHT, 500, true, HEADER)).toBe(true); // header only just gone
    expect(slimWanted(DEEP, TRAVEL + 1, true, HEADER)).toBe(false); // reading down: tucked away
    expect(slimWanted(DEEP, -(TRAVEL + 1), false, HEADER)).toBe(true); // scrolled back up: returns
    expect(slimWanted(DEEP, 5, false, HEADER)).toBe(false); // a small wobble changes nothing
    expect(slimWanted(DEEP, -5, true, HEADER)).toBe(true);
  });

  it('shows the slim bar as the full header leaves, and the header scrolls away with the page', () => {
    expect(slimReveal(0, HEADER, 1)).toBe(0);
    expect(slimReveal(HEADER - SLIM_HEIGHT, HEADER, 1)).toBe(0);
    expect(slimReveal(HEADER - SLIM_HEIGHT / 2, HEADER, 1)).toBeCloseTo(0.5);
    expect(slimReveal(HEADER, HEADER, 1)).toBe(1);
    expect(slimReveal(HEADER * 3, HEADER, 1)).toBe(1);
    expect(slimReveal(HEADER * 3, HEADER, 0)).toBe(0); // tucked away
    expect(fullShift(40, HEADER)).toBe(-40); // one to one with the finger
    expect(fullShift(HEADER * 2, HEADER)).toBe(-HEADER); // stops once it is gone
    expect(fullShift(-30, HEADER)).toBe(0); // rubber-banding at the top does not move it
  });
});

type Scroll = ReturnType<typeof usePageScroll>;

function Harness({ onReady }: { onReady: (s: Scroll) => void }) {
  const scroll = usePageScroll(3);
  useEffect(() => {
    onReady(scroll);
  }, [scroll, onReady]);
  return <PageScrollView scroll={scroll} count={3} renderPage={(i) => <Text>{`page ${i}`}</Text>} />;
}

const scrollTo = (y: number) => ({
  nativeEvent: { contentOffset: { x: 0, y }, layoutMeasurement: { width: 360, height: 600 }, contentSize: { width: 360, height: 1848 } },
});

describe('header bar while scrolling', () => {
  async function mount() {
    let latest!: Scroll;
    const q = await render(<ThemeProvider initial="light"><Harness onReady={(s) => { latest = s; }} /></ThemeProvider>);
    const list = q.getByTestId('page-scroll');
    await fireEvent(list, 'layout', { nativeEvent: { layout: { x: 0, y: 0, width: 360, height: 600 } } });
    return { list, bar: () => latest.bar };
  }

  it('follows the finger, hides when reading on and returns on the way back up', async () => {
    const { list, bar } = await mount();
    expect(bar().slim.get()).toBe(1);

    await fireEvent.scroll(list, scrollTo(60));
    expect(bar().y.get()).toBe(60);
    expect(bar().slim.get()).toBe(1); // header leaving: the slim bar stays

    await fireEvent.scroll(list, scrollTo(DEEP));
    expect(bar().slim.get()).toBe(0); // reading down: tucked away

    await fireEvent.scroll(list, scrollTo(DEEP - 5));
    expect(bar().slim.get()).toBe(0); // a small wobble up is ignored

    await fireEvent.scroll(list, scrollTo(DEEP - 30));
    expect(bar().slim.get()).toBe(1); // clearly scrolling up: back

    await fireEvent.scroll(list, scrollTo(DEEP + 40));
    expect(bar().slim.get()).toBe(0);
  });

  it('treats rubber-banding above the top as the top', async () => {
    const { list, bar } = await mount();
    await fireEvent.scroll(list, scrollTo(-40));
    expect(bar().y.get()).toBe(0);
    expect(bar().slim.get()).toBe(1);
  });

  it('puts the header back in full when asked', async () => {
    const { list, bar } = await mount();
    await fireEvent.scroll(list, scrollTo(DEEP));
    expect(bar().slim.get()).toBe(0);
    bar().y.set(0); // what resetBar does, via the hook
    await fireEvent.scroll(list, scrollTo(0));
    expect(bar().y.get()).toBe(0);
    expect(bar().slim.get()).toBe(1);
  });
});

describe('reader settings sheet', () => {
  const props = {
    layout: 'book' as const,
    paperKey: 'cream' as const,
    fontSize: 18,
    lineSpacing: 1.8,
    fontKey: 'serif' as const,
  };
  const noop = () => {};
  const show = (extra: Partial<React.ComponentProps<typeof ReaderSettings>> = {}) =>
    render(
      <ThemeProvider initial="light">
        <ReaderSettings {...props} onLayout={noop} onPaper={noop} onFontSize={noop} onLineSpacing={noop} onFont={noop} onClose={noop} {...extra} />
      </ThemeProvider>,
    );

  it('has a close button that closes it', async () => {
    const onClose = jest.fn();
    const q = await show({ onClose });
    await fireEvent.press(q.getByRole('button', { name: 'बंद करा' }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('closes when the dimmed page outside it is tapped, and says so to screen readers', async () => {
    const onClose = jest.fn();
    const q = await show({ onClose });
    await fireEvent.press(q.getByRole('button', { name: 'वाचन सेटिंग्ज बंद करा' }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('switches layout without closing', async () => {
    const onClose = jest.fn();
    const onLayout = jest.fn();
    const q = await show({ onClose, onLayout });
    await fireEvent.press(q.getByTestId('tab-layout'));
    await fireEvent.press(q.getByTestId('layout-scroll'));
    expect(onLayout).toHaveBeenCalledWith('scroll');
    expect(onClose).not.toHaveBeenCalled();
  });

  it('has three tabs: text, layout and theme, each with its own controls', async () => {
    const q = await show();
    expect(q.getByTestId('font-larger')).toBeTruthy(); // the text tab is open first
    expect(q.getByTestId('font-serif')).toBeTruthy();
    expect(q.queryByTestId('spacing-more')).toBeNull();
    await fireEvent.press(q.getByTestId('tab-layout'));
    expect(q.getByTestId('spacing-more')).toBeTruthy();
    expect(q.getByTestId('layout-book')).toBeTruthy();
    await fireEvent.press(q.getByTestId('tab-theme'));
    expect(q.getByRole('radio', { name: 'कागद पान' })).toBeTruthy();
    expect(q.getByTestId('preset-lowVision')).toBeTruthy();
  });

  it('applies a preset as text size and line spacing together, and marks the one in use', async () => {
    const onFontSize = jest.fn();
    const onLineSpacing = jest.fn();
    const q = await show({ onFontSize, onLineSpacing });
    await fireEvent.press(q.getByTestId('tab-theme'));
    expect(q.getByTestId('preset-standard').props.accessibilityState.selected).toBe(true); // 18 and 1.8
    await fireEvent.press(q.getByTestId('preset-lowVision'));
    expect(onFontSize).toHaveBeenCalledWith(26);
    expect(onLineSpacing).toHaveBeenCalledWith(2);
  });

  it('chooses the text face', async () => {
    const onFont = jest.fn();
    const q = await show({ onFont });
    await fireEvent.press(q.getByTestId('font-sans'));
    expect(onFont).toHaveBeenCalledWith('sans');
  });
});
