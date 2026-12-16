import React from 'react';
import { useLocalSearchParams } from 'expo-router';
import { PlaceholderListScreen } from '@/screens/PlaceholderListScreen';

/** Generic section for modules that have no dedicated screen yet (for example धार्मिक कहाण्या, दिनविशेष). */
export default function ModuleScreen() {
  const { title } = useLocalSearchParams<{ title?: string }>();
  return (
    <PlaceholderListScreen
      title={title ?? 'विभाग'}
      items={[]}
      emptyTitle="विभाग लवकरच"
      icon="library-outline"
    />
  );
}
