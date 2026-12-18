import React from 'react';
import { StyleSheet, View } from 'react-native';
import { AppText } from './AppText';
import { toDevanagari } from './BookPage';
import { useAppTheme } from '@/theme/ThemeProvider';
import { Paper, ReaderFontKey, readerFonts } from '@/theme/tokens';
import { PLACEHOLDER_NOTE } from '@/content/placeholders';
import type { BookManifest, PageBlock } from '@/content/pageManifest';

/** Heading sizes as a multiple of the reader's text size: chapter, section, sub-section and deeper. */
const HEADING_SCALE = [1.25, 1.12, 1];

interface Props {
  manifest: BookManifest;
  /** Position of the page in the manifest. */
  index: number;
  paper: Paper;
  fontSize: number;
  lineSpacing: number;
  fontKey: ReaderFontKey;
}

/**
 * The content of one page, drawn from the generated manifest: its blocks in order, each in its own style.
 * Chapter and section headings, paragraphs, lists, verse, editorial notes and test placeholders are supported.
 * A block of a kind this does not know is shown as a visible marker, never dropped. Text size, line spacing and
 * the text face only change how the blocks are drawn; which blocks the page holds never changes.
 */
export function PageBlocks({ manifest, index, paper, fontSize, lineSpacing, fontKey }: Props) {
  const { space, colors } = useAppTheme();
  const lineHeight = Math.round(fontSize * lineSpacing);
  const gap = Math.round(lineHeight * 0.6);
  const face = readerFonts[fontKey].family;
  const body = { fontFamily: face, fontSize, lineHeight, color: paper.text, textAlign: 'left' as const };
  // Devanagari: highQuality balances the lines and there is no hyphenation in Marathi. Left aligned, not justified:
  // on a phone, Android's justification clipped the last letter of full lines.
  const textProps = { textBreakStrategy: 'highQuality' as const, android_hyphenationFrequency: 'none' as const };
  const page = manifest.pages[index];

  const draw = (block: PageBlock, i: number) => {
    const first = i === 0;
    const margin = first ? 0 : gap;
    switch (block.kind) {
      case 'heading': {
        const level = block.level ?? 1;
        const scale = HEADING_SCALE[Math.min(level, HEADING_SCALE.length) - 1];
        const size = Math.round(fontSize * scale);
        return (
          <View key={block.id} testID={`block-${block.id}`} style={{ marginTop: margin }}>
            {level === 1 ? (
              <View style={[styles.ornament, { marginBottom: space.sm }]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
                <View style={[styles.ornamentLine, { backgroundColor: colors.accent }]} />
                <View style={[styles.ornamentDiamond, { borderColor: colors.accent, marginHorizontal: space.xs }]} />
                <View style={[styles.ornamentLine, { backgroundColor: colors.accent }]} />
              </View>
            ) : null}
            <AppText
              variant="title"
              accessibilityRole="header"
              {...textProps}
              style={{ color: paper.text, textAlign: level === 1 ? 'center' : 'left', fontSize: size, lineHeight: Math.round(size * 1.5) }}
            >
              {block.text}
            </AppText>
          </View>
        );
      }
      case 'paragraph':
        return (
          <AppText key={block.id} testID="page-text" nativeID={`block-${block.id}`} variant="readerBody" {...textProps} style={[body, { marginTop: margin }]}>
            {block.text}
          </AppText>
        );
      case 'list':
        return (
          <View key={block.id} testID={`block-${block.id}`} style={{ marginTop: margin, gap: Math.round(lineHeight * 0.2) }}>
            {(block.lines ?? []).map((item, n) => (
              <View key={n} style={{ flexDirection: 'row' }}>
                <AppText variant="readerBody" style={[body, { width: Math.round(fontSize * 1.8) }]}>
                  {block.ordered ? `${toDevanagari(n + 1)}.` : '•'}
                </AppText>
                <AppText variant="readerBody" {...textProps} style={[body, { flex: 1 }]}>{item}</AppText>
              </View>
            ))}
          </View>
        );
      case 'contents':
        // A printed contents table: the title on the left, its page number on the right.
        return (
          <View key={block.id} testID={`block-${block.id}`} style={{ marginTop: margin, gap: Math.round(lineHeight * 0.1) }}>
            {(block.entries ?? []).map((e, n) => (
              <View key={n} style={{ flexDirection: 'row', alignItems: 'flex-start' }}>
                <AppText variant="readerBody" {...textProps} style={[body, { flex: 1 }]}>{e.title}</AppText>
                <AppText variant="readerBody" {...textProps} style={[body, { marginLeft: space.sm, minWidth: Math.round(fontSize * 2.4), textAlign: 'right' }]}>{e.page ?? ''}</AppText>
              </View>
            ))}
          </View>
        );
      case 'verse':
        return (
          <View key={block.id} testID={`block-${block.id}`} style={{ marginTop: margin, borderLeftWidth: 2, borderLeftColor: colors.accent, paddingLeft: space.md }}>
            {(block.lines ?? []).map((line, n) => (
              <AppText key={n} variant="readerBody" {...textProps} style={body}>{line}</AppText>
            ))}
          </View>
        );
      case 'note':
        // An editorial note is not book text: it is set apart in a box and says so.
        return (
          <View
            key={block.id}
            testID={`block-${block.id}`}
            accessibilityLabel={`संपादकीय टीप: ${block.text}`}
            style={{ marginTop: margin, borderWidth: 1, borderColor: paper.muted, borderRadius: 6, padding: space.sm }}
          >
            <AppText variant="label" style={{ color: paper.muted }}>संपादकीय टीप</AppText>
            <AppText variant="readerBody" {...textProps} style={[body, { fontSize: Math.round(fontSize * 0.9), lineHeight: Math.round(lineHeight * 0.9), color: paper.muted }]}>
              {block.text}
            </AppText>
          </View>
        );
      case 'placeholder':
        return (
          <AppText key={block.id} testID="page-text" nativeID={`block-${block.id}`} variant="readerBody" {...textProps} style={[body, { marginTop: margin }]}>
            {'येथे परवानगी मिळालेला मूळ मजकूर दाखवला जाईल. सध्या हा केवळ नमुना आहे; कोणताही धार्मिक मजकूर अद्याप जोडलेला नाही.'}
          </AppText>
        );
      default:
        // Never silently omit a block: an unknown kind shows up, so a missing renderer is noticed at once.
        return (
          <AppText key={(block as PageBlock).id} testID={`block-${(block as PageBlock).id}`} variant="caption" style={{ color: paper.muted, marginTop: margin }}>
            {`[असमर्थित घटक: ${(block as PageBlock).kind}]`}
          </AppText>
        );
    }
  };

  return (
    <>
      {page.blocks.map((id, i) => draw(manifest.blocks[id], i))}
      {manifest.isTestContent ? (
        <AppText variant="caption" testID="test-label" style={{ color: paper.muted, marginTop: gap }}>
          {`${PLACEHOLDER_NOTE} · नमुना पान ${toDevanagari(index + 1)}`}
        </AppText>
      ) : manifest.unreleased ? (
        <AppText variant="caption" testID="preview-label" style={{ color: paper.muted, marginTop: gap }}>
          {'पूर्वावलोकन · पुस्तकाशी पडताळणी बाकी'}
        </AppText>
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  ornament: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center' },
  ornamentLine: { width: 40, height: 1 },
  ornamentDiamond: { width: 8, height: 8, borderWidth: 1, transform: [{ rotate: '45deg' }] },
});
