import React, { useEffect, useMemo, useState } from 'react';
import { BackHandler, StyleSheet, View, useWindowDimensions } from 'react-native';
import { ScrollView as GestureScrollView } from 'react-native-gesture-handler';
import { router, useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { AppText } from '@/components/AppText';
import { AppHeader, ScreenContainer } from '@/components/Layout';
import { BookmarkButton, ReadingProgress } from '@/components/Controls';
import { IconButton } from '@/components/Buttons';
import { CrossFade } from '@/components/Motion';
import { SegmentedControl } from '@/components/Segmented';
import { CollapsingBar } from '@/components/CollapsingBar';
import { PageLayout, ReaderMode, ReaderSettings } from '@/components/ReaderSettings';
import { BookPage, PageTurnView, usePageTurn } from '@/components/BookPage';
import { PageScrollView, usePageScroll } from '@/components/PageScroll';
import { useAppTheme } from '@/theme/ThemeProvider';
import { Paper, PaperKey, paperThemes, readerSettings } from '@/theme/tokens';
import { useBookmarks } from '@/state/BookmarksProvider';
import { PLACEHOLDER_NOTE } from '@/content/placeholders';
import { PLACEHOLDER_MANIFEST } from '@/content/pageManifest';

const BOOK_TITLE = 'संपूर्ण चातुर्मास';
const PAGE_COUNT = PLACEHOLDER_MANIFEST.pages.length; // placeholder pages until the licensed text exists (M4)
const ZOOM_STEPS = [1, 1.5, 2, 3] as const;

/** Reader: the book as printed pages, in original (scanned) or modern (Unicode text) mode. */
export default function ReaderScreen() {
  const params = useLocalSearchParams<{ mode?: string }>();
  const mode: ReaderMode = params.mode === 'original' ? 'original' : 'modern';
  const { space, mode: themeMode } = useAppTheme();
  const { isBookmarked, toggle } = useBookmarks();
  const [zoomIndex, setZoomIndex] = useState(0);
  const zoom = ZOOM_STEPS[zoomIndex];
  const [layout, setLayout] = useState<PageLayout>('book');
  // When a scan is zoomed in, horizontal drags pan the scan instead of turning the page.
  const turn = usePageTurn(PAGE_COUNT, { swipeEnabled: layout === 'book' && (mode === 'modern' || zoom === 1) });
  const scroll = usePageScroll(PAGE_COUNT);
  const [paperKey, setPaperKey] = useState<PaperKey>(themeMode === 'dark' ? 'night' : 'cream');
  const [fontSize, setFontSize] = useState<number>(readerSettings.defaultFontSize);
  const [lineSpacing, setLineSpacing] = useState<number>(readerSettings.defaultLineSpacing);
  const [showSettings, setShowSettings] = useState(false);
  const paper = paperThemes[paperKey];
  const page = layout === 'book' ? turn.page : scroll.page;
  const isBook = layout === 'book';
  const [headerHeight, setHeaderHeight] = useState(128); // the header sits over the pages, which keep room for it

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
  const bookmarkId = `${mode}:${PLACEHOLDER_MANIFEST.pages[page].id}`;
  const title = mode === 'original' ? 'मूळ पाने' : 'आधुनिक मजकूर';
  const toggleSettings = () => setShowSettings((s) => !s);
  const bookmark = (
    <BookmarkButton
      active={isBookmarked(bookmarkId)}
      label={`पान ${page + 1}`}
      onToggle={() => toggle({ id: bookmarkId, title: `${title} · पान ${page + 1}`, route: `/reader/${mode}` })}
    />
  );

  // In the book layout a page is one screen and scrolls inside; in the scroll layout it grows with its text.
  const renderPage = (index: number, minHeight?: number) => (
    <BookPage paper={paper} runningHead={BOOK_TITLE} pageNumber={index + 1} minHeight={minHeight}>
      {mode === 'original' ? (
        <ScanPage index={index} paper={paper} zoom={zoom} contained={minHeight === undefined} />
      ) : (
        <TextPage index={index} paper={paper} fontSize={fontSize} lineSpacing={lineSpacing} contained={minHeight === undefined} />
      )}
    </BookPage>
  );

  return (
    <ScreenContainer edges={['top', 'left', 'right', 'bottom']}>
      <View style={{ flex: 1 }}>
        <View style={{ flex: 1, paddingHorizontal: space.md, paddingBottom: space.xs, paddingTop: isBook ? headerHeight : 0 }}>
          <CrossFade keyValue={`${mode}-${layout}`}>
            {isBook ? (
              <PageTurnView turn={turn} paper={paper.page} edgeColor={paper.edge} renderKey={`${paperKey}:${fontSize}:${lineSpacing}:${mode}:${zoom}`} renderPage={renderPage} />
            ) : (
              <PageScrollView scroll={scroll} count={PAGE_COUNT} renderPage={renderPage} topInset={headerHeight} />
            )}
          </CrossFade>
        </View>

        <CollapsingBar
          bar={scroll.bar}
          onHeight={setHeaderHeight}
          full={
            <>
              <AppHeader
                title={title}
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
              <View style={{ marginHorizontal: space.md, marginBottom: space.sm }}>
                <SegmentedControl<ReaderMode>
                  role="tab"
                  label="वाचन पद्धत"
                  value={mode}
                  onChange={(next) => router.setParams({ mode: next })}
                  options={[
                    { value: 'original', label: 'मूळ पाने', testID: 'mode-original' },
                    { value: 'modern', label: 'आधुनिक मजकूर', testID: 'mode-modern' },
                  ]}
                />
              </View>
              {mode === 'original' ? (
                <View style={{ flexDirection: 'row', justifyContent: 'flex-end', alignItems: 'center', paddingHorizontal: space.md }}>
                  <AppText variant="caption" color="textSecondary">{`झूम ${zoom}x`}</AppText>
                  <IconButton icon="remove-circle-outline" label="छोटे करा" onPress={() => setZoomIndex((z) => Math.max(0, z - 1))} testID="zoom-out" />
                  <IconButton icon="add-circle-outline" label="मोठे करा" onPress={() => setZoomIndex((z) => Math.min(ZOOM_STEPS.length - 1, z + 1))} testID="zoom-in" />
                </View>
              ) : null}
            </>
          }
          compact={
            <View style={[styles.slim, { paddingHorizontal: space.md }]}>
              <IconButton icon="chevron-back" label="ग्रंथ विभागात परत जा" onPress={() => router.back()} testID="slim-back" />
              <AppText variant="label" align="center" numberOfLines={1} style={{ flex: 1 }}>{`${title} · पान ${page + 1} / ${PAGE_COUNT}`}</AppText>
              <IconButton icon="text-outline" label="वाचन सेटिंग्ज" onPress={toggleSettings} active={showSettings} testID="slim-settings" />
              {bookmark}
            </View>
          }
        />

        {showSettings ? (
          <ReaderSettings
            mode={mode}
            layout={layout}
            onLayout={changeLayout}
            paperKey={paperKey}
            onPaper={setPaperKey}
            fontSize={fontSize}
            onFontSize={setFontSize}
            lineSpacing={lineSpacing}
            onLineSpacing={setLineSpacing}
            onClose={() => setShowSettings(false)}
          />
        ) : null}
      </View>

      <View style={[styles.footer, { paddingHorizontal: space.md, paddingBottom: space.xs }]}>
        <IconButton icon="chevron-back" label="मागील पान" onPress={isBook ? turn.prev : scroll.prev} disabled={page === 0} testID="prev-page" />
        <View style={{ flex: 1, paddingHorizontal: space.sm }}>
          <ReadingProgress value={(page + 1) / PAGE_COUNT} label="वाचन प्रगती" compact />
        </View>
        <IconButton icon="chevron-forward" label="पुढील पान" onPress={isBook ? turn.next : scroll.next} disabled={page === PAGE_COUNT - 1} testID="next-page" />
      </View>
    </ScreenContainer>
  );
}

/** Modern mode page: a small ornament, then justified serif Marathi text. No book text yet. */
function TextPage({
  index,
  paper,
  fontSize,
  lineSpacing,
  contained,
}: {
  index: number;
  paper: Paper;
  fontSize: number;
  lineSpacing: number;
  contained: boolean;
}) {
  const { space, colors } = useAppTheme();
  const lineHeight = useMemo(() => Math.round(fontSize * lineSpacing), [fontSize, lineSpacing]);
  // A page held to one screen scrolls inside. Gesture handler's ScrollView lets a vertical drag
  // scroll the text while a horizontal one turns the page.
  const Body = contained ? GestureScrollView : View;
  return (
    <Body {...(contained ? { showsVerticalScrollIndicator: false } : null)} accessibilityLabel={`आधुनिक मजकूर, पान ${index + 1}`}>
      {index === 0 ? (
        <View style={[styles.ornament, { marginBottom: space.md }]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          <View style={[styles.ornamentLine, { backgroundColor: colors.accent }]} />
          <View style={[styles.ornamentDiamond, { borderColor: colors.accent, marginHorizontal: space.xs }]} />
          <View style={[styles.ornamentLine, { backgroundColor: colors.accent }]} />
        </View>
      ) : null}
      <AppText variant="readerBody" style={{ fontSize, lineHeight, color: paper.text, textAlign: 'justify' }}>
        {'येथे परवानगी मिळालेला मूळ मजकूर दाखवला जाईल. सध्या हा केवळ नमुना आहे; कोणताही धार्मिक मजकूर अद्याप जोडलेला नाही.'}
      </AppText>
      <AppText variant="caption" style={{ color: paper.muted, marginTop: space.md }}>{PLACEHOLDER_NOTE}</AppText>
    </Body>
  );
}

/** Original mode page: where the scanned page will sit. Zoom enlarges it and lets it pan. No scans yet. */
function ScanPage({ index, paper, zoom, contained }: { index: number; paper: Paper; zoom: number; contained: boolean }) {
  const { space, iconSize } = useAppTheme();
  const { width } = useWindowDimensions();
  const innerWidth = width - space.md * 2 - space.xl - space.lg - 8;
  const scan = { flexGrow: 1, minHeight: 320 * zoom, alignItems: 'center', justifyContent: 'center' } as const;
  // Zoomed in, the scan pans sideways; on a one-screen page it also pans down. In the scroll
  // layout the page itself grows, so the outer scroll handles up and down.
  const Down = contained ? GestureScrollView : View;
  return (
    <GestureScrollView
      horizontal
      scrollEnabled={zoom > 1}
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={{ width: zoom > 1 ? innerWidth * zoom : innerWidth, flexGrow: 1 }}
    >
      <Down {...(contained ? { scrollEnabled: zoom > 1, contentContainerStyle: scan } : { style: scan })}>
        <View accessible accessibilityLabel={`पान ${index + 1}. स्कॅन उपलब्ध नाही, परवानगीनंतर जोडले जाईल`} style={{ alignItems: 'center' }}>
          <Ionicons name="image-outline" size={iconSize.xl * zoom} color={paper.muted} accessibilityElementsHidden />
          <AppText variant="caption" align="center" style={{ color: paper.muted, marginTop: space.sm }}>{PLACEHOLDER_NOTE}</AppText>
        </View>
      </Down>
    </GestureScrollView>
  );
}

const styles = StyleSheet.create({
  footer: { flexDirection: 'row', alignItems: 'center' },
  slim: { flex: 1, flexDirection: 'row', alignItems: 'center' },
  ornament: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center' },
  ornamentLine: { width: 40, height: 1 },
  ornamentDiamond: { width: 8, height: 8, borderWidth: 1, transform: [{ rotate: '45deg' }] },
});
