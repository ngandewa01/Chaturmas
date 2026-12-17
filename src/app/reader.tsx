import React, { useEffect, useMemo, useState } from 'react';
import { BackHandler, Pressable, StyleSheet, View } from 'react-native';
import { ScrollView as GestureScrollView } from 'react-native-gesture-handler';
import { router } from 'expo-router';
import { AppText } from '@/components/AppText';
import { AppHeader, ScreenContainer } from '@/components/Layout';
import { BookmarkButton, PageScrubber, ReadingProgress } from '@/components/Controls';
import { IconButton } from '@/components/Buttons';
import { CrossFade } from '@/components/Motion';
import { CollapsingBar } from '@/components/CollapsingBar';
import { PageLayout, ReaderSettings } from '@/components/ReaderSettings';
import { BookPage, PageTurnView, toDevanagari, usePageTurn } from '@/components/BookPage';
import { PageScrollView, usePageScroll } from '@/components/PageScroll';
import { useAppTheme } from '@/theme/ThemeProvider';
import { Paper, PaperKey, ReaderFontKey, paperThemes, readerFonts, readerSettings } from '@/theme/tokens';
import { useBookmarks } from '@/state/BookmarksProvider';
import { PLACEHOLDER_NOTE } from '@/content/placeholders';
import { PLACEHOLDER_MANIFEST } from '@/content/pageManifest';

const BOOK_TITLE = 'संपूर्ण चातुर्मास';
const PAGE_COUNT = PLACEHOLDER_MANIFEST.pages.length; // placeholder pages until the licensed text exists (M4)

/** Reader: the book as printed pages of Unicode Marathi text, one page at a time or scrolling. */
export default function ReaderScreen() {
  const { space, colors, mode: themeMode } = useAppTheme();
  const { isBookmarked, toggle } = useBookmarks();
  const [layout, setLayout] = useState<PageLayout>('book');
  const turn = usePageTurn(PAGE_COUNT, { swipeEnabled: layout === 'book' });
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
  const bookmarkId = PLACEHOLDER_MANIFEST.pages[page].id;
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
              <PageTurnView turn={turn} paper={paper.page} renderKey={`${paperKey}:${fontSize}:${lineSpacing}:${fontKey}`} renderPage={renderPage} onTapZone={onTapZone} shrink={menu && !showSettings ? { top: headerHeight, bottom: Math.max(0, footerHeight - STATUS_HEIGHT) } : null} />
            ) : (
              <PageScrollView scroll={scroll} count={PAGE_COUNT} renderPage={renderPage} topInset={headerHeight} />
            )}
          </CrossFade>
        </View>

        {isBook ? (
          <Pressable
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
/** The chapter heading is a little larger than the text and follows the reader's text size. */
const HEADING_SCALE = 1.25;
/**
 * A scrolling page clips to its own box, and Devanagari glyphs (ही, matras, conjunct ends) can reach past
 * the advance width at the end of a line, so the last letter was cut off. The scroll view is widened by
 * this much on each side and the same padding goes back inside it: the text keeps its margins, the ink gets room.
 */
const INK_OVERHANG = 8;
/** Height of the one-line footer under the page. */
const STATUS_HEIGHT = 32;

/**
 * One page, built from its manifest blocks: a small ornament and the chapter heading on the first page of
 * a chapter, then left-aligned serif Marathi text. The blocks are placeholders, so each page says so and names
 * itself; no book text exists yet.
 */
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
  const { space, colors } = useAppTheme();
  const lineHeight = useMemo(() => Math.round(fontSize * lineSpacing), [fontSize, lineSpacing]);
  const pages = PLACEHOLDER_MANIFEST.pages;
  const chapter = PLACEHOLDER_MANIFEST.chapters.find((c) => c.id === pages[index].chapterId);
  const startsChapter = index === 0 || pages[index - 1].chapterId !== pages[index].chapterId;
  // A page held to one screen scrolls inside. Gesture handler's ScrollView lets a vertical drag
  // scroll the text while a horizontal one turns the page.
  const Body = contained ? GestureScrollView : View;
  return (
    <Body
      {...(contained
        ? {
            showsVerticalScrollIndicator: false,
            style: { marginHorizontal: -INK_OVERHANG },
            contentContainerStyle: { paddingHorizontal: INK_OVERHANG },
          }
        : null)}
      accessibilityLabel={`आधुनिक मजकूर, पान ${index + 1}`}
    >
      <View style={{ width: '100%', maxWidth: MEASURE, alignSelf: 'center' }}>
        {startsChapter ? (
          <>
            <View style={[styles.ornament, { marginBottom: space.sm }]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
              <View style={[styles.ornamentLine, { backgroundColor: colors.accent }]} />
              <View style={[styles.ornamentDiamond, { borderColor: colors.accent, marginHorizontal: space.xs }]} />
              <View style={[styles.ornamentLine, { backgroundColor: colors.accent }]} />
            </View>
            <AppText
              variant="title"
              accessibilityRole="header"
              style={{ color: paper.text, textAlign: 'center', fontSize: Math.round(fontSize * HEADING_SCALE), lineHeight: Math.round(fontSize * HEADING_SCALE * 1.5), marginBottom: Math.round(lineHeight * 0.6) }}
            >
              {chapter?.title}
            </AppText>
          </>
        ) : null}
        {/* Devanagari: highQuality balances the lines and there is no hyphenation in Marathi. Left aligned, not justified: on a phone, Android's justification clipped the last letter of full lines (seen at size 18). */}
        <AppText
          variant="readerBody"
          testID="page-text"
          textBreakStrategy="highQuality"
          android_hyphenationFrequency="none"
          style={{ fontFamily: readerFonts[fontKey].family, fontSize, lineHeight, color: paper.text, textAlign: 'left' }}
        >
          {'येथे परवानगी मिळालेला मूळ मजकूर दाखवला जाईल. सध्या हा केवळ नमुना आहे; कोणताही धार्मिक मजकूर अद्याप जोडलेला नाही.'}
        </AppText>
        <AppText variant="caption" style={{ color: paper.muted, marginTop: Math.round(lineHeight * 0.6) }}>
          {`${PLACEHOLDER_NOTE} · नमुना पान ${toDevanagari(index + 1)}`}
        </AppText>
      </View>
    </Body>
  );
}

const styles = StyleSheet.create({
  footer: { flexDirection: 'row', alignItems: 'center' },
  footerOverlay: { position: 'absolute', left: 0, right: 0, bottom: 0 },
  status: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', minHeight: STATUS_HEIGHT },
  slim: { flex: 1, flexDirection: 'row', alignItems: 'center' },
  ornament: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center' },
  ornamentLine: { width: 40, height: 1 },
  ornamentDiamond: { width: 8, height: 8, borderWidth: 1, transform: [{ rotate: '45deg' }] },
});
