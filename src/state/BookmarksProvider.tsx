import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { AppState } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { BOOK_MANIFEST } from '@/content/pageManifest';
import { ReaderRepo } from '@/persistence/readerStore';

export const BOOK_TITLE = 'संपूर्ण चातुर्मास';

export interface Bookmark {
  id: string; // the stable page id from the content manifest, e.g. "main.p001"
  title: string;
  route: string;
}

interface BookmarksValue {
  bookmarks: Bookmark[];
  /** Bookmarks whose page a later revision split or removed: stored, not shown as pages. */
  unresolvedCount: number;
  ready: boolean;
  isBookmarked: (id: string) => boolean;
  toggle: (bookmark: Bookmark) => void;
  /** Page index to open the reader on (first page when nothing valid is saved). */
  initialPage: () => number;
  /** The saved reading position as a stable page id; null when the reader has not saved one. Read it when needed (it is not state). */
  savedPage: () => string | null;
  savePosition: (pageId: string) => void;
  flush: () => void;
}

const BookmarksContext = createContext<BookmarksValue | null>(null);

let appRepo: ReaderRepo | null = null;
const defaultRepo = () => (appRepo ??= new ReaderRepo(AsyncStorage, BOOK_MANIFEST, 'main'));

/**
 * Bookmarks and the reading position, saved on the device (see persistence/readerStore.ts). The state is empty
 * until the saved data has loaded, which is quick; a bookmark tap before that is ignored.
 */
export function BookmarksProvider({ children, repo: given }: { children: React.ReactNode; repo?: ReaderRepo }) {
  const [repo] = useState(() => given ?? defaultRepo());
  const [tick, setTick] = useState(0);

  useEffect(() => {
    const unsubscribe = repo.subscribe(() => setTick((t) => t + 1));
    if (!repo.isLoaded()) void repo.load();
    // Save the latest position when the app leaves the foreground.
    const sub = AppState.addEventListener('change', (s) => {
      if (s !== 'active') void repo.flush();
    });
    return () => {
      unsubscribe();
      sub.remove();
      void repo.flush();
    };
  }, [repo]);

  const ready = repo.isLoaded();
  const bookmarks = useMemo<Bookmark[]>(
    () => {
      void tick;
      return repo.bookmarks().flatMap((b) => {
        const i = BOOK_MANIFEST.pages.findIndex((p) => p.id === b.pageId);
        return i < 0 ? [] : [{ id: b.pageId as string, title: `${BOOK_TITLE} · पान ${i + 1}`, route: '/reader' }];
      });
    },
    [repo, tick],
  );
  const unresolvedCount = useMemo(() => {
    void tick;
    return repo.unresolved().length;
  }, [repo, tick]);

  const isBookmarked = useCallback((id: string) => bookmarks.some((b) => b.id === id), [bookmarks]);
  const toggle = useCallback((bookmark: Bookmark) => void repo.toggleBookmark(bookmark.id), [repo]);
  const initialPage = useCallback(() => repo.initialPage(), [repo]);
  const savedPage = useCallback(() => repo.positionPageId(), [repo]);
  const savePosition = useCallback((id: string) => repo.setPosition(id), [repo]);
  const flush = useCallback(() => void repo.flush(), [repo]);

  const value = useMemo(
    () => ({ bookmarks, unresolvedCount, ready, isBookmarked, toggle, initialPage, savedPage, savePosition, flush }),
    [bookmarks, unresolvedCount, ready, isBookmarked, toggle, initialPage, savedPage, savePosition, flush],
  );
  return <BookmarksContext.Provider value={value}>{children}</BookmarksContext.Provider>;
}

export function useBookmarks(): BookmarksValue {
  const ctx = useContext(BookmarksContext);
  if (!ctx) throw new Error('useBookmarks must be used inside BookmarksProvider');
  return ctx;
}
