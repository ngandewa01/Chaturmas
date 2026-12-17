import React from 'react';
import { ScrollView, View } from 'react-native';
import { router } from 'expo-router';
import { AppText } from '@/components/AppText';
import { AppHeader, ScreenContainer, SectionHeader } from '@/components/Layout';
import { ContentCard } from '@/components/Cards';
import { ThemeSelector } from '@/components/Controls';
import { buildLabel } from '@/utils/buildInfo';
import { useAppTheme } from '@/theme/ThemeProvider';

/** Profile and settings: theme, reading defaults, the ad-free offer, and accessibility notes. */
export default function ProfileScreen() {
  const { preference, setPreference, space, colors, radius } = useAppTheme();
  return (
    <ScreenContainer>
      <AppHeader title="मी" />
      <ScrollView contentContainerStyle={{ padding: space.md, paddingBottom: space.xxl }}>
        <SectionHeader title="थीम" />
        <ThemeSelector value={preference} onChange={setPreference} />

        <SectionHeader title="वाचन" />
        <ContentCard title="वाचन सेटिंग्ज" subtitle="अक्षराचा आकार आणि अंतर" icon="text-outline" onPress={() => router.push('/reader')} />

        <SectionHeader title="जाहिरातमुक्त" />
        <ContentCard title="जाहिरातमुक्त आवृत्ती" subtitle="एकदाच खरेदी करा" icon="sparkles-outline" onPress={() => router.push('/ad-free')} />

        <SectionHeader title="सुलभता" />
        <View style={{ backgroundColor: colors.surface, borderRadius: radius.lg, padding: space.md }}>
          <AppText variant="body" color="textSecondary">
            मजकूराचा आकार फोनच्या सेटिंग्जनुसार वाढेल. हालचाल कमी करण्याची सेटिंग असल्यास येथे आपोआप साधी हालचाल वापरली जाईल.
          </AppText>
        </View>

        {buildLabel() !== '' && (
          <AppText variant="caption" color="textSecondary" style={{ textAlign: 'center', marginTop: space.lg }} testID="build-version">
            आवृत्ती {buildLabel()}
          </AppText>
        )}
      </ScrollView>
    </ScreenContainer>
  );
}
