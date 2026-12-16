import React from 'react';
import { ScrollView } from 'react-native';
import { router } from 'expo-router';
import { AppHeader, EmptyState, ScreenContainer } from '@/components/Layout';
import { ContentCard } from '@/components/Cards';
import { useAppTheme } from '@/theme/ThemeProvider';
import { PLACEHOLDER_NOTE } from '@/content/placeholders';

export interface PlaceholderItem {
  id: string;
  title: string;
}

/**
 * Shared layout for devotional sections whose content is not yet licensed or
 * digitised (M4). Shows titles only; no teaching or instruction text is invented here.
 */
export function PlaceholderListScreen({
  title,
  items,
  emptyTitle,
  emptyMessage,
  icon,
}: {
  title: string;
  items: PlaceholderItem[];
  emptyTitle: string;
  emptyMessage?: string;
  icon: React.ComponentProps<typeof import('@expo/vector-icons').Ionicons>['name'];
}) {
  const { space } = useAppTheme();
  return (
    <ScreenContainer>
      <AppHeader title={title} onBack={() => router.back()} backLabel="मागे जा" />
      <ScrollView contentContainerStyle={{ padding: space.md, paddingBottom: space.xxl, gap: space.sm }}>
        {items.length === 0 ? (
          <EmptyState icon={icon} title={emptyTitle} message={emptyMessage ?? PLACEHOLDER_NOTE} />
        ) : (
          items.map((item) => (
            <ContentCard key={item.id} title={item.title} subtitle={PLACEHOLDER_NOTE} icon={icon} onPress={() => undefined} />
          ))
        )}
      </ScrollView>
    </ScreenContainer>
  );
}
