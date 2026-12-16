/**
 * Placeholder content for M2. Nothing here is book text or a religious teaching.
 * Real content comes from the licensed book in M4 and must be checked against the
 * physical book. Labels are UI copy only.
 */

export const PLACEHOLDER_NOTE = 'मजकूर लवकरच — परवानगीनंतर जोडला जाईल';

export interface ModuleItem {
  id: string;
  title: string;
  subtitle: string;
  icon: 'book-outline' | 'flower-outline' | 'musical-notes-outline' | 'calendar-outline' | 'hand-left-outline' | 'library-outline' | 'today-outline' | 'heart-outline';
  route: string;
}

export const MAIN_MODULES: ModuleItem[] = [
  { id: 'granth', title: 'ग्रंथ वाचन', subtitle: 'पूर्ण ग्रंथ', icon: 'book-outline', route: '/library' },
  { id: 'vrat', title: 'व्रते व उपासना', subtitle: 'व्रत आणि उपासना', icon: 'flower-outline', route: '/vrat' },
  { id: 'stotra', title: 'स्तोत्रे व आरत्या', subtitle: 'स्तोत्रे आणि आरत्या', icon: 'musical-notes-outline', route: '/stotra' },
  { id: 'festival', title: 'सण व उत्सव', subtitle: 'दिनदर्शिका', icon: 'calendar-outline', route: '/festival' },
  { id: 'puja', title: 'पूजा विधी', subtitle: 'पूजेच्या पायऱ्या', icon: 'hand-left-outline', route: '/puja-vidhi' },
  { id: 'katha', title: 'धार्मिक कहाण्या', subtitle: 'कहाण्या', icon: 'library-outline', route: '/module?title=धार्मिक%20कहाण्या' },
  { id: 'dinvishesh', title: 'दिनविशेष', subtitle: 'आजचा दिवस', icon: 'today-outline', route: '/module?title=दिनविशेष' },
  { id: 'favourites', title: 'माझे आवडते', subtitle: 'खुणा आणि आवडी', icon: 'heart-outline', route: '/bookmarks' },
];

export interface LibraryEntry {
  id: string;
  title: string;
  subtitle: string;
  pages: number;
  progress: number; // 0..1
}

export const LIBRARY_ENTRIES: LibraryEntry[] = [
  { id: 'main', title: 'संपूर्ण चातुर्मास', subtitle: 'मुख्य ग्रंथ', pages: 0, progress: 0.0 },
];

export const CONTINUE_READING = {
  title: 'संपूर्ण चातुर्मास',
  section: 'विभाग — लवकरच',
  progress: 0.0,
};

export const TODAYS_DEVOTION = {
  title: 'आजची भक्ती',
  body: 'आजचा संकल्प नोंदवा आणि मन शांत करा. सविस्तर मजकूर पुस्तकातून जोडला जाईल.',
};

export const SEARCH_SUGGESTIONS = ['व्रत', 'आरती', 'स्तोत्र', 'पूजा', 'सण'];
