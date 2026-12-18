import React from 'react';
import { ScrollView, View } from 'react-native';
import { router } from 'expo-router';
import { AppText } from '@/components/AppText';
import { AppHeader, ScreenContainer } from '@/components/Layout';
import { PressableScale } from '@/components/PressableScale';
import { useAppTheme } from '@/theme/ThemeProvider';
import type { ContentsItem } from '@/content/contents';

/**
 * A section's list built from the book's printed contents: the title on the left, the printed page on the right.
 * An entry opens its page in the reader when that page is in the app; until then it is shown dimmed and does nothing.
 */
export function ContentsListScreen({ title, items, note }: { title: string; items: ContentsItem[]; note: string }) {
  const { space, colors, radius } = useAppTheme();
  return (
    <ScreenContainer>
      <AppHeader title={title} onBack={() => router.back()} backLabel="मागे जा" />
      <ScrollView contentContainerStyle={{ padding: space.md, paddingBottom: space.xxl, gap: space.xs }}>
        <AppText variant="caption" color="textSecondary" testID="contents-note">{note}</AppText>
        {items.map((item, i) => {
          const open = item.pageId !== undefined;
          return (
            <PressableScale
              key={i}
              testID={`contents-entry-${i}`}
              disabled={!open}
              onPress={() => router.push({ pathname: '/reader', params: { page: item.pageId } })}
              accessibilityRole="button"
              accessibilityState={{ disabled: !open }}
              accessibilityLabel={item.page ? `${item.title}, पान ${item.page}` : item.title}
              style={{ backgroundColor: colors.surface, borderRadius: radius.md, paddingVertical: space.sm, paddingHorizontal: space.md, opacity: open ? 1 : 0.6 }}
            >
              <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                <AppText variant="body" style={{ flex: 1 }}>{item.title}</AppText>
                {item.page ? <AppText variant="label" color="textSecondary" style={{ marginLeft: space.sm }}>{item.page}</AppText> : null}
              </View>
            </PressableScale>
          );
        })}
      </ScrollView>
    </ScreenContainer>
  );
}
