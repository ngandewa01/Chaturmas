import React from 'react';
import { Tabs, usePathname, router } from 'expo-router';
import { BottomNavigation, NavItem } from '@/components/BottomNavigation';
import { useAppTheme } from '@/theme/ThemeProvider';

const TABS: Omit<NavItem, 'selected' | 'onPress'>[] = [
  { key: 'home', label: 'मुख्य', icon: 'home-outline', iconActive: 'home' },
  { key: 'library', label: 'ग्रंथ', icon: 'book-outline', iconActive: 'book' },
  { key: 'search', label: 'शोध', icon: 'search-outline', iconActive: 'search' },
  { key: 'bookmarks', label: 'खुणा', icon: 'bookmark-outline', iconActive: 'bookmark' },
  { key: 'profile', label: 'मी', icon: 'person-outline', iconActive: 'person' },
];

/**
 * Five-tab shell. Back from a non-home tab returns to home first (see M2 navigation design).
 */
export default function TabsLayout() {
  const { colors } = useAppTheme();
  return (
    <Tabs
      screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: colors.background } }}
      tabBar={() => <TabBar />}
    >
      <Tabs.Screen name="home" />
      <Tabs.Screen name="library" />
      <Tabs.Screen name="search" />
      <Tabs.Screen name="bookmarks" />
      <Tabs.Screen name="profile" />
    </Tabs>
  );
}

function TabBar() {
  const pathname = usePathname();
  const items: NavItem[] = TABS.map((t) => {
    const path = `/${t.key}`;
    const selected = pathname === path || pathname.startsWith(`${path}/`);
    return { ...t, selected, onPress: () => router.navigate(path as '/home') };
  });
  return <BottomNavigation items={items} />;
}
