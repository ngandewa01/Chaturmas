import React, { useState } from 'react';
import { ScrollView, View } from 'react-native';
import { AppText } from '@/components/AppText';
import { AppHeader, EmptyState, ScreenContainer } from '@/components/Layout';
import { SearchBar } from '@/components/Controls';
import { PressableScale } from '@/components/PressableScale';
import { useAppTheme } from '@/theme/ThemeProvider';
import { SEARCH_SUGGESTIONS } from '@/content/placeholders';

/** Search: suggestions when empty; an honest empty result until the text index exists (M4/M5). */
export default function SearchScreen() {
  const { colors, radius, space, touchTarget } = useAppTheme();
  const [query, setQuery] = useState('');

  return (
    <ScreenContainer>
      <AppHeader title="शोध" />
      <ScrollView contentContainerStyle={{ padding: space.md, paddingBottom: space.xxl }} keyboardShouldPersistTaps="handled">
        <SearchBar value={query} onChangeText={setQuery} />
        {query.trim().length === 0 ? (
          <View style={{ marginTop: space.lg }}>
            <AppText variant="label" color="textSecondary">सुचवलेले शब्द</AppText>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginTop: space.sm, gap: space.xs }}>
              {SEARCH_SUGGESTIONS.map((s) => (
                <PressableScale
                  key={s}
                  onPress={() => setQuery(s)}
                  accessibilityRole="button"
                  accessibilityLabel={`शोध: ${s}`}
                  style={{ minHeight: touchTarget - 12, paddingHorizontal: space.md, borderRadius: radius.pill, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface, justifyContent: 'center' }}
                >
                  <AppText variant="label">{s}</AppText>
                </PressableScale>
              ))}
            </View>
          </View>
        ) : (
          <EmptyState
            icon="search-outline"
            title="परिणाम सापडले नाहीत"
            message="शोध सुविधा पुस्तकाचा मजकूर जोडल्यानंतर सुरू होईल."
          />
        )}
      </ScrollView>
    </ScreenContainer>
  );
}
