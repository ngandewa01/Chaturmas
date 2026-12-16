import React from 'react';
import { ScrollView, View } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { AppText } from '@/components/AppText';
import { AppHeader, ScreenContainer } from '@/components/Layout';
import { PrimaryButton, SecondaryButton } from '@/components/Buttons';
import { useAppTheme } from '@/theme/ThemeProvider';

const BENEFITS = [
  'सर्व जाहिराती कायमच्या बंद',
  'सर्व मोफत विभाग तसेच राहतील',
  'एकदाच खरेदी, पुन्हा शुल्क नाही',
  'खरेदी पुनर्संचयित करण्याची सुविधा',
];

/**
 * Ad-free unlock. M2 is visual only: no price, billing or store integration yet.
 * The price is pending a product decision, so the purchase action is disabled.
 */
export default function AdFreeScreen() {
  const { colors, radius, space, elevation, iconSize } = useAppTheme();
  return (
    <ScreenContainer edges={['top', 'left', 'right', 'bottom']}>
      <AppHeader title="जाहिरातमुक्त" onBack={() => router.back()} backLabel="बंद करा" />
      <ScrollView contentContainerStyle={{ padding: space.lg, paddingBottom: space.xxl }}>
        <View style={{ alignItems: 'center', marginTop: space.md }}>
          <View style={{ width: 88, height: 88, borderRadius: radius.pill, backgroundColor: colors.primary, borderWidth: 2, borderColor: colors.accent, alignItems: 'center', justifyContent: 'center' }}>
            <Ionicons name="sparkles-outline" size={iconSize.xl} color={colors.accent} accessibilityElementsHidden />
          </View>
          <AppText variant="title" align="center" style={{ marginTop: space.lg }}>जाहिरातमुक्त आवृत्ती</AppText>
          <AppText variant="body" color="textSecondary" align="center" style={{ marginTop: space.xs }}>
            एकदा खरेदी करा आणि जाहिरातींशिवाय वाचा.
          </AppText>
        </View>

        <View style={{ marginTop: space.xl, backgroundColor: colors.surface, borderRadius: radius.lg, padding: space.lg, gap: space.md, ...elevation[1] }}>
          {BENEFITS.map((b) => (
            <View key={b} style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
              <Ionicons name="checkmark-circle" size={iconSize.md} color={colors.templeGreen} accessibilityElementsHidden />
              <AppText variant="body" style={{ flex: 1 }}>{b}</AppText>
            </View>
          ))}
        </View>

        <AppText variant="caption" color="textSecondary" align="center" style={{ marginTop: space.lg }}>
          वाचन, प्रार्थना आणि ऑडिओ दरम्यान कोणतीही जाहिरात दाखवली जाणार नाही.
        </AppText>

        <View style={{ marginTop: space.xl, gap: space.sm }}>
          <PrimaryButton label="लवकरच उपलब्ध" onPress={() => undefined} disabled accessibilityHint="किंमत ठरल्यानंतर खरेदी सुरू होईल" testID="buy-unlock" />
          <SecondaryButton label="खरेदी पुनर्संचयित करा" onPress={() => undefined} disabled testID="restore" />
        </View>
        <AppText variant="caption" color="textSecondary" align="center" style={{ marginTop: space.md }}>
          किंमत अद्याप ठरलेली नाही.
        </AppText>
      </ScrollView>
    </ScreenContainer>
  );
}
