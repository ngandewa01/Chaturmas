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
  // While searching, every part with a result is open; a part the reader closes then is remembered only until the text changes,
  // so clearing the search brings back exactly the sections that were open before.
  const [searchClosed, setSearchClosed] = useState<ReadonlySet<string>>(new Set());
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
  const isOpen = (id: string) => (searching ? !searchClosed.has(id) : (toggled[id] ?? opened.has(id)));
  const onToggle = (id: string) => {
    if (searching) setSearchClosed((c) => (c.has(id) ? new Set([...c].filter((x) => x !== id)) : new Set(c).add(id)));
    else setToggled((t) => ({ ...t, [id]: !isOpen(id) }));
  };
  const onSearch = (text: string) => {
    setQuery(text);
    setSearchClosed(new Set());
  };

  const pageLabel = (pageId: string) => manifest.pages.find((p) => p.id === pageId)?.label;
  const total = leavesOf(items).length;

  return (
    <ScreenContainer>
      <AppHeader title="अनुक्रमणिका" subtitle={BOOK_TITLE} onBack={() => router.back()} backLabel="मागे जा" />
      <ScrollView contentContainerStyle={{ paddingHorizontal: space.md, paddingTop: space.xs, paddingBottom: space.xxl }} keyboardShouldPersistTaps="handled">
        {fixture ? (
          <View testID="index-fixture-banner" accessible accessibilityRole="alert" style={{ borderWidth: 1, borderColor: colors.accentDark, borderRadius: radius.md, padding: space.xs, marginBottom: space.xs }}>
            <AppText variant="label" color="accentText" align="center">{FIXTURE_NOTE}</AppText>
          </View>
        ) : manifest.unreleased ? (
          <AppText variant="caption" color="textSecondary" align="center" testID="index-preview-label" style={{ marginBottom: space.xs }}>
            पूर्वावलोकन · पुस्तकाशी पडताळणी बाकी
          </AppText>
        ) : null}

        {status.current || current ? <ContinueCard manifest={manifest} item={status.current} pageId={current} pageLabel={current ? pageLabel(current) : undefined} /> : null}

        <View style={{ flexDirection: 'row', alignItems: 'center', minHeight: 48, borderRadius: radius.pill, borderWidth: 1, borderColor: colors.accent, backgroundColor: colors.surfaceMuted, paddingHorizontal: space.md, marginTop: current ? space.sm : 0 }}>
          <Ionicons name="search-outline" size={20} color={colors.ink} accessibilityElementsHidden importantForAccessibility="no" />
          <TextInput
            testID="index-search"
            value={query}
            onChangeText={onSearch}
            placeholder="शीर्षक शोधा"
            placeholderTextColor={colors.textSecondary}
            accessibilityLabel="अनुक्रमणिकेत शीर्षक शोधा"
            returnKeyType="search"
            autoCorrect={false}
            style={{ flex: 1, marginLeft: space.sm, color: colors.text, fontFamily: 'NotoSansDevanagari_400Regular', fontSize: 16, paddingVertical: space.xs }}
          />
          {searching ? (
            <PressableScale testID="index-search-clear" onPress={() => onSearch('')} accessibilityRole="button" accessibilityLabel="शोध पुसा" style={{ minWidth: 48, minHeight: 48, alignItems: 'center', justifyContent: 'center', marginRight: -space.sm }}>
              <Ionicons name="close-circle" size={20} color={colors.textSecondary} />
            </PressableScale>
          ) : null}
        </View>
        <AppText variant="caption" color="textSecondary" testID="index-count" accessibilityLiveRegion="polite" style={{ marginTop: space.xxs, marginBottom: space.xxs }}>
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
              <Node item={item} depth={0} status={status} isOpen={isOpen} onToggle={onToggle} />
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
    <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ flexDirection: 'row', alignItems: 'center', marginVertical: space.sm }}>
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

/** Rows are about 40 px tall; `hitSlop` extends the touch area to the 48 px minimum. The whole row is the touch target. */
const ROW_MIN = 40;
const SLOP = { top: 4, bottom: 4 };

function Node({ item, depth, status, isOpen, onToggle }: NodeProps) {
  const { space, colors, radius } = useAppTheme();

  if (item.children) {
    // A part or section: a tinted band with a chevron and a bold heading, so it reads as something that opens, not something that navigates.
    const open = isOpen(item.id);
    const progress = status.progress.get(item.id);
    const count = leavesOf(item.children).length;
    const marked = status.bookmarked.has(item.id);
    return (
      <View>
        <PressableScale
          testID={`index-group-${item.id}`}
          onPress={() => onToggle(item.id)}
          hitSlop={SLOP}
          accessibilityRole="button"
          accessibilityState={{ expanded: open }}
          accessibilityLabel={`${item.title}, ${count} नोंदी${marked ? ', खूण केलेली पाने आहेत' : ''}`}
          accessibilityHint={open ? 'बंद करण्यासाठी दोनदा टॅप करा' : 'उघडण्यासाठी दोनदा टॅप करा'}
          style={{ minHeight: 44, justifyContent: 'center', paddingVertical: space.xxs, paddingHorizontal: space.sm, marginTop: space.xxs, borderRadius: radius.md, backgroundColor: colors.surfaceMuted }}
        >
          <View style={{ flexDirection: 'row', alignItems: 'flex-start' }}>
            <Ionicons name={open ? 'chevron-down' : 'chevron-forward'} size={20} color={colors.ink} style={{ marginTop: 8 }} />
            <AppText variant={depth === 0 ? 'title' : 'heading'} color="ink" style={{ flex: 1, flexShrink: 1, marginLeft: space.xs, ...(depth === 0 ? { fontSize: 20, lineHeight: 32 } : {}) }}>
              {item.title}
            </AppText>
            {marked ? <Ionicons name="bookmark" size={16} color={colors.accentDark} style={{ marginLeft: space.xs, marginTop: 8 }} /> : null}
            <AppText variant="caption" color="textSecondary" style={{ marginLeft: space.xs, marginTop: 4, flexShrink: 0 }}>{count}</AppText>
          </View>
          {progress !== undefined ? (
            <View style={{ marginLeft: 28, marginTop: 2 }}>
              <ReadingProgress compact value={progress} label={`${item.title}: वाचन प्रगती`} />
            </View>
          ) : null}
        </PressableScale>
        {open ? (
          <Reveal style={{ paddingLeft: space.sm }}>
            {item.children.map((c) => (
              <Node key={c.id} item={c} depth={depth + 1} status={status} isOpen={isOpen} onToggle={onToggle} />
            ))}
          </Reveal>
        ) : null}
      </View>
    );
  }

  // An entry: no chevron, a hairline under it, the printed page on the right. Pending entries are muted in colour (not faded),
  // so their text keeps its contrast.
  const state = status.state.get(item.id) ?? 'pending';
  const canOpen = state !== 'pending' && item.pageId !== undefined;
  const marked = status.bookmarked.has(item.id);
  const hint = STATE_LABEL[state];
  const tone = canOpen ? (state === 'current' ? 'ink' : 'text') : 'textSecondary';
  return (
    <PressableScale
      testID={`index-entry-${item.id}`}
      disabled={!canOpen}
      onPress={() => item.pageId && openPage(item.pageId)}
      hitSlop={SLOP}
      accessibilityRole={canOpen ? 'link' : 'text'}
      accessibilityState={{ disabled: !canOpen, selected: state === 'current' }}
      accessibilityLabel={[item.title, item.page ? `पान ${item.page}` : null, marked ? 'खूण केली आहे' : null, hint || null].filter(Boolean).join(', ')}
      style={{
        minHeight: ROW_MIN,
        justifyContent: 'center',
        paddingVertical: space.xxs,
        paddingHorizontal: space.sm,
        borderBottomWidth: 1,
        borderBottomColor: colors.border,
        backgroundColor: state === 'current' ? colors.surfaceMuted : 'transparent',
      }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'flex-start' }}>
        <View style={{ width: 16, alignItems: 'center', marginTop: 9 }} accessibilityElementsHidden importantForAccessibility="no">
          {state === 'done' ? <Ionicons name="checkmark-circle" size={14} color={colors.accentDark} /> : null}
          {state === 'current' ? <Ionicons name="ellipse" size={9} color={colors.ink} /> : null}
        </View>
        <AppText variant="body" color={tone} style={{ flex: 1, flexShrink: 1, marginLeft: space.xxs, fontSize: 15, lineHeight: 26, ...(state === 'current' ? { fontWeight: '600' } : {}) }}>
          {item.title}
        </AppText>
        {marked ? <Ionicons name="bookmark" size={16} color={colors.accentDark} style={{ marginLeft: space.xs, marginTop: 5 }} /> : null}
        {item.page ? (
          <AppText variant="label" color={canOpen ? 'accentText' : 'textSecondary'} style={{ marginLeft: space.sm, minWidth: 36, flexShrink: 0, textAlign: 'right', lineHeight: 26 }}>
            {item.page}
          </AppText>
        ) : null}
      </View>
    </PressableScale>
  );
}
