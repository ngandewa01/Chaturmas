import React, { useCallback, useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import Animated, { Easing, useAnimatedScrollHandler, useSharedValue, withTiming } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { SLIM_HEIGHT, slimWanted, travelAfter, useBarState } from './CollapsingBar';
import { useAppTheme } from '@/theme/ThemeProvider';
import { useReducedMotion } from '@/hooks/useReducedMotion';

/** The page being read: the last page whose top has passed 40% of the way down the viewport. */
export function pageAt(offsets: number[], y: number, viewport: number) {
  'worklet';
  const line = y + viewport * 0.4;
  let page = 0;
  for (let i = 0; i < offsets.length; i++) {
    if (offsets[i] <= line) page = i;
  }
  return page;
}

const SLIM_MS = 200;
const slimEasing = Easing.bezier(0.2, 0, 0, 1);

/**
 * Scroll layout state: pages stacked top to bottom, read by scrolling. Arrows jump a page.
 * `bar` drives the header that scrolls away while reading (see CollapsingBar).
 */
export function usePageScroll(count: number) {
  const reduced = useReducedMotion();
  const ref = useRef<React.ElementRef<typeof Animated.ScrollView>>(null);
  const offsets = useRef<number[]>([]);
  const pending = useRef<number | null>(null); // page to open at once its position is known
  const current = useRef(0);
  const [page, setPage] = useState(0);
  const [viewport, setViewport] = useState(0);

  const bar = useBarState();
  const { y: barY, slim, height: barHeight } = bar;
  const pageOffsets = useSharedValue<number[]>([]); // page tops, for the UI-thread scroll handler
  const shownPage = useSharedValue(0);
  const slimShowing = useSharedValue(true);
  const lastY = useSharedValue(0);
  const travel = useSharedValue(0);
  const noMotion = useSharedValue(false);

  useEffect(() => {
    noMotion.set(reduced);
  }, [reduced, noMotion]);

  const show = useCallback(
    (to: number) => {
      current.current = to;
      shownPage.set(to);
      setPage(to);
    },
    [shownPage],
  );

  /** Header back at the top in full (the book layout has no scrolling, so it is always full). */
  const resetBar = useCallback(() => {
    barY.set(0);
    slim.set(1);
    slimShowing.set(true);
    lastY.set(0);
    travel.set(0);
  }, [barY, slim, slimShowing, lastY, travel]);

  /** Open the layout at a page (used when switching from the book layout). */
  const start = useCallback(
    (to: number) => {
      pending.current = to > 0 ? to : null;
      offsets.current = [];
      pageOffsets.set([]);
      resetBar();
      show(to);
    },
    [show, pageOffsets, resetBar],
  );

  // A page's top lands just under the slim bar, which may be showing; the first page lands under the full header.
  const scrollTarget = useCallback((index: number) => (index === 0 ? 0 : Math.max(0, (offsets.current[index] ?? 0) - SLIM_HEIGHT)), []);

  const goTo = useCallback(
    (to: number) => {
      const target = Math.max(0, Math.min(count - 1, to));
      ref.current?.scrollTo({ y: scrollTarget(target), animated: !reduced });
      show(target);
    },
    [count, reduced, show, scrollTarget],
  );

  const next = useCallback(() => goTo(current.current + 1), [goTo]);
  const prev = useCallback(() => goTo(current.current - 1), [goTo]);

  const attach = useCallback((node: React.ElementRef<typeof Animated.ScrollView> | null) => {
    ref.current = node;
  }, []);

  const onPageLayout = useCallback(
    (index: number, y: number) => {
      offsets.current[index] = y;
      pageOffsets.set([...offsets.current]);
      if (pending.current === index) {
        pending.current = null;
        ref.current?.scrollTo({ y: scrollTarget(index), animated: false });
      }
    },
    [pageOffsets, scrollTarget],
  );

  // Runs on the UI thread: moves the header with the finger and tracks the page, and only
  // touches the JS thread when the page being read changes.
  const onScroll = useAnimatedScrollHandler({
    onScroll: (e) => {
      const y = Math.max(0, e.contentOffset.y);
      const t = travelAfter(travel.get(), y - lastY.get());
      lastY.set(y);
      travel.set(t);
      barY.set(y);
      const want = slimWanted(y, t, slimShowing.get(), barHeight.get());
      if (want !== slimShowing.get()) {
        slimShowing.set(want);
        slim.set(noMotion.get() ? (want ? 1 : 0) : withTiming(want ? 1 : 0, { duration: SLIM_MS, easing: slimEasing }));
      }

      const tops = pageOffsets.get();
      const atEnd = e.contentOffset.y + e.layoutMeasurement.height >= e.contentSize.height - 2;
      const p = atEnd ? Math.max(0, tops.length - 1) : pageAt(tops, y, e.layoutMeasurement.height);
      if (p !== shownPage.get()) {
        shownPage.set(p);
        scheduleOnRN(show, p);
      }
    },
  });

  return { page, viewport, setViewport, attach, start, next, prev, onPageLayout, onScroll, bar, resetBar };
}

/**
 * Pages one below another, each at least a screen tall and growing with its text,
 * so long pages read straight through without a nested scroll.
 */
export function PageScrollView({
  scroll,
  count,
  renderPage,
  topInset = 0,
}: {
  scroll: ReturnType<typeof usePageScroll>;
  count: number;
  renderPage: (index: number, minHeight: number) => React.ReactNode;
  /** Room kept above the first page for the header that sits over the scroll area. */
  topInset?: number;
}) {
  const { space } = useAppTheme();
  const { viewport, attach, setViewport, onScroll, onPageLayout } = scroll;
  return (
    <Animated.ScrollView
      ref={attach}
      onLayout={(e) => setViewport(e.nativeEvent.layout.height)}
      onScroll={onScroll}
      scrollEventThrottle={16}
      showsVerticalScrollIndicator={false}
      contentContainerStyle={{ gap: space.md, paddingTop: topInset, paddingBottom: space.md }}
      testID="page-scroll"
    >
      {viewport > 0
        ? Array.from({ length: count }, (_, i) => (
            <View key={i} onLayout={(e) => onPageLayout(i, e.nativeEvent.layout.y)}>
              {renderPage(i, viewport)}
            </View>
          ))
        : null}
    </Animated.ScrollView>
  );
}
