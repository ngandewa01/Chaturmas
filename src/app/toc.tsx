import React from 'react';
import { IndexScreen } from '@/screens/IndexScreen';
import { BOOK_MANIFEST } from '@/content/pageManifest';
import { chooseIndex } from '@/content/activeIndex';

const INDEX = chooseIndex(BOOK_MANIFEST, process.env.EXPO_PUBLIC_INDEX_FIXTURE);

/** अनुक्रमणिका: the book's printed index as its own screen (not a reader page). */
export default function TocScreen() {
  return <IndexScreen manifest={BOOK_MANIFEST} items={INDEX.items} fixture={INDEX.fixture} />;
}
