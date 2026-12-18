import React, { useEffect, useMemo, useState } from 'react';
import { BackHandler, Pressable, StyleSheet, View } from 'react-native';
import { ScrollView as GestureScrollView } from 'react-native-gesture-handler';
import { router, useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppText } from '@/components/AppText';
import { AppHeader, EmptyState, ScreenContainer } from '@/components/Layout';
import { BookmarkButton, PageScrubber, ReadingProgress } from '@/components/Controls';
import { IconButton } from '@/components/Buttons';
import { CrossFade } from '@/components/Motion';
import { CollapsingBar } from '@/components/CollapsingBar';
import { PageLayout, ReaderSettings } from '@/components/ReaderSettings';
import { BookPage, PageTurnView, usePageScrollEvents, usePageTurn } from '@/components/BookPage';
import { PageScrollView, usePageScroll } from '@/components/PageScroll';
import { useAppTheme } from '@/theme/ThemeProvider';
import { Paper, PaperKey, ReaderFontKey, paperThemes, readerSettings } from '@/theme/tokens';
import { BOOK_TITLE, useBookmarks } from '@/state/BookmarksProvider';
import { PageBlocks } from '@/components/PageBlocks';
import { BOOK_MANIFEST } from '@/content/pageManifest';

const PAGE_COUNT = BOOK_MANIFEST.pages.length; // placeholder pages until the licensed text exists (M4)

/** Reader: the book as printed pages of Unicode Marathi text, one page at a time or scrolling. */
export default function ReaderScreen() {
  const { ready, initialPage } = useBookmarks();
  const { colors } = useAppTheme();
  const { page: wanted } = useLocalSearchParams<{ page?: string }>();
  // Wait for the saved position (a moment at most) so the reader opens on the right page, not page 1 first.
  if (!ready) return <View style={{ flex: 1, backgroundColor: colors.background }} />;
  // A bookmark opens its own page (`?page=<stable page id>`); otherwise the saved reading position. Only read when the body mounts.
  if (PAGE_COUNT === 0) return <NoPages />;
  const at = BOOK_MANIFEST.pages.findIndex((p) => p.id === wanted);
  return <ReaderBody initialPage={at >= 0 ? at : initialPage()} />;
}

/** The book has no pages in the app yet (only its printed index so far): say so instead of showing a blank reader. */
function NoPages() {
  return (
    <ScreenContainer>
      <AppHeader title="वाचन" onBack={() => router.back()} backLabel="मागे जा" />
      <EmptyState title="पुस्तकाची पाने अजून जोडलेली नाहीत" message="अनुक्रमणिका पाहण्यासाठी मागे जा." icon="book-outline" />
    </ScreenContainer>
  );
}

function ReaderBody({ initialPage }: { initialPage: number }) {
  const { space, colors, mode: themeMode } = useAppTheme();
  const { isBookmarked, toggle, savePosition, flush } = useBookmarks();
  const [layout, setLayout] = useState<PageLayout>('book');
  const turn = usePageTurn(PAGE_COUNT, { swipeEnabled: layout === 'book', initialPage });
  const scroll = usePageScroll(PAGE_COUNT);
  const [paperKey, setPaperKey] = useState<PaperKey>(themeMode === 'dark' ? 'night' : 'cream');
  const [fontSize, setFontSize] = useState<number>(readerSettings.defaultFontSize);
  const [lineSpacing, setLineSpacing] = useState<number>(readerSettings.defaultLineSpacing);
  const [fontKey, setFontKey] = useState<ReaderFontKey>('serif');
  const [showSettings, setShowSettings] = useState(false);
  // Kindle style: the book layout shows only the page and a one-line footer. A tap in the middle shows the menu.
  const [menu, setMenu] = useState(false);
  const paper = paperThemes[paperKey];
  const page = layout === 'book' ? turn.page : scroll.page;
  const isBook = layout === 'book';
  const chrome = !isBook || menu;
  const bars = chrome && !(isBook && showSettings); // the header and page controls; the sheet takes over from them so the page above is fully visible
  const closeMenu = () => {
    setMenu(false);
    setShowSettings(false);
  };
  const [footerHeight, setFooterHeight] = useState(120); // the menu's bottom panel; the page shrinks to clear it
  const [preview, setPreview] = useState<number | null>(null); // the page under the scrubber thumb while dragging
  const [headerHeight, setHeaderHeight] = useState(128); // the header sits over the pages, which keep room for it
  // The GPU curl may draw past the page to the edges of the screen, under the system bars and over the status line
  // below the page, so the frame never cuts it off: a flap lifted by a finger below the corner it holds rises well
  // above the page. The status line's text, drawn later, stays on top of the paper. The status line is measured:
  // it is at least STATUS_HEIGHT high, and grows with the system font size.
  const insets = useSafeAreaInsets();
  const [statusHeight, setStatusHeight] = useState(STATUS_HEIGHT);
  const bleed = useMemo(
    () => ({ left: space.xs + insets.left, right: space.xs + insets.right, top: space.xs + insets.top, bottom: statusHeight + insets.bottom }),
    [space.xs, insets.left, insets.right, insets.top, insets.bottom, statusHeight],
  );

  // The outer edges of the page turn it (and put the menu away); the middle shows or hides the menu.
  const onTapZone = (zone: -1 | 0 | 1) => {
    if (zone === 0) {
      if (menu) closeMenu();
      else setMenu(true);
      return;
    }
    closeMenu();
    if (zone === 1) turn.next();
    else turn.prev();
  };

  // Switching layouts keeps the reader on the same page.
  const changeLayout = (next: PageLayout) => {
    if (next === layout) return;
    if (next === 'scroll') scroll.start(turn.page);
    else {
      scroll.resetBar();
      turn.jumpTo(scroll.page);
    }
    setLayout(next);
  };

  // Android Back closes the settings sheet first, then leaves the reader.
  useEffect(() => {
    if (!showSettings) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      setShowSettings(false);
      return true;
    });
    return () => sub.remove();
  }, [showSettings]);

  // Bookmarks name the page by its stable id, never by its position.
  const bookmarkId = BOOK_MANIFEST.pages[page].id;
  // The page a turn has landed on is the reading position (a turn in progress or cancelled never changes `page`).
  useEffect(() => savePosition(bookmarkId), [bookmarkId, savePosition]);
  useEffect(() => flush, [flush]); // leaving the reader saves at once
  const toggleSettings = () => setShowSettings((s) => !s);
  const bookmark = (
    <BookmarkButton
      active={isBookmarked(bookmarkId)}
      label={`पान ${page + 1}`}
      onToggle={() => toggle({ id: bookmarkId, title: `${BOOK_TITLE} · पान ${page + 1}`, route: '/reader' })}
    />
  );

  // In the book layout a page is one screen and scrolls inside; in the scroll layout it grows with its text.
  const renderPage = (index: number, minHeight?: number) => (
    <BookPage paper={paper} runningHead={BOOK_TITLE} pageNumber={index + 1} minHeight={minHeight}>
      <TextPage index={index} paper={paper} fontSize={fontSize} lineSpacing={lineSpacing} fontKey={fontKey} contained={minHeight === undefined} />
    </BookPage>
  );

  return (
    <ScreenContainer edges={['top', 'left', 'right', 'bottom']}>
      <View style={{ flex: 1 }}>
        <View style={{ flex: 1, paddingHorizontal: isBook ? space.xs : space.md, paddingBottom: isBook ? 0 : space.xs, paddingTop: isBook ? space.xs : 0 }}>
          <CrossFade keyValue={layout}>
            {isBook ? (
              <PageTurnView turn={turn} paper={paper.page} renderKey={`${paperKey}:${fontSize}:${lineSpacing}:${fontKey}`} renderPage={renderPage} onTapZone={onTapZone} shrink={menu && !showSettings ? { top: headerHeight, bottom: Math.max(0, footerHeight - statusHeight) } : null} bleed={bleed} />
            ) : (
              <PageScrollView scroll={scroll} count={PAGE_COUNT} renderPage={renderPage} topInset={headerHeight} />
            )}
          </CrossFade>
        </View>

        {isBook ? (
          <Pressable
            onLayout={(e) => setStatusHeight(e.nativeEvent.layout.height)}
            onPress={() => (menu ? closeMenu() : setMenu(true))}
            accessibilityRole="button"
            accessibilityLabel={menu ? 'मेनू लपवा' : 'मेनू दाखवा'}
            testID="reader-menu-toggle"
            style={[styles.status, { paddingHorizontal: space.md }]}
          >
            {menu ? null : (
              <>
                <AppText variant="caption" color="textSecondary">{`पान ${page + 1} / ${PAGE_COUNT}`}</AppText>
                <AppText variant="caption" color="textSecondary">{`${Math.round(((page + 1) / PAGE_COUNT) * 100)}%`}</AppText>
              </>
            )}
          </Pressable>
        ) : null}

        {bars ? (
        <CollapsingBar
          bar={scroll.bar}
          onHeight={setHeaderHeight}
          full={
            <>
              <AppHeader
                title={BOOK_TITLE}
                subtitle={`पान ${page + 1} / ${PAGE_COUNT}`}
                onBack={() => router.back()}
                backLabel="ग्रंथ विभागात परत जा"
                right={
                  <View style={{ flexDirection: 'row' }}>
                    <IconButton icon="list-outline" label="अनुक्रमणिका" onPress={() => router.navigate('/toc')} testID="reader-index" />
                    <IconButton icon="text-outline" label="वाचन सेटिंग्ज" onPress={toggleSettings} active={showSettings} testID="reader-settings" />
                    {bookmark}
                  </View>
                }
              />
            </>
          }
          compact={
            <View style={[styles.slim, { paddingHorizontal: space.md }]}>
              <IconButton icon="chevron-back" label="ग्रंथ विभागात परत जा" onPress={() => router.back()} testID="slim-back" />
              <AppText variant="label" align="center" numberOfLines={1} style={{ flex: 1 }}>{`${BOOK_TITLE} · पान ${page + 1} / ${PAGE_COUNT}`}</AppText>
              <IconButton icon="text-outline" label="वाचन सेटिंग्ज" onPress={toggleSettings} active={showSettings} testID="slim-settings" />
              {bookmark}
            </View>
          }
        />
        ) : null}

        {chrome && showSettings ? (
          <ReaderSettings
            layout={layout}
            onLayout={changeLayout}
            paperKey={paperKey}
            onPaper={setPaperKey}
            fontSize={fontSize}
            onFontSize={setFontSize}
            lineSpacing={lineSpacing}
            onLineSpacing={setLineSpacing}
            fontKey={fontKey}
            onFont={setFontKey}
            onClose={() => setShowSettings(false)}
          />
        ) : null}
      </View>

      {bars ? (
        <View
          onLayout={(e) => isBook && setFooterHeight(e.nativeEvent.layout.height)}
          style={[isBook && styles.footerOverlay, { backgroundColor: colors.background, borderTopWidth: isBook ? StyleSheet.hairlineWidth : 0, borderTopColor: colors.border }]}
        >
          {isBook ? (
            <AppText variant="label" color="textSecondary" align="center" style={{ paddingTop: space.xs }} testID="scrubber-label">
              {`पान ${(preview ?? page) + 1} / ${PAGE_COUNT} · ${Math.round((((preview ?? page) + 1) / PAGE_COUNT) * 100)}%`}
            </AppText>
          ) : null}
          <View style={[styles.footer, { paddingHorizontal: space.md, paddingBottom: space.xs }]}>
            <IconButton icon="chevron-back" label="मागील पान" onPress={isBook ? turn.prev : scroll.prev} disabled={page === 0} testID="prev-page" />
            <View style={{ flex: 1, paddingHorizontal: space.sm }}>
              {isBook ? (
                <PageScrubber count={PAGE_COUNT} page={page} onSeek={turn.jumpTo} onPreview={setPreview} />
              ) : (
                <ReadingProgress value={(page + 1) / PAGE_COUNT} label="वाचन प्रगती" compact />
              )}
            </View>
            <IconButton icon="chevron-forward" label="पुढील पान" onPress={isBook ? turn.next : scroll.next} disabled={page === PAGE_COUNT - 1} testID="next-page" />
          </View>
        </View>
      ) : null}
    </ScreenContainer>
  );
}

/** Widest the text column gets, so a tablet or landscape page keeps a comfortable line length. */
const MEASURE = 560;
/**
 * A scrolling page clips to its own box, and Devanagari glyphs (ही, matras, conjunct ends) can reach past
 * the advance width at the end of a line, so the last letter was cut off. The scroll view is widened by
 * this much on each side and the same padding goes back inside it: the text keeps its margins, the ink gets room.
 */
const INK_OVERHANG = 8;
/** Least height of the one-line footer under the page. It grows with the system font size, so the reader measures it. */
const STATUS_HEIGHT = 32;

/** One page of the book: its blocks from the generated manifest (see PageBlocks), scrolling inside the page if they do not fit. */
function TextPage({
  index,
  paper,
  fontSize,
  lineSpacing,
  fontKey,
  contained,
}: {
  index: number;
  paper: Paper;
  fontSize: number;
  lineSpacing: number;
  fontKey: ReaderFontKey;
  contained: boolean;
}) {
  // A page held to one screen scrolls inside. Gesture handler's ScrollView lets a vertical drag
  // scroll the text while a horizontal one turns the page.
  const Body = contained ? GestureScrollView : View;
  const scrollEvents = usePageScrollEvents(); // tells the page turn when this page's scroll starts and settles
  return (
    <Body
      {...(contained
        ? {
            showsVerticalScrollIndicator: false,
            onScrollBeginDrag: () => scrollEvents.begin(index),
            onScrollEndDrag: () => scrollEvents.end(index),
            onMomentumScrollBegin: () => scrollEvents.begin(index),
            onMomentumScrollEnd: () => scrollEvents.end(index),
            style: { marginHorizontal: -INK_OVERHANG },
            contentContainerStyle: { paddingHorizontal: INK_OVERHANG },
          }
        : null)}
      accessibilityLabel={`आधुनिक मजकूर, पान ${index + 1}`}
    >
      <View style={{ width: '100%', maxWidth: MEASURE, alignSelf: 'center' }}>
        <PageBlocks manifest={BOOK_MANIFEST} index={index} paper={paper} fontSize={fontSize} lineSpacing={lineSpacing} fontKey={fontKey} />
      </View>
    </Body>
  );
}

const styles = StyleSheet.create({
  footer: { flexDirection: 'row', alignItems: 'center' },
  footerOverlay: { position: 'absolute', left: 0, right: 0, bottom: 0 },
  status: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', minHeight: STATUS_HEIGHT },
  slim: { flex: 1, flexDirection: 'row', alignItems: 'center' },
});
