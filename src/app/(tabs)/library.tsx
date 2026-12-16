import React from 'react';
import { ScrollView, View } from 'react-native';
import { router } from 'expo-router';
import { AppText } from '@/components/AppText';
import { ScreenContainer, SectionHeader } from '@/components/Layout';
import { BookCover, ContentCard } from '@/components/Cards';
import { PrimaryButton } from '@/components/Buttons';
import { ReadingProgress } from '@/components/Controls';
import { Reveal } from '@/components/Motion';
import { useAppTheme } from '@/theme/ThemeProvider';
import { LIBRARY_ENTRIES, PLACEHOLDER_NOTE } from '@/content/placeholders';

/** Library for the one book: its cover, progress and the main reading action, then the two reading modes. */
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
              onPress={() => router.push('/reader/modern')}
            />
          </View>
        </Reveal>

        <Reveal index={3}>
          <SectionHeader title="वाचन पद्धत" />
          <View style={{ gap: space.md }}>
            <ContentCard title="मूळ पाने (स्कॅन)" subtitle="पुस्तकाची मूळ पाने, झूम व पान उलटणे" icon="albums-outline" onPress={() => router.push('/reader/original')} />
            <ContentCard title="आधुनिक मजकूर" subtitle="स्वच्छ देवनागरी मजकूर, अक्षराचा आकार आणि अंतर बदला" icon="text-outline" onPress={() => router.push('/reader/modern')} />
          </View>
          <AppText variant="caption" color="textSecondary" style={{ marginTop: space.lg }}>{PLACEHOLDER_NOTE}</AppText>
        </Reveal>
      </ScrollView>
    </ScreenContainer>
  );
}
