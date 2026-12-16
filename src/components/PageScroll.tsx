import React, { useCallback, useRef, useState } from 'react';
import { NativeScrollEvent, NativeSyntheticEvent, ScrollView, View } from 'react-native';
import { useAppTheme } from '@/theme/ThemeProvider';
import { useReducedMotion } from '@/hooks/useReducedMotion';

/** The page being read: the last page whose top has passed 40% of the way down the viewport. */
export function pageAt(offsets: number[], y: number, viewport: number) {
  const line = y + viewport * 0.4;
  let page = 0;
  offsets.forEach((top, i) => {
    if (top <= line) page = i;
  });
  return page;
}

/** Scroll layout state: pages stacked top to bottom, read by scrolling. Arrows jump a page. */
export function usePageScroll(count: number) {
  const reduced = useReducedMotion();
  const ref = useRef<React.ElementRef<typeof ScrollView>>(null);
  const offsets = useRef<number[]>([]);
  const pending = useRef<number | null>(null); // page to open at once its position is known
  const current = useRef(0);
  const [page, setPage] = useState(0);
  const [viewport, setViewport] = useState(0);

  const show = useCallback((to: number) => {
    current.current = to;
    setPage(to);
  }, []);

  /** Open the layout at a page (used when switching from the book layout). */
  const start = useCallback(
    (to: number) => {
      pending.current = to > 0 ? to : null;
      offsets.current = [];
      show(to);
    },
    [show],
  );

  const goTo = useCallback(
    (to: number) => {
      const target = Math.max(0, Math.min(count - 1, to));
      ref.current?.scrollTo({ y: offsets.current[target] ?? 0, animated: !reduced });
      show(target);
    },
    [count, reduced, show],
  );

  const next = useCallback(() => goTo(current.current + 1), [goTo]);
  const prev = useCallback(() => goTo(current.current - 1), [goTo]);

  const attach = useCallback((node: React.ElementRef<typeof ScrollView> | null) => {
    ref.current = node;
  }, []);

  const onPageLayout = useCallback((index: number, y: number) => {
    offsets.current[index] = y;
    if (pending.current === index) {
      pending.current = null;
      ref.current?.scrollTo({ y, animated: false });
    }
  }, []);

  const onScroll = useCallback(
    (e: NativeSyntheticEvent<NativeScrollEvent>) => {
      const { contentOffset, layoutMeasurement, contentSize } = e.nativeEvent;
      const atEnd = contentOffset.y + layoutMeasurement.height >= contentSize.height - 2;
      const p = atEnd ? count - 1 : pageAt(offsets.current, contentOffset.y, layoutMeasurement.height);
      if (p !== current.current) show(p);
    },
    [count, show],
  );

  return { page, viewport, setViewport, attach, start, next, prev, onPageLayout, onScroll };
}

/**
 * Pages one below another, each at least a screen tall and growing with its text,
 * so long pages read straight through without a nested scroll.
 */
export function PageScrollView({
  scroll,
  count,
  renderPage,
}: {
  scroll: ReturnType<typeof usePageScroll>;
  count: number;
  renderPage: (index: number, minHeight: number) => React.ReactNode;
}) {
  const { space } = useAppTheme();
  const { viewport, attach, setViewport, onScroll, onPageLayout } = scroll;
  return (
    <ScrollView
      ref={attach}
      onLayout={(e) => setViewport(e.nativeEvent.layout.height)}
      onScroll={onScroll}
      scrollEventThrottle={32}
      showsVerticalScrollIndicator={false}
      contentContainerStyle={{ gap: space.md, paddingBottom: space.md }}
      testID="page-scroll"
    >
      {viewport > 0
        ? Array.from({ length: count }, (_, i) => (
            <View key={i} onLayout={(e) => onPageLayout(i, e.nativeEvent.layout.y)}>
              {renderPage(i, viewport)}
            </View>
          ))
        : null}
    </ScrollView>
  );
}
