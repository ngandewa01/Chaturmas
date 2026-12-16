import React from 'react';
import { ScrollView, View } from 'react-native';
import { router, type Href } from 'expo-router';
import { AppText } from '@/components/AppText';
import { ScreenContainer, SectionHeader } from '@/components/Layout';
import { ContentCard } from '@/components/Cards';
import { useAppTheme } from '@/theme/ThemeProvider';
import { coverColors } from '@/theme/tokens';
import { Bookshelf, ShelfBook } from '@/components/Bookshelf';
import { Reveal } from '@/components/Motion';
import { LIBRARY_ENTRIES, MAIN_MODULES, PLACEHOLDER_NOTE } from '@/content/placeholders';

/** Covers for the app's own sections. Labels and routes come from MAIN_MODULES; nothing is invented. */
const sectionCovers = (ids: string[], offset: number): ShelfBook[] =>
  MAIN_MODULES.filter((m) => ids.includes(m.id)).map((m, i) => ({
    id: m.id,
    title: m.title,
    icon: m.icon,
    color: coverColors[(offset + i) % coverColors.length],
    onOpen: () => router.push(m.route as Href),
  }));

const count = (n: number) => (n === 1 ? '1 विभाग' : `${n} विभाग`);

/** Library: the book and the app's sections on soft acrylic shelves, then the reading modes. */
export default function LibraryScreen() {
  const { space } = useAppTheme();
  const books: ShelfBook[] = [
    ...LIBRARY_ENTRIES.map((b) => ({ id: b.id, title: b.title, icon: 'book-outline' as const, color: coverColors[0], progress: b.progress, onOpen: () => router.push('/reader/modern') })),
    ...sectionCovers(['katha', 'dinvishesh'], 1),
  ];
  const worship = sectionCovers(['vrat', 'puja', 'stotra'], 3);
  const festive = sectionCovers(['festival', 'favourites'], 1);

  return (
    <ScreenContainer>
      <ScrollView contentContainerStyle={{ padding: space.md, paddingBottom: space.xxl }}>
        <Reveal index={0}>
          <View accessible accessibilityRole="header" accessibilityLabel="माझे कपाट, ग्रंथ" style={{ alignItems: 'center', marginTop: space.lg, marginBottom: space.lg }}>
            <AppText variant="label" color="textSecondary">माझे कपाट</AppText>
            <AppText variant="display" style={{ fontSize: 48, lineHeight: 80 }}>ग्रंथ</AppText>
          </View>
        </Reveal>
        <Reveal index={1}>
          <Bookshelf title="वाचन" tone="orange" books={books} countLabel={`${books.length} पुस्तके व विभाग`} />
        </Reveal>
        <Reveal index={2}>
          <Bookshelf title="उपासना" tone="blue" books={worship} countLabel={count(worship.length)} />
        </Reveal>
        <Reveal index={3}>
          <Bookshelf title="सण व आवडी" tone="orange" books={festive} countLabel={count(festive.length)} />
        </Reveal>

        <SectionHeader title="वाचन पद्धत" />
        <View style={{ gap: space.md }}>
          <ContentCard title="मूळ पाने (स्कॅन)" subtitle="पुस्तकाची मूळ पाने, झूम व पान उलटणे" icon="albums-outline" onPress={() => router.push('/reader/original')} />
          <ContentCard title="आधुनिक मजकूर" subtitle="स्वच्छ देवनागरी मजकूर, अक्षराचा आकार आणि अंतर बदला" icon="text-outline" onPress={() => router.push('/reader/modern')} />
        </View>
        <AppText variant="caption" color="textSecondary" style={{ marginTop: space.lg }}>{PLACEHOLDER_NOTE}</AppText>
      </ScrollView>
    </ScreenContainer>
  );
}
