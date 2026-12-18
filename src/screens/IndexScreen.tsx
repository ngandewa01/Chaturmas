import React, { useCallback, useMemo, useState } from 'react';
import { ScrollView, TextInput, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { AppText } from '@/components/AppText';
import { AppHeader, ScreenContainer } from '@/components/Layout';
import { PressableScale } from '@/components/PressableScale';
import { ReadingProgress } from '@/components/Controls';
import { useAppTheme } from '@/theme/ThemeProvider';
import { Reveal } from '@/components/Motion';
import { BOOK_TITLE, useBookmarks } from '@/state/BookmarksProvider';
import type { BookManifest } from '@/content/pageManifest';
import { ancestorsOf, filterIndex, indexStatus, isGroup, leavesOf, type EntryState, type IndexItem } from '@/content/bookIndex';

/** Opens a page of the book in the reader by its stable id (the same link the bookmarks use). */
export const openPage = (pageId: string) => router.push({ pathname: '/reader', params: { page: pageId } });

/** Shown on the design preview, where the entries are samples. */
const FIXTURE_NOTE = 'डिझाइन नमुना — ही पुस्तकातील अनुक्रमणिका नाही';

const STATE_LABEL: Record<EntryState, string> = { done: 'वाचून झाले', current: 'सध्याचे वाचन', todo: '', pending: 'पान अजून जोडलेले नाही' };

interface IndexScreenProps {
  manifest: BookManifest;
  items: IndexItem[];
  /** The items are the labelled design fixture, not the book's index. */
  fixture?: boolean;
}

/**
 * अनुक्रमणिका: the book's printed index as a screen of its own. It reads the one manifest (entries and the pages they open),
 * the saved reading position and the bookmarks; its own state (search text, which sections are open) lives here and never
 * touches the reader. An entry opens the reader on its page; an entry whose page is not in the app yet is shown pending.
 */
export function IndexScreen({ manifest, items, fixture = false }: IndexScreenProps) {
  const { space, colors, radius } = useAppTheme();
  const { bookmarks, savedPage } = useBookmarks();
  const [query, setQuery] = useState('');
  const [current, setCurrent] = useState<string | null>(() => savedPage());
  // Sections the reader has opened or closed; until they touch one, the section holding the reading position (else the first) is open.
  const [toggled, setToggled] = useState<Record<string, boolean>>({});
  useFocusEffect(useCallback(() => setCurrent(savedPage()), [savedPage]));

  const bookmarked = useMemo(() => new Set(bookmarks.map((b) => b.id)), [bookmarks]);
  const status = useMemo(() => indexStatus(items, manifest, current, bookmarked), [items, manifest, current, bookmarked]);
  const searching = query.trim() !== '';
  const shown = useMemo(() => filterIndex(items, query), [items, query]);

  const currentId = status.current?.id;
  const opened = useMemo(() => {
    const open = new Set<string>();
    const target = currentId ? ancestorsOf(items, currentId) : null;
    if (target) target.forEach((id) => open.add(id));
    else if (items[0] && isGroup(items[0])) open.add(items[0].id);
    return open;
  }, [items, currentId]);
  const isOpen = (id: string) => searching || (toggled[id] ?? opened.has(id));

  const pageLabel = (pageId: string) => manifest.pages.find((p) => p.id === pageId)?.label;
  const total = leavesOf(items).length;

  return (
    <ScreenContainer>
      <AppHeader title="अनुक्रमणिका" subtitle={BOOK_TITLE} onBack={() => router.back()} backLabel="मागे जा" />
      <ScrollView contentContainerStyle={{ padding: space.md, paddingBottom: space.xxl }} keyboardShouldPersistTaps="handled">
        {fixture ? (
          <View testID="index-fixture-banner" accessible accessibilityRole="alert" style={{ borderWidth: 1, borderColor: colors.accentDark, borderRadius: radius.md, padding: space.sm, marginBottom: space.md }}>
            <AppText variant="label" color="accentText" align="center">{FIXTURE_NOTE}</AppText>
          </View>
        ) : manifest.unreleased ? (
          <AppText variant="caption" color="textSecondary" align="center" testID="index-preview-label" style={{ marginBottom: space.md }}>
            पूर्वावलोकन · पुस्तकाशी पडताळणी बाकी
          </AppText>
        ) : null}

        {status.current || current ? <ContinueCard manifest={manifest} item={status.current} pageId={current} pageLabel={current ? pageLabel(current) : undefined} /> : null}

        <View style={{ flexDirection: 'row', alignItems: 'center', minHeight: 48, borderRadius: radius.pill, borderWidth: 1, borderColor: colors.accent, backgroundColor: colors.surfaceMuted, paddingHorizontal: space.md, marginTop: space.md }}>
          <Ionicons name="search-outline" size={20} color={colors.ink} accessibilityElementsHidden importantForAccessibility="no" />
          <TextInput
            testID="index-search"
            value={query}
            onChangeText={setQuery}
            placeholder="शीर्षक शोधा"
            placeholderTextColor={colors.textSecondary}
            accessibilityLabel="अनुक्रमणिकेत शीर्षक शोधा"
            returnKeyType="search"
            autoCorrect={false}
            style={{ flex: 1, marginLeft: space.sm, color: colors.text, fontFamily: 'NotoSansDevanagari_400Regular', fontSize: 16, paddingVertical: space.xs }}
          />
          {searching ? (
            <PressableScale testID="index-search-clear" onPress={() => setQuery('')} accessibilityRole="button" accessibilityLabel="शोध पुसा" style={{ minWidth: 48, minHeight: 48, alignItems: 'center', justifyContent: 'center', marginRight: -space.sm }}>
              <Ionicons name="close-circle" size={20} color={colors.textSecondary} />
            </PressableScale>
          ) : null}
        </View>
        <AppText variant="caption" color="textSecondary" testID="index-count" accessibilityLiveRegion="polite" style={{ marginTop: space.xs, marginBottom: space.sm }}>
          {searching ? (shown.matches > 0 ? `${shown.matches} नोंदी सापडल्या` : 'काही सापडले नाही') : `${total} नोंदी`}
        </AppText>

        {total === 0 ? (
          <AppText variant="body" color="textSecondary" align="center" testID="index-empty" style={{ marginTop: space.xl }}>
            पुस्तकाची अनुक्रमणिका अजून जोडलेली नाही.
          </AppText>
        ) : (
          shown.items.map((item, n) => (
            <View key={item.id}>
              {n > 0 ? <Divider /> : null}
              <Node item={item} depth={0} status={status} isOpen={isOpen} onToggle={(id) => setToggled((t) => ({ ...t, [id]: !isOpen(id) }))} />
            </View>
          ))
        )}
      </ScrollView>
    </ScreenContainer>
  );
}

/** A thin gold rule with a small diamond: the separator between parts. */
function Divider() {
  const { colors, space } = useAppTheme();
  return (
    <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ flexDirection: 'row', alignItems: 'center', marginVertical: space.md }}>
      <View style={{ flex: 1, height: 1, backgroundColor: colors.accent, opacity: 0.6 }} />
      <View style={{ width: 8, height: 8, marginHorizontal: space.sm, backgroundColor: colors.accent, transform: [{ rotate: '45deg' }] }} />
      <View style={{ flex: 1, height: 1, backgroundColor: colors.accent, opacity: 0.6 }} />
    </View>
  );
}

function ContinueCard({ manifest, item, pageId, pageLabel }: { manifest: BookManifest; item: IndexItem | null; pageId: string | null; pageLabel?: string }) {
  const { space, colors, radius, elevation } = useAppTheme();
  if (!pageId) return null;
  const at = manifest.pages.findIndex((p) => p.id === pageId);
  const where = pageLabel ? `पान ${pageLabel}` : `पान ${at + 1}`;
  return (
    <PressableScale
      testID="index-continue"
      onPress={() => openPage(pageId)}
      accessibilityRole="button"
      accessibilityLabel={`वाचन सुरू ठेवा: ${item ? `${item.title}, ` : ''}${where}`}
      style={{ backgroundColor: colors.primary, borderRadius: radius.lg, padding: space.md, flexDirection: 'row', alignItems: 'center', ...elevation[1] }}
    >
      <View style={{ flex: 1 }}>
        <AppText variant="caption" style={{ color: colors.accent }}>वाचन सुरू ठेवा</AppText>
        <AppText variant="heading" color="textOnPrimary" numberOfLines={2}>{item ? item.title : where}</AppText>
        {item ? <AppText variant="caption" color="textOnPrimary">{where}</AppText> : null}
      </View>
      <Ionicons name="arrow-forward-circle" size={32} color={colors.accent} />
    </PressableScale>
  );
}

interface NodeProps {
  item: IndexItem;
  depth: number;
  status: ReturnType<typeof indexStatus>;
  isOpen: (id: string) => boolean;
  onToggle: (id: string) => void;
}

function Node({ item, depth, status, isOpen, onToggle }: NodeProps) {
  const { space, colors, radius } = useAppTheme();

  if (item.children) {
    const open = isOpen(item.id);
    const progress = status.progress.get(item.id);
    const count = leavesOf(item.children).length;
    const marked = status.bookmarked.has(item.id);
    return (
      <View>
        <PressableScale
          testID={`index-group-${item.id}`}
          onPress={() => onToggle(item.id)}
          accessibilityRole="button"
          accessibilityState={{ expanded: open }}
          accessibilityLabel={`${item.title}, ${count} नोंदी${marked ? ', खूण केलेली पाने आहेत' : ''}`}
          accessibilityHint={open ? 'बंद करण्यासाठी दोनदा टॅप करा' : 'उघडण्यासाठी दोनदा टॅप करा'}
          style={{ minHeight: 56, justifyContent: 'center', paddingVertical: space.xs }}
        >
          <View style={{ flexDirection: 'row', alignItems: 'center' }}>
            <Ionicons name={open ? 'chevron-down' : 'chevron-forward'} size={20} color={colors.ink} />
            <AppText variant={depth === 0 ? 'title' : 'heading'} color="ink" numberOfLines={2} style={{ flex: 1, marginLeft: space.xs, ...(depth === 0 ? { fontSize: 22, lineHeight: 36 } : {}) }}>
              {item.title}
            </AppText>
            {marked ? <Ionicons name="bookmark" size={16} color={colors.accentDark} style={{ marginRight: space.xs }} /> : null}
            <AppText variant="caption" color="textSecondary">{count}</AppText>
          </View>
          {progress !== undefined ? (
            <View style={{ marginLeft: 28, marginTop: 2 }}>
              <ReadingProgress compact value={progress} label={`${item.title}: वाचन प्रगती`} />
            </View>
          ) : null}
        </PressableScale>
        {open ? (
          <Reveal style={{ borderLeftWidth: 1, borderLeftColor: colors.accent, marginLeft: 9, paddingLeft: space.xs }}>
            {item.children.map((c) => (
              <Node key={c.id} item={c} depth={depth + 1} status={status} isOpen={isOpen} onToggle={onToggle} />
            ))}
          </Reveal>
        ) : null}
      </View>
    );
  }

  const state = status.state.get(item.id) ?? 'pending';
  const canOpen = state !== 'pending' && item.pageId !== undefined;
  const marked = status.bookmarked.has(item.id);
  const hint = STATE_LABEL[state];
  return (
    <PressableScale
      testID={`index-entry-${item.id}`}
      disabled={!canOpen}
      onPress={() => item.pageId && openPage(item.pageId)}
      accessibilityRole="button"
      accessibilityState={{ disabled: !canOpen, selected: state === 'current' }}
      accessibilityLabel={[item.title, item.page ? `पान ${item.page}` : null, marked ? 'खूण केली आहे' : null, hint || null].filter(Boolean).join(', ')}
      style={{
        minHeight: 48,
        justifyContent: 'center',
        paddingVertical: space.xs,
        paddingHorizontal: space.sm,
        marginVertical: 2,
        borderRadius: radius.md,
        opacity: canOpen ? 1 : 0.6,
        backgroundColor: state === 'current' ? colors.surfaceMuted : 'transparent',
      }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
        <View style={{ width: 20, alignItems: 'center' }} accessibilityElementsHidden importantForAccessibility="no">
          {state === 'done' ? <Ionicons name="checkmark-circle" size={16} color={colors.accentDark} /> : null}
          {state === 'current' ? <Ionicons name="ellipse" size={10} color={colors.ink} /> : null}
        </View>
        <AppText variant="body" color={state === 'current' ? 'ink' : 'text'} style={{ flex: 1, marginLeft: space.xs, fontWeight: state === 'current' ? '600' : '400' }}>
          {item.title}
        </AppText>
        {marked ? <Ionicons name="bookmark" size={16} color={colors.accentDark} style={{ marginLeft: space.xs }} /> : null}
        {item.page ? <AppText variant="label" color="accentText" style={{ marginLeft: space.sm, minWidth: 36, textAlign: 'right' }}>{item.page}</AppText> : null}
      </View>
    </PressableScale>
  );
}
