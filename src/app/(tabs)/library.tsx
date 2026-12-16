import React from 'react';
import { ScrollView, View } from 'react-native';
import { router } from 'expo-router';
import { AppText } from '@/components/AppText';
import { AppHeader, ScreenContainer, SectionHeader } from '@/components/Layout';
import { BookCard, ContentCard } from '@/components/Cards';
import { useAppTheme } from '@/theme/ThemeProvider';
import { LIBRARY_ENTRIES, PLACEHOLDER_NOTE } from '@/content/placeholders';

/** Book library: the complete Chaturmas book with progress, plus the module index. */
export default function LibraryScreen() {
  const { space } = useAppTheme();
  return (
    <ScreenContainer>
      <AppHeader title="ग्रंथ" subtitle="संपूर्ण चातुर्मास" />
      <ScrollView contentContainerStyle={{ padding: space.md, paddingBottom: space.xxl }}>
        {LIBRARY_ENTRIES.map((b) => (
          <View key={b.id} style={{ marginBottom: space.md }}>
            <BookCard
              title={b.title}
              subtitle={b.subtitle}
              pages={b.pages}
              progress={b.progress}
              onPress={() => router.push('/reader/modern')}
            />
          </View>
        ))}

        <SectionHeader title="वाचन पद्धत" />
        <ContentCard
          title="मूळ पाने (स्कॅन)"
          subtitle="पुस्तकाची मूळ पाने, झूम व पान उलटणे"
          icon="albums-outline"
          onPress={() => router.push('/reader/original')}
        />
        <ContentCard
          title="आधुनिक मजकूर"
          subtitle="स्वच्छ देवनागरी मजकूर, अक्षराचा आकार आणि अंतर बदला"
          icon="text-outline"
          onPress={() => router.push('/reader/modern')}
        />
        <AppText variant="caption" color="textSecondary" style={{ marginTop: space.md }}>{PLACEHOLDER_NOTE}</AppText>
      </ScrollView>
    </ScreenContainer>
  );
}
