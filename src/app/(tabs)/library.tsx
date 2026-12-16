import React from 'react';
import { ScrollView, View } from 'react-native';
import { router } from 'expo-router';
import { AppText } from '@/components/AppText';
import { ScreenContainer, SectionHeader } from '@/components/Layout';
import { BookCard, ContentCard } from '@/components/Cards';
import { useAppTheme } from '@/theme/ThemeProvider';
import { Bookshelf } from '@/components/Bookshelf';
import { Reveal } from '@/components/Motion';
import { LIBRARY_ENTRIES, PLACEHOLDER_NOTE } from '@/content/placeholders';

/** Book library: the complete Chaturmas book with progress, plus the module index. */
export default function LibraryScreen() {
  const { space } = useAppTheme();
  return (
    <ScreenContainer>
      <ScrollView contentContainerStyle={{ padding: space.md, paddingBottom: space.xxl }}>
        <Reveal index={0}>
          {/* Hero title, in the spirit of the reference: a small kicker over a large serif word. */}
          <View accessible accessibilityRole="header" accessibilityLabel="माझे कपाट, ग्रंथ" style={{ alignItems: 'center', marginTop: space.lg, marginBottom: space.lg }}>
            <AppText variant="label" color="textSecondary">माझे कपाट</AppText>
            <AppText variant="display" style={{ fontSize: 48, lineHeight: 80 }}>ग्रंथ</AppText>
          </View>
        </Reveal>
        <Reveal index={1}>
          <Bookshelf
            tone="gold"
            title="चातुर्मास"
            books={LIBRARY_ENTRIES.map((b) => ({
              id: b.id,
              title: b.title,
              progress: b.progress,
              tone: 'royal' as const,
              onOpen: () => router.push('/reader/modern'),
            }))}
            emptySlots={2}
          />
          <Bookshelf title="इतर ग्रंथ" tone="blue" books={[]} emptySlots={3} />
        </Reveal>

        <Reveal index={2}>
          <SectionHeader title="पुस्तक तपशील" />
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
        </Reveal>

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
