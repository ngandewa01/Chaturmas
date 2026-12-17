import React from 'react';
import { ScrollView } from 'react-native';
import { router } from 'expo-router';
import { AppHeader, EmptyState, ScreenContainer } from '@/components/Layout';
import { ContentCard } from '@/components/Cards';
import { useBookmarks } from '@/state/BookmarksProvider';
import { useAppTheme } from '@/theme/ThemeProvider';

/** Saved bookmarks and recently saved reading positions. */
export default function BookmarksScreen() {
  const { bookmarks } = useBookmarks();
  const { space } = useAppTheme();
  return (
    <ScreenContainer>
      <AppHeader title="खुणा" />
      <ScrollView contentContainerStyle={{ padding: space.md, paddingBottom: space.xxl, gap: space.sm }}>
        {bookmarks.length === 0 ? (
          <EmptyState icon="bookmark-outline" title="अजून खुणा नाहीत" message="वाचताना वरच्या कोपऱ्यातील खूण बटण दाबा." />
        ) : (
          bookmarks.map((b) => (
            <ContentCard key={b.id} title={b.title} subtitle="खूण" icon="bookmark-outline" onPress={() => router.push({ pathname: '/reader', params: { page: b.id } })} />
          ))
        )}
      </ScrollView>
    </ScreenContainer>
  );
}
