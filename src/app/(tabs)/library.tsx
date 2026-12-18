import React from 'react';
import { ScrollView, View } from 'react-native';
import { router } from 'expo-router';
import { AppText } from '@/components/AppText';
import { ScreenContainer } from '@/components/Layout';
import { BookCover } from '@/components/Cards';
import { PrimaryButton, SecondaryButton } from '@/components/Buttons';
import { ReadingProgress } from '@/components/Controls';
import { Reveal } from '@/components/Motion';
import { useAppTheme } from '@/theme/ThemeProvider';
import { LIBRARY_ENTRIES, PLACEHOLDER_NOTE } from '@/content/placeholders';

/** Library for the one book: its cover, progress and the one reading action. */
export default function LibraryScreen() {
  const { space, colors, radius, elevation } = useAppTheme();
  const book = LIBRARY_ENTRIES[0];
  const started = book.progress > 0;

  return (
    <ScreenContainer>
      <ScrollView contentContainerStyle={{ padding: space.md, paddingBottom: space.xxl }}>
        <Reveal index={0}>
          <View style={{ alignItems: 'center', marginTop: space.lg }}>
            <AppText variant="label" color="textSecondary" accessibilityRole="header">ग्रंथ</AppText>
          </View>
        </Reveal>

        <Reveal index={1}>
          <View style={{ alignItems: 'center', marginTop: space.lg, marginBottom: space.xl }}>
            <BookCover title={book.title} />
            <AppText variant="caption" color="textSecondary" style={{ marginTop: space.md }}>{book.subtitle}</AppText>
          </View>
        </Reveal>

        <Reveal index={2}>
          <View style={{ backgroundColor: colors.surface, borderRadius: radius.lg, padding: space.lg, gap: space.md, ...elevation[1] }}>
            <ReadingProgress value={book.progress} label="वाचन प्रगती" />
            <PrimaryButton
              label={started ? 'पुढे वाचा' : 'वाचन सुरू करा'}
              icon="book-outline"
              onPress={() => router.push('/reader')}
            />
            <SecondaryButton label="अनुक्रमणिका" icon="list-outline" onPress={() => router.push('/toc')} testID="library-index" />
          </View>
        </Reveal>

        <Reveal index={3}>
          <AppText variant="caption" color="textSecondary">{PLACEHOLDER_NOTE}</AppText>
        </Reveal>
      </ScrollView>
    </ScreenContainer>
  );
}
