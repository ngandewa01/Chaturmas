import React from 'react';
import { PlaceholderListScreen } from '@/screens/PlaceholderListScreen';

/**
 * सण व उत्सव / दिनदर्शिका. No dates are shown: festival dates must be checked
 * against the book and a verified almanac before they are published.
 */
export default function FestivalScreen() {
  return (
    <PlaceholderListScreen
      title="सण व उत्सव"
      items={[]}
      emptyTitle="दिनदर्शिका लवकरच"
      emptyMessage="सणांच्या तारखा पुस्तक आणि पंचांगाशी पडताळून जोडल्या जातील."
      icon="calendar-outline"
    />
  );
}
