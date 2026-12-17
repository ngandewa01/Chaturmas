import React, { createContext, useCallback, useContext, useMemo, useState } from 'react';

export interface Bookmark {
  id: string; // the stable page id from the content manifest, e.g. "main.p001"
  title: string;
  route: string;
}

interface BookmarksValue {
  bookmarks: Bookmark[];
  isBookmarked: (id: string) => boolean;
  toggle: (bookmark: Bookmark) => void;
}

const BookmarksContext = createContext<BookmarksValue | null>(null);

/** In-memory bookmarks for M2. Local database persistence arrives in M5. */
export function BookmarksProvider({ children }: { children: React.ReactNode }) {
  const [bookmarks, setBookmarks] = useState<Bookmark[]>([]);

  const isBookmarked = useCallback((id: string) => bookmarks.some((b) => b.id === id), [bookmarks]);

  const toggle = useCallback((bookmark: Bookmark) => {
    setBookmarks((current) =>
      current.some((b) => b.id === bookmark.id)
        ? current.filter((b) => b.id !== bookmark.id)
        : [bookmark, ...current],
    );
  }, []);

  const value = useMemo(() => ({ bookmarks, isBookmarked, toggle }), [bookmarks, isBookmarked, toggle]);
  return <BookmarksContext.Provider value={value}>{children}</BookmarksContext.Provider>;
}

export function useBookmarks(): BookmarksValue {
  const ctx = useContext(BookmarksContext);
  if (!ctx) throw new Error('useBookmarks must be used inside BookmarksProvider');
  return ctx;
}
