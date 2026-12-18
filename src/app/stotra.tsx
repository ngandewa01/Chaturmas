import React from 'react';
import { PlaceholderListScreen } from '@/screens/PlaceholderListScreen';
import { ContentsListScreen } from '@/screens/ContentsListScreen';
import { BOOK_MANIFEST } from '@/content/pageManifest';
import { contentsItems } from '@/content/contents';

const ITEMS = contentsItems(BOOK_MANIFEST);

/**
 * स्तोत्रे व आरत्या: the list comes from the book's printed contents (a preview build with the real files). With only the
 * artificial test pages there is no contents, so the section stays empty.
 */
export default function StotraScreen() {
  if (ITEMS.length > 0) {
    return <ContentsListScreen title="स्तोत्रे व आरत्या" items={ITEMS} note="पुस्तकाच्या अनुक्रमणिकेनुसार. ज्या स्तोत्रांची पाने अजून जोडलेली नाहीत ती फिकट दिसतात." />;
  }
  return <PlaceholderListScreen title="स्तोत्रे व आरत्या" items={[]} emptyTitle="विभाग लवकरच" icon="musical-notes-outline" />;
}
