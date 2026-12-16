import React from 'react';
import { StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import Animated, { Extrapolation, interpolate, useAnimatedScrollHandler, useAnimatedStyle, useSharedValue } from 'react-native-reanimated';
import { AppText } from '@/components/AppText';
import { ScreenContainer, SectionHeader, EmptyState } from '@/components/Layout';
import { ContentCard, DevotionalCard } from '@/components/Cards';
import { PressableScale } from '@/components/PressableScale';
import { ReadingProgress } from '@/components/Controls';
import { Reveal } from '@/components/Motion';
import { useAppTheme } from '@/theme/ThemeProvider';
import { CONTINUE_READING, MAIN_MODULES, TODAYS_DEVOTION } from '@/content/placeholders';

/**
 * Home dashboard: parallax brand hero, today's devotion, continue reading, categories, recent.
 * The hero moves at 40% of scroll speed and fades out as the page scrolls.
 */
export default function HomeScreen() {
  const { colors, radius, space, elevation } = useAppTheme();
  const scrollY = useSharedValue(0);

  const onScroll = useAnimatedScrollHandler((e) => {
    scrollY.value = e.contentOffset.y;
  });

  const heroStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: scrollY.value * 0.4 }],
    opacity: interpolate(scrollY.value, [0, 240], [1, 0.4], Extrapolation.CLAMP),
  }));

  return (
    <ScreenContainer>
      <Animated.ScrollView onScroll={onScroll} scrollEventThrottle={16} contentContainerStyle={{ padding: space.md, paddingBottom: space.xxl }} accessibilityLabel="मुख्य पृष्ठ">
        <Animated.View style={heroStyle}>
          <Reveal index={0}>
            <View style={[styles.hero, { backgroundColor: colors.primary, borderRadius: radius.xl, padding: space.lg, ...elevation[2] }]} accessible accessibilityLabel="संपूर्ण चातुर्मास. विठ्ठल-रुक्मिणी चित्र लवकरच जोडले जाईल.">
              <View style={[styles.frame, { borderColor: colors.accent, borderRadius: radius.lg }]}>
                <View style={[styles.innerFrame, { borderColor: colors.accent, borderRadius: radius.md }]} />
                <Ionicons name="image-outline" size={32} color={colors.accent} accessibilityElementsHidden />
                <AppText variant="caption" color="textOnPrimary" align="center" style={{ marginTop: space.xs, opacity: 0.9 }}>
                  विठ्ठल-रुक्मिणी चित्र — अधिकृत चित्र येईपर्यंत जागा राखीव
                </AppText>
              </View>
              <AppText variant="title" color="textOnPrimary" align="center" style={{ marginTop: space.md }}>
                संपूर्ण चातुर्मास
              </AppText>
            </View>
          </Reveal>
        </Animated.View>

        <Reveal index={1} style={{ marginTop: space.lg }}>
          <DevotionalCard title={TODAYS_DEVOTION.title} body={TODAYS_DEVOTION.body} />
        </Reveal>

        <Reveal index={2}>
          <SectionHeader title="पुढे वाचा" />
          <PressableScale
            onPress={() => router.push('/library')}
            haptics="light"
            accessibilityRole="button"
            accessibilityLabel={`पुढे वाचा: ${CONTINUE_READING.title}, ${CONTINUE_READING.section}`}
            style={{ backgroundColor: colors.surface, borderRadius: radius.lg, padding: space.md, ...elevation[1] }}
          >
            <AppText variant="heading">{CONTINUE_READING.title}</AppText>
            <AppText variant="caption" color="textSecondary">{CONTINUE_READING.section}</AppText>
            <View style={{ marginTop: space.sm }}>
              <ReadingProgress value={CONTINUE_READING.progress} label="वाचन प्रगती" />
            </View>
          </PressableScale>
        </Reveal>

        <SectionHeader title="विभाग" />
        <View style={styles.grid}>
          {MAIN_MODULES.map((m, i) => (
            <Reveal key={m.id} index={3 + i} style={styles.tileWrap}>
              <PressableScale
                testID={`category-${m.id}`}
                onPress={() => router.push(m.route as '/home')}
                haptics="light"
                accessibilityRole="button"
                accessibilityLabel={`${m.title}. ${m.subtitle}`}
                style={[styles.tile, { backgroundColor: colors.surface, borderRadius: radius.lg, padding: space.md, borderColor: colors.border, ...elevation[1] }]}
              >
                <Ionicons name={m.icon} size={24} color={colors.primary} accessibilityElementsHidden />
                <AppText variant="label" style={{ marginTop: space.sm }} numberOfLines={2}>{m.title}</AppText>
              </PressableScale>
            </Reveal>
          ))}
        </View>

        <Reveal index={12}>
          <SectionHeader title="अलीकडे पाहिलेले" />
          <EmptyState title="अजून काही नाही" message="तुम्ही पाहिलेले विभाग येथे दिसतील." icon="time-outline" />
          <ContentCard title="संपूर्ण ग्रंथ" subtitle="ग्रंथ विभागात जा" icon="library-outline" onPress={() => router.push('/library')} />
        </Reveal>
      </Animated.ScrollView>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  hero: { alignItems: 'center', overflow: 'hidden' },
  frame: { width: '100%', minHeight: 160, borderWidth: 2, alignItems: 'center', justifyContent: 'center', padding: 16 },
  innerFrame: { position: 'absolute', top: 8, bottom: 8, left: 8, right: 8, borderWidth: StyleSheet.hairlineWidth, opacity: 0.6 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between' },
  tile: { width: '100%', minHeight: 96, borderWidth: StyleSheet.hairlineWidth },
  tileWrap: { width: '48%', marginBottom: 12 },
});
