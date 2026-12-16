import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { AppText } from '@/components/AppText';
import { AppHeader, ScreenContainer } from '@/components/Layout';
import { BookmarkButton, ReadingProgress } from '@/components/Controls';
import { IconButton } from '@/components/Buttons';
import { PressableScale } from '@/components/PressableScale';
import { CrossFade } from '@/components/Motion';
import { useAppTheme } from '@/theme/ThemeProvider';
import { readerSettings } from '@/theme/tokens';
import { useBookmarks } from '@/state/BookmarksProvider';
import { PLACEHOLDER_NOTE } from '@/content/placeholders';

export type ReaderMode = 'original' | 'modern';
type PageBackground = 'ivory' | 'paper' | 'night';

const PAGE_COUNT = 3; // placeholder pages until licensed scans exist (M4)
const ZOOM_STEPS = [1, 1.5, 2, 3] as const;

/** Reader: switch between the original scanned pages and the modern Marathi text. */
export default function ReaderScreen() {
  const params = useLocalSearchParams<{ mode?: string }>();
  const mode: ReaderMode = params.mode === 'original' ? 'original' : 'modern';
  const { colors, radius, space, touchTarget } = useAppTheme();
  const { isBookmarked, toggle } = useBookmarks();
  const [page, setPage] = useState(0);
  const bookmarkId = `${mode}:page-${page + 1}`;
  const title = mode === 'original' ? 'मूळ पाने' : 'आधुनिक मजकूर';

  return (
    <ScreenContainer edges={['top', 'left', 'right', 'bottom']}>
      <AppHeader
        title={title}
        subtitle={`पान ${page + 1} / ${PAGE_COUNT}`}
        onBack={() => router.back()}
        backLabel="ग्रंथ विभागात परत जा"
        right={
          <BookmarkButton
            active={isBookmarked(bookmarkId)}
            label={`पान ${page + 1}`}
            onToggle={() => toggle({ id: bookmarkId, title: `${title} · पान ${page + 1}`, route: `/reader/${mode}` })}
          />
        }
      />

      <ModeSwitch mode={mode} onChange={(next) => router.setParams({ mode: next })} />

      <CrossFade keyValue={mode}>
        {mode === 'original' ? (
          <OriginalPages page={page} onPageChange={setPage} />
        ) : (
          <ModernText page={page} onPageChange={setPage} />
        )}
      </CrossFade>

      <View style={[styles.footer, { borderTopColor: colors.border, backgroundColor: colors.surface, paddingHorizontal: space.md, paddingVertical: space.xs }]}>
        <IconButton icon="chevron-back" label="मागील पान" onPress={() => setPage((p) => Math.max(0, p - 1))} testID="prev-page" />
        <View style={{ flex: 1, paddingHorizontal: space.sm }}>
          <ReadingProgress value={(page + 1) / PAGE_COUNT} label="वाचन प्रगती" compact />
        </View>
        <IconButton icon="chevron-forward" label="पुढील पान" onPress={() => setPage((p) => Math.min(PAGE_COUNT - 1, p + 1))} testID="next-page" />
      </View>
    </ScreenContainer>
  );
}

/** Two-segment control. Switching keeps the current page number. */
function ModeSwitch({ mode, onChange }: { mode: ReaderMode; onChange: (m: ReaderMode) => void }) {
  const { colors, radius, space, touchTarget } = useAppTheme();
  const options: { value: ReaderMode; label: string }[] = [
    { value: 'original', label: 'मूळ पाने' },
    { value: 'modern', label: 'आधुनिक मजकूर' },
  ];
  return (
    <View accessibilityRole="tablist" accessibilityLabel="वाचन पद्धत" style={{ flexDirection: 'row', margin: space.md, backgroundColor: colors.surfaceMuted, borderRadius: radius.md, padding: 4 }}>
      {options.map((o) => {
        const selected = o.value === mode;
        return (
          <PressableScale
            key={o.value}
            testID={`mode-${o.value}`}
            onPress={() => onChange(o.value)}
            accessibilityRole="tab"
            accessibilityLabel={o.label}
            accessibilityState={{ selected }}
            style={{ flex: 1, minHeight: touchTarget - 8, borderRadius: radius.sm, alignItems: 'center', justifyContent: 'center', backgroundColor: selected ? colors.primary : 'transparent' }}
          >
            <AppText variant="label" color={selected ? 'textOnPrimary' : 'text'}>{o.label}</AppText>
          </PressableScale>
        );
      })}
    </View>
  );
}

/** Original mode: horizontal paging over scanned pages, with zoom in steps. No real scans yet. */
function OriginalPages({ page, onPageChange }: { page: number; onPageChange: (p: number) => void }) {
  const { colors, radius, space, iconSize } = useAppTheme();
  const { width } = useWindowDimensions();
  const [zoomIndex, setZoomIndex] = useState(0);
  const zoom = ZOOM_STEPS[zoomIndex];
  const pagerRef = useRef<React.ElementRef<typeof ScrollView>>(null);

  // Footer buttons change `page`; the pager follows. Swipes update `page` via onMomentumScrollEnd.
  useEffect(() => {
    pagerRef.current?.scrollTo({ x: page * width, animated: true });
  }, [page, width]);

  return (
    <View style={{ flex: 1 }}>
      <View style={{ flexDirection: 'row', justifyContent: 'flex-end', paddingHorizontal: space.md, gap: space.xs }}>
        <IconButton icon="remove-circle-outline" label="छोटे करा" onPress={() => setZoomIndex((z) => Math.max(0, z - 1))} testID="zoom-out" />
        <IconButton icon="add-circle-outline" label="मोठे करा" onPress={() => setZoomIndex((z) => Math.min(ZOOM_STEPS.length - 1, z + 1))} testID="zoom-in" />
      </View>
      <ScrollView
        ref={pagerRef}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        onMomentumScrollEnd={(e) => onPageChange(Math.round(e.nativeEvent.contentOffset.x / width))}
        accessibilityLabel="मूळ पानांचा संग्रह"
      >
        {Array.from({ length: PAGE_COUNT }, (_, i) => (
          <ScrollView key={i} contentContainerStyle={{ width: width * zoom, padding: space.md, alignItems: 'center' }} style={{ width }}>
            <View
              accessible
              accessibilityLabel={`पान ${i + 1}. स्कॅन उपलब्ध नाही, परवानगीनंतर जोडले जाईल`}
              style={{ width: width * zoom - space.md * 2, minHeight: 520 * zoom, backgroundColor: colors.surface, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, alignItems: 'center', justifyContent: 'center', padding: space.lg }}
            >
              <Ionicons name="document-outline" size={iconSize.xl * zoom} color={colors.accentDark} accessibilityElementsHidden />
              <AppText variant="heading" color="textSecondary" align="center" style={{ marginTop: space.md }}>
                {`पान ${i + 1}`}
              </AppText>
              <AppText variant="caption" color="textSecondary" align="center" style={{ marginTop: space.xs }}>
                {PLACEHOLDER_NOTE}
              </AppText>
            </View>
          </ScrollView>
        ))}
      </ScrollView>
      <AppText variant="caption" color="textSecondary" align="center" style={{ paddingVertical: space.xxs }}>
        {`झूम ${zoom}x`}
      </AppText>
    </View>
  );
}

const BG: Record<PageBackground, { label: string; color: string; text: string }> = {
  ivory: { label: 'आयव्हरी', color: '#FFF9EF', text: '#302A26' },
  paper: { label: 'कागद', color: '#F3EBDD', text: '#302A26' },
  night: { label: 'रात्र', color: '#0F1A33', text: '#F3EBDD' },
};

/** Modern mode: Unicode Marathi with font size, line spacing and background choices. */
function ModernText({ page, onPageChange }: { page: number; onPageChange: (p: number) => void }) {
  const { space, radius, colors, touchTarget } = useAppTheme();
  const [fontSize, setFontSize] = useState<number>(readerSettings.defaultFontSize);
  const [lineSpacing, setLineSpacing] = useState<number>(readerSettings.defaultLineSpacing);
  const [background, setBackground] = useState<PageBackground>('ivory');
  const [showSettings, setShowSettings] = useState(false);
  const bg = BG[background];

  const lineHeight = useMemo(() => Math.round(fontSize * lineSpacing), [fontSize, lineSpacing]);
  const sizeIndex = readerSettings.fontSizes.indexOf(fontSize as (typeof readerSettings.fontSizes)[number]);
  const spacingIndex = readerSettings.lineSpacing.indexOf(lineSpacing as (typeof readerSettings.lineSpacing)[number]);

  return (
    <View style={{ flex: 1 }}>
      <View style={{ flexDirection: 'row', justifyContent: 'flex-end', paddingHorizontal: space.md }}>
        <IconButton icon="text-outline" label="अक्षर सेटिंग्ज" onPress={() => setShowSettings((s) => !s)} active={showSettings} testID="reader-settings" />
      </View>

      {showSettings ? (
        <View style={{ marginHorizontal: space.md, padding: space.md, backgroundColor: colors.surface, borderRadius: radius.lg, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.border, gap: space.sm }} accessibilityLabel="वाचन सेटिंग्ज">
          <Row label={`अक्षराचा आकार ${fontSize}`}>
            <IconButton icon="remove" label="अक्षर लहान करा" onPress={() => sizeIndex > 0 && setFontSize(readerSettings.fontSizes[sizeIndex - 1])} testID="font-smaller" />
            <IconButton icon="add" label="अक्षर मोठे करा" onPress={() => sizeIndex < readerSettings.fontSizes.length - 1 && setFontSize(readerSettings.fontSizes[sizeIndex + 1])} testID="font-larger" />
          </Row>
          <Row label={`ओळींमधील अंतर ${lineSpacing}`}>
            <IconButton icon="remove" label="अंतर कमी करा" onPress={() => spacingIndex > 0 && setLineSpacing(readerSettings.lineSpacing[spacingIndex - 1])} testID="spacing-less" />
            <IconButton icon="add" label="अंतर वाढवा" onPress={() => spacingIndex < readerSettings.lineSpacing.length - 1 && setLineSpacing(readerSettings.lineSpacing[spacingIndex + 1])} testID="spacing-more" />
          </Row>
          <View accessibilityRole="radiogroup" accessibilityLabel="पानाचा रंग" style={{ flexDirection: 'row', gap: space.xs }}>
            {(Object.keys(BG) as PageBackground[]).map((key) => {
              const selected = key === background;
              return (
                <PressableScale
                  key={key}
                  onPress={() => setBackground(key)}
                  accessibilityRole="radio"
                  accessibilityLabel={`${BG[key].label} पार्श्वभूमी`}
                  accessibilityState={{ selected }}
                  style={{ flex: 1, minHeight: touchTarget, borderRadius: radius.md, backgroundColor: BG[key].color, borderWidth: selected ? 2 : 1, borderColor: selected ? colors.accentDark : colors.border, alignItems: 'center', justifyContent: 'center' }}
                >
                  <AppText variant="label" style={{ color: BG[key].text }}>{BG[key].label}</AppText>
                </PressableScale>
              );
            })}
          </View>
        </View>
      ) : null}

      <ScrollView contentContainerStyle={{ padding: space.lg, paddingBottom: space.xxl, backgroundColor: bg.color, flexGrow: 1 }} style={{ backgroundColor: bg.color }} accessibilityLabel="आधुनिक मजकूर">
        <AppText
          style={{ fontSize, lineHeight, color: bg.text }}
          variant="readerBody"
        >
          {`पान ${page + 1}`}
        </AppText>
        <AppText style={{ fontSize, lineHeight, color: bg.text, marginTop: space.md }} variant="readerBody">
          {'येथे परवानगी मिळालेला मूळ मजकूर दाखवला जाईल. सध्या हा केवळ नमुना आहे; कोणताही धार्मिक मजकूर अद्याप जोडलेला नाही.'}
        </AppText>
        <AppText style={{ fontSize, lineHeight, color: bg.text, marginTop: space.sm }} variant="caption" color="textSecondary">
          {PLACEHOLDER_NOTE}
        </AppText>
      </ScrollView>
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
  footer: { flexDirection: 'row', alignItems: 'center', borderTopWidth: StyleSheet.hairlineWidth },
});
