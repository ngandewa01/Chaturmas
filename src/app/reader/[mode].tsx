import React, { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { AppText } from '@/components/AppText';
import { AppHeader, ScreenContainer } from '@/components/Layout';
import { BookmarkButton, ReadingProgress } from '@/components/Controls';
import { IconButton } from '@/components/Buttons';
import { PressableScale } from '@/components/PressableScale';
import { CrossFade } from '@/components/Motion';
import { SegmentedControl } from '@/components/Segmented';
import { BookPage, PageTurnView, usePageTurn } from '@/components/BookPage';
import { useAppTheme } from '@/theme/ThemeProvider';
import { Paper, PaperKey, paperThemes, readerSettings } from '@/theme/tokens';
import { useBookmarks } from '@/state/BookmarksProvider';
import { PLACEHOLDER_NOTE } from '@/content/placeholders';

export type ReaderMode = 'original' | 'modern';

const BOOK_TITLE = 'संपूर्ण चातुर्मास';
const PAGE_COUNT = 3; // placeholder pages until licensed scans and text exist (M4)
const ZOOM_STEPS = [1, 1.5, 2, 3] as const;

/** Reader: the book as printed pages, in original (scanned) or modern (Unicode text) mode. */
export default function ReaderScreen() {
  const params = useLocalSearchParams<{ mode?: string }>();
  const mode: ReaderMode = params.mode === 'original' ? 'original' : 'modern';
  const { space, mode: themeMode } = useAppTheme();
  const { isBookmarked, toggle } = useBookmarks();
  const turn = usePageTurn(PAGE_COUNT);
  const [paperKey, setPaperKey] = useState<PaperKey>(themeMode === 'dark' ? 'night' : 'cream');
  const [fontSize, setFontSize] = useState<number>(readerSettings.defaultFontSize);
  const [lineSpacing, setLineSpacing] = useState<number>(readerSettings.defaultLineSpacing);
  const [zoomIndex, setZoomIndex] = useState(0);
  const [showSettings, setShowSettings] = useState(false);
  const paper = paperThemes[paperKey];
  const zoom = ZOOM_STEPS[zoomIndex];
  const page = turn.page;
  const bookmarkId = `${mode}:page-${page + 1}`;
  const title = mode === 'original' ? 'मूळ पाने' : 'आधुनिक मजकूर';

  const renderPage = (index: number) => (
    <BookPage paper={paper} runningHead={BOOK_TITLE} pageNumber={index + 1}>
      {mode === 'original' ? <ScanPage index={index} paper={paper} zoom={zoom} /> : <TextPage index={index} paper={paper} fontSize={fontSize} lineSpacing={lineSpacing} />}
    </BookPage>
  );

  return (
    <ScreenContainer edges={['top', 'left', 'right', 'bottom']}>
      <AppHeader
        title={title}
        subtitle={`पान ${page + 1} / ${PAGE_COUNT}`}
        onBack={() => router.back()}
        backLabel="ग्रंथ विभागात परत जा"
        right={
          <View style={{ flexDirection: 'row' }}>
            <IconButton icon="text-outline" label="वाचन सेटिंग्ज" onPress={() => setShowSettings((s) => !s)} active={showSettings} testID="reader-settings" />
            <BookmarkButton
              active={isBookmarked(bookmarkId)}
              label={`पान ${page + 1}`}
              onToggle={() => toggle({ id: bookmarkId, title: `${title} · पान ${page + 1}`, route: `/reader/${mode}` })}
            />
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

      {showSettings ? (
        <SettingsPanel
          mode={mode}
          paperKey={paperKey}
          onPaper={setPaperKey}
          fontSize={fontSize}
          onFontSize={setFontSize}
          lineSpacing={lineSpacing}
          onLineSpacing={setLineSpacing}
        />
      ) : null}

      {mode === 'original' ? (
        <View style={{ flexDirection: 'row', justifyContent: 'flex-end', alignItems: 'center', paddingHorizontal: space.md }}>
          <AppText variant="caption" color="textSecondary">{`झूम ${zoom}x`}</AppText>
          <IconButton icon="remove-circle-outline" label="छोटे करा" onPress={() => setZoomIndex((z) => Math.max(0, z - 1))} testID="zoom-out" />
          <IconButton icon="add-circle-outline" label="मोठे करा" onPress={() => setZoomIndex((z) => Math.min(ZOOM_STEPS.length - 1, z + 1))} testID="zoom-in" />
        </View>
      ) : null}

      <View style={{ flex: 1, paddingHorizontal: space.md, paddingBottom: space.xs }}>
        <CrossFade keyValue={mode}>
          {/* When a scan is zoomed in, horizontal drags pan the scan instead of turning the page. */}
          <PageTurnView turn={turn} renderPage={renderPage} swipeEnabled={mode === 'modern' || zoom === 1} />
        </CrossFade>
      </View>

      <View style={[styles.footer, { paddingHorizontal: space.md, paddingBottom: space.xs }]}>
        <IconButton icon="chevron-back" label="मागील पान" onPress={turn.prev} testID="prev-page" />
        <View style={{ flex: 1, paddingHorizontal: space.sm }}>
          <ReadingProgress value={(page + 1) / PAGE_COUNT} label="वाचन प्रगती" compact />
        </View>
        <IconButton icon="chevron-forward" label="पुढील पान" onPress={turn.next} testID="next-page" />
      </View>
    </ScreenContainer>
  );
}

/** Modern mode page: a small ornament, then justified serif Marathi text. No book text yet. */
function TextPage({ index, paper, fontSize, lineSpacing }: { index: number; paper: Paper; fontSize: number; lineSpacing: number }) {
  const { space, colors } = useAppTheme();
  const lineHeight = useMemo(() => Math.round(fontSize * lineSpacing), [fontSize, lineSpacing]);
  return (
    <ScrollView showsVerticalScrollIndicator={false} accessibilityLabel={`आधुनिक मजकूर, पान ${index + 1}`}>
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
    </ScrollView>
  );
}

/** Original mode page: where the scanned page will sit. Zoom enlarges it and lets it pan. No scans yet. */
function ScanPage({ index, paper, zoom }: { index: number; paper: Paper; zoom: number }) {
  const { space, iconSize } = useAppTheme();
  const { width } = useWindowDimensions();
  const innerWidth = width - space.md * 2 - space.xl - space.lg - 8;
  return (
    <ScrollView
      horizontal
      scrollEnabled={zoom > 1}
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={{ width: zoom > 1 ? innerWidth * zoom : innerWidth, flexGrow: 1 }}
    >
      <ScrollView scrollEnabled={zoom > 1} contentContainerStyle={{ flexGrow: 1, minHeight: 320 * zoom, alignItems: 'center', justifyContent: 'center' }}>
        <View accessible accessibilityLabel={`पान ${index + 1}. स्कॅन उपलब्ध नाही, परवानगीनंतर जोडले जाईल`} style={{ alignItems: 'center' }}>
          <Ionicons name="image-outline" size={iconSize.xl * zoom} color={paper.muted} accessibilityElementsHidden />
          <AppText variant="caption" align="center" style={{ color: paper.muted, marginTop: space.sm }}>{PLACEHOLDER_NOTE}</AppText>
        </View>
      </ScrollView>
    </ScrollView>
  );
}

function SettingsPanel({
  mode,
  paperKey,
  onPaper,
  fontSize,
  onFontSize,
  lineSpacing,
  onLineSpacing,
}: {
  mode: ReaderMode;
  paperKey: PaperKey;
  onPaper: (k: PaperKey) => void;
  fontSize: number;
  onFontSize: (n: number) => void;
  lineSpacing: number;
  onLineSpacing: (n: number) => void;
}) {
  const { space, radius, colors, touchTarget, elevation } = useAppTheme();
  const sizeIndex = readerSettings.fontSizes.indexOf(fontSize as (typeof readerSettings.fontSizes)[number]);
  const spacingIndex = readerSettings.lineSpacing.indexOf(lineSpacing as (typeof readerSettings.lineSpacing)[number]);
  return (
    <View
      accessibilityLabel="वाचन सेटिंग्ज"
      style={{ marginHorizontal: space.md, marginBottom: space.sm, padding: space.md, backgroundColor: colors.surface, borderRadius: radius.lg, gap: space.sm, ...elevation[1] }}
    >
      {mode === 'modern' ? (
        <>
          <Row label={`अक्षराचा आकार ${fontSize}`}>
            <IconButton icon="remove" label="अक्षर लहान करा" onPress={() => sizeIndex > 0 && onFontSize(readerSettings.fontSizes[sizeIndex - 1])} testID="font-smaller" />
            <IconButton icon="add" label="अक्षर मोठे करा" onPress={() => sizeIndex < readerSettings.fontSizes.length - 1 && onFontSize(readerSettings.fontSizes[sizeIndex + 1])} testID="font-larger" />
          </Row>
          <Row label={`ओळींमधील अंतर ${lineSpacing}`}>
            <IconButton icon="remove" label="अंतर कमी करा" onPress={() => spacingIndex > 0 && onLineSpacing(readerSettings.lineSpacing[spacingIndex - 1])} testID="spacing-less" />
            <IconButton icon="add" label="अंतर वाढवा" onPress={() => spacingIndex < readerSettings.lineSpacing.length - 1 && onLineSpacing(readerSettings.lineSpacing[spacingIndex + 1])} testID="spacing-more" />
          </Row>
        </>
      ) : null}
      <View accessibilityRole="radiogroup" accessibilityLabel="पानाचा रंग" style={{ flexDirection: 'row', gap: space.xs }}>
        {(Object.keys(paperThemes) as PaperKey[]).map((key) => {
          const selected = key === paperKey;
          const p = paperThemes[key];
          return (
            <PressableScale
              key={key}
              onPress={() => onPaper(key)}
              accessibilityRole="radio"
              accessibilityLabel={`${p.label} पान`}
              accessibilityState={{ selected }}
              style={{ flex: 1, minHeight: touchTarget, borderRadius: radius.md, backgroundColor: p.page, borderWidth: selected ? 2 : 1, borderColor: selected ? colors.accentDark : p.edge, alignItems: 'center', justifyContent: 'center' }}
            >
              <AppText variant="label" style={{ color: p.text }}>{p.label}</AppText>
            </PressableScale>
          );
        })}
      </View>
    </View>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  const { space } = useAppTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
      <AppText variant="label">{label}</AppText>
      <View style={{ flexDirection: 'row', gap: space.xs }}>{children}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  footer: { flexDirection: 'row', alignItems: 'center' },
  ornament: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center' },
  ornamentLine: { width: 40, height: 1 },
  ornamentDiamond: { width: 8, height: 8, borderWidth: 1, transform: [{ rotate: '45deg' }] },
});
