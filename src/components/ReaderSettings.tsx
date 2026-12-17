import React, { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { AppText } from './AppText';
import { IconButton } from './Buttons';
import { PressableScale } from './PressableScale';
import { SegmentedControl } from './Segmented';
import { useAppTheme } from '@/theme/ThemeProvider';
import { PaperKey, ReaderFontKey, paperThemes, readerFonts, readerSettings } from '@/theme/tokens';

/** Book: one page at a time, turned by dragging. Scroll: pages one below another. */
export type PageLayout = 'book' | 'scroll';
type Tab = 'font' | 'layout' | 'theme';

interface ReaderSettingsProps {
  layout: PageLayout;
  onLayout: (l: PageLayout) => void;
  paperKey: PaperKey;
  onPaper: (k: PaperKey) => void;
  fontSize: number;
  onFontSize: (n: number) => void;
  lineSpacing: number;
  onLineSpacing: (n: number) => void;
  fontKey: ReaderFontKey;
  onFont: (k: ReaderFontKey) => void;
  onClose: () => void;
}

/**
 * Reading settings as a bottom sheet with three tabs (text, layout, theme), in the manner of a Kindle's.
 * The page above stays visible and reflows as you change a setting. It is dismissed with its close button,
 * by tapping the page above it, with the Aa button, or with the Android Back button.
 */
export function ReaderSettings({ layout, onLayout, paperKey, onPaper, fontSize, onFontSize, lineSpacing, onLineSpacing, fontKey, onFont, onClose }: ReaderSettingsProps) {
  const { space, radius, colors, touchTarget, elevation } = useAppTheme();
  const [tab, setTab] = useState<Tab>('font');
  const sizeIndex = readerSettings.fontSizes.indexOf(fontSize as (typeof readerSettings.fontSizes)[number]);
  const spacingIndex = readerSettings.lineSpacing.indexOf(lineSpacing as (typeof readerSettings.lineSpacing)[number]);
  return (
    <>
      <Pressable
        onPress={onClose}
        accessibilityRole="button"
        accessibilityLabel="वाचन सेटिंग्ज बंद करा"
        style={StyleSheet.absoluteFill}
        testID="reader-settings-scrim"
      />
      <View
        accessibilityLabel="वाचन सेटिंग्ज"
        style={[styles.sheet, { backgroundColor: colors.surface, borderTopLeftRadius: radius.lg, borderTopRightRadius: radius.lg, maxHeight: '60%', ...elevation[3] }]}
      >
        <View style={[styles.handle, { backgroundColor: colors.border }]} />
        <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: space.md, gap: space.xs }}>
          <View style={{ flex: 1 }}>
            <SegmentedControl<Tab>
              label="सेटिंग्जचे विभाग"
              role="tab"
              value={tab}
              onChange={setTab}
              options={[
                { value: 'font', label: 'अक्षर', testID: 'tab-font' },
                { value: 'layout', label: 'मांडणी', testID: 'tab-layout' },
                { value: 'theme', label: 'थीम', testID: 'tab-theme' },
              ]}
            />
          </View>
          <IconButton icon="close" label="बंद करा" onPress={onClose} testID="reader-settings-close" />
        </View>
        <ScrollView bounces={false} style={{ flexGrow: 0 }} contentContainerStyle={{ padding: space.md, gap: space.md }}>
          {tab === 'font' ? (
            <>
              <Row label={`अक्षराचा आकार ${fontSize}`}>
                <IconButton icon="remove" label="अक्षर लहान करा" disabled={sizeIndex <= 0} onPress={() => onFontSize(readerSettings.fontSizes[sizeIndex - 1])} testID="font-smaller" />
                <IconButton icon="add" label="अक्षर मोठे करा" disabled={sizeIndex >= readerSettings.fontSizes.length - 1} onPress={() => onFontSize(readerSettings.fontSizes[sizeIndex + 1])} testID="font-larger" />
              </Row>
              <SegmentedControl<ReaderFontKey>
                label="अक्षरांचा प्रकार"
                value={fontKey}
                onChange={onFont}
                options={[
                  { value: 'serif', label: readerFonts.serif.label, testID: 'font-serif' },
                  { value: 'sans', label: readerFonts.sans.label, testID: 'font-sans' },
                ]}
              />
            </>
          ) : null}
          {tab === 'layout' ? (
            <>
              <SegmentedControl<PageLayout>
                label="पानांची मांडणी"
                value={layout}
                onChange={onLayout}
                options={[
                  { value: 'book', label: 'पुस्तक', testID: 'layout-book' },
                  { value: 'scroll', label: 'स्क्रोल', testID: 'layout-scroll' },
                ]}
              />
              <Row label={`ओळींमधील अंतर ${lineSpacing}`}>
                <IconButton icon="remove" label="अंतर कमी करा" disabled={spacingIndex <= 0} onPress={() => onLineSpacing(readerSettings.lineSpacing[spacingIndex - 1])} testID="spacing-less" />
                <IconButton icon="add" label="अंतर वाढवा" disabled={spacingIndex >= readerSettings.lineSpacing.length - 1} onPress={() => onLineSpacing(readerSettings.lineSpacing[spacingIndex + 1])} testID="spacing-more" />
              </Row>
            </>
          ) : null}
          {tab === 'theme' ? (
            <>
              <View accessibilityRole="radiogroup" accessibilityLabel="वाचनाची शैली">
                {readerSettings.presets.map((preset) => {
                  const selected = preset.fontSize === fontSize && preset.lineSpacing === lineSpacing;
                  return (
                    <PressableScale
                      key={preset.key}
                      onPress={() => {
                        onFontSize(preset.fontSize);
                        onLineSpacing(preset.lineSpacing);
                      }}
                      accessibilityRole="radio"
                      accessibilityLabel={`${preset.label}, अक्षर ${preset.fontSize}, अंतर ${preset.lineSpacing}`}
                      accessibilityState={{ selected }}
                      testID={`preset-${preset.key}`}
                      style={{ flexDirection: 'row', alignItems: 'center', minHeight: touchTarget + 8, gap: space.md, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border }}
                    >
                      <PresetIcon lines={preset.lineSpacing > 1.8 ? 3 : preset.fontSize >= 22 ? 3 : preset.fontSize <= 16 ? 6 : 4} selected={selected} />
                      <AppText variant="body" style={{ flex: 1, color: selected ? colors.accentDark : colors.text }}>{preset.label}</AppText>
                      {selected ? <Ionicons name="checkmark" size={20} color={colors.accentDark} accessibilityElementsHidden /> : null}
                    </PressableScale>
                  );
                })}
              </View>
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
            </>
          ) : null}
        </ScrollView>
      </View>
    </>
  );
}

/** A small page icon: more lines means denser text. Decorative. */
function PresetIcon({ lines, selected }: { lines: number; selected: boolean }) {
  const { colors, radius } = useAppTheme();
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={{ width: 40, height: 40, borderRadius: radius.sm, borderWidth: 1, borderColor: selected ? colors.accentDark : colors.border, backgroundColor: selected ? colors.surfaceMuted : 'transparent', justifyContent: 'space-evenly', paddingHorizontal: 8 }}
    >
      {Array.from({ length: lines }).map((_, i) => (
        <View key={i} style={{ height: 1.5, backgroundColor: selected ? colors.accentDark : colors.textSecondary }} />
      ))}
    </View>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  const { space } = useAppTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
      <AppText variant="label" accessibilityLiveRegion="polite">{label}</AppText>
      <View style={{ flexDirection: 'row', gap: space.xs }}>{children}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  sheet: { position: 'absolute', left: 0, right: 0, bottom: 0, overflow: 'hidden' },
  handle: { alignSelf: 'center', width: 40, height: 4, borderRadius: 2, marginTop: 8, marginBottom: 8 },
});
