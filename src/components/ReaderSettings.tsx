import React from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { AppText } from './AppText';
import { IconButton } from './Buttons';
import { Reveal } from './Motion';
import { PressableScale } from './PressableScale';
import { SegmentedControl } from './Segmented';
import { useAppTheme } from '@/theme/ThemeProvider';
import { PaperKey, paperThemes, readerSettings } from '@/theme/tokens';

export type ReaderMode = 'original' | 'modern';
/** Book: one page at a time, turned by dragging. Scroll: pages one below another. */
export type PageLayout = 'book' | 'scroll';

interface ReaderSettingsProps {
  mode: ReaderMode;
  layout: PageLayout;
  onLayout: (l: PageLayout) => void;
  paperKey: PaperKey;
  onPaper: (k: PaperKey) => void;
  fontSize: number;
  onFontSize: (n: number) => void;
  lineSpacing: number;
  onLineSpacing: (n: number) => void;
  onClose: () => void;
}

/**
 * Reading settings as a sheet over the top of the page area. It is dismissed with its close button,
 * by tapping the dimmed page outside it, with the Aa button, or with the Android Back button, and it
 * never pushes the page down.
 */
export function ReaderSettings({ mode, layout, onLayout, paperKey, onPaper, fontSize, onFontSize, lineSpacing, onLineSpacing, onClose }: ReaderSettingsProps) {
  const { space, radius, colors, touchTarget, elevation } = useAppTheme();
  const sizeIndex = readerSettings.fontSizes.indexOf(fontSize as (typeof readerSettings.fontSizes)[number]);
  const spacingIndex = readerSettings.lineSpacing.indexOf(lineSpacing as (typeof readerSettings.lineSpacing)[number]);
  return (
    <>
      <Pressable
        onPress={onClose}
        accessibilityRole="button"
        accessibilityLabel="वाचन सेटिंग्ज बंद करा"
        style={[StyleSheet.absoluteFill, styles.scrim]}
        testID="reader-settings-scrim"
      />
      <Reveal style={[styles.sheet, { left: space.md, right: space.md, top: space.xs, maxHeight: '100%' }]}>
        <View
          accessibilityViewIsModal
          accessibilityLabel="वाचन सेटिंग्ज"
          style={{ backgroundColor: colors.surface, borderRadius: radius.lg, overflow: 'hidden', ...elevation[2] }}
        >
          <ScrollView bounces={false} style={{ flexGrow: 0 }} contentContainerStyle={{ padding: space.md, paddingTop: space.xs, gap: space.sm }}>
            <View style={styles.titleRow}>
              <AppText variant="heading" accessibilityRole="header" style={{ flex: 1 }}>वाचन सेटिंग्ज</AppText>
              <IconButton icon="close" label="बंद करा" onPress={onClose} testID="reader-settings-close" />
            </View>
            <SegmentedControl<PageLayout>
              label="पानांची मांडणी"
              value={layout}
              onChange={onLayout}
              options={[
                { value: 'book', label: 'पुस्तक', testID: 'layout-book' },
                { value: 'scroll', label: 'स्क्रोल', testID: 'layout-scroll' },
              ]}
            />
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
          </ScrollView>
        </View>
      </Reveal>
    </>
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
  scrim: { backgroundColor: 'rgba(0, 0, 0, 0.32)' },
  sheet: { position: 'absolute' },
  titleRow: { flexDirection: 'row', alignItems: 'center' },
});
