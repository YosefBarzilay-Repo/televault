import { BookmarkPlus, LibraryBig, RefreshCw, Search, Settings, Sparkles, Vault, X } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import {
  bookmarkSearch,
  bookmarkVideo,
  getBookmarks,
  getGroups,
  getScanStatus,
  getVideos,
  logout,
  removeBookmark,
  searchLiveVideos,
  shutdownApp,
} from "../api/client";
import { clearCredentials } from "../api/storage";
import GroupManager from "../components/GroupManager";
import MyLibraryPanel from "../components/MyLibraryPanel";
import SearchBar from "../components/SearchBar";
import SkeletonGrid from "../components/Skeleton";
import VideoCard from "../components/VideoCard";
import VideoPlayer from "../components/VideoPlayer";
import type { Bookmark, ScanStatus, Video } from "../types";

type Props = {
  onLoggedOut: () => void;
};

type DubFilter = "all" | "dubbed" | "plain";
type SearchSource = "library" | "local" | "live";

const PAGE_SIZE = 12;
const emptyStatus: ScanStatus = { running: false, total_groups: 0, scanned_messages: 0, videos_found: 0 };

export default function Library({ onLoggedOut }: Props) {
  const [videos, setVideos] = useState<Video[]>([]);
  const [query, setQuery] = useState("");
  const [dubFilter, setDubFilter] = useState<DubFilter>("all");
  const [searchSource, setSearchSource] = useState<SearchSource>("library");
  const [loading, setLoading] = useState(true);
  const [managerOpen, setManagerOpen] = useState(false);
  const [libraryOpen, setLibraryOpen] = useState(false);
  const [selectedVideo, setSelectedVideo] = useState<Video | null>(null);
  const [scanStatus, setScanStatus] = useState<ScanStatus>(emptyStatus);
  const [liveGroupIds, setLiveGroupIds] = useState<number[]>([]);
  const [liveModeHint, setLiveModeHint] = useState<string | null>(null);
  const [bookmarks, setBookmarks] = useState<Bookmark[]>([]);
  const [hasMore, setHasMore] = useState(false);
  const [shuttingDown, setShuttingDown] = useState(false);
  const prevRunning = useRef(false);

  const queryRef = useRef(query);
  const dubFilterRef = useRef<DubFilter>(dubFilter);
  const searchSourceRef = useRef<SearchSource>(searchSource);
  const liveGroupIdsRef = useRef(liveGroupIds);
  const loadPageRef = useRef<((replace: boolean, offset?: number) => Promise<void>) | null>(null);

  useEffect(() => {
    queryRef.current = query;
  }, [query]);

  useEffect(() => {
    dubFilterRef.current = dubFilter;
  }, [dubFilter]);

  useEffect(() => {
    searchSourceRef.current = searchSource;
  }, [searchSource]);

  useEffect(() => {
    liveGroupIdsRef.current = liveGroupIds;
  }, [liveGroupIds]);

  useEffect(() => {
    if (libraryOpen || managerOpen) {
      window.scrollTo({ top: 0, left: 0, behavior: "auto" });
    }
  }, [libraryOpen, managerOpen]);

  const refreshLiveGroups = useCallback(async () => {
    const groups = await getGroups();
    const selectedIds = groups.filter((group) => group.selected).map((group) => group.id);
    setLiveGroupIds(selectedIds);
    return selectedIds;
  }, []);

  const refreshBookmarks = useCallback(async () => {
    setBookmarks(await getBookmarks());
  }, []);

  const loadPage = useCallback(
    async (replace: boolean, offset = 0) => {
      const q = queryRef.current.trim();
      const filter = dubFilterRef.current;
      const dubbed = filter === "all" ? null : filter === "dubbed";
      const currentSource = replace ? "library" : searchSourceRef.current;

      setLoading(true);
      try {
        if (!q) {
          const local = await getVideos(undefined, dubbed, PAGE_SIZE, offset);
          setSearchSource("library");
          setVideos((current) => (replace ? local : [...current, ...local]));
          setHasMore(local.length === PAGE_SIZE);
          setLiveModeHint(null);
          return;
        }

        if (currentSource === "live") {
          const groups = liveGroupIdsRef.current.length ? liveGroupIdsRef.current : await refreshLiveGroups();
          const live = await searchLiveVideos(q, groups, PAGE_SIZE, offset);
          setSearchSource("live");
          setVideos((current) => (replace ? live : [...current, ...live]));
          setHasMore(live.length === PAGE_SIZE);
          setLiveModeHint("תוצאות מחיפוש ב-Live");
          return;
        }

        if (currentSource === "local" && !replace) {
          const local = await getVideos(q, dubbed, PAGE_SIZE, offset);
          setSearchSource("local");
          setVideos((current) => [...current, ...local]);
          setHasMore(local.length === PAGE_SIZE);
          setLiveModeHint(null);
          return;
        }

        const local = await getVideos(q, dubbed, PAGE_SIZE, offset);
        if (local.length) {
          setSearchSource("local");
          setVideos((current) => (replace ? local : [...current, ...local]));
          setHasMore(local.length === PAGE_SIZE);
          setLiveModeHint(null);
          return;
        }

        const groups = liveGroupIdsRef.current.length ? liveGroupIdsRef.current : await refreshLiveGroups();
        if (!groups.length) {
          setSearchSource("library");
          setVideos([]);
          setHasMore(false);
          setLiveModeHint("בחרו קבוצות בהגדרות כדי לחפש ב-Telegram.");
          return;
        }

        const live = await searchLiveVideos(q, groups, PAGE_SIZE, offset);
        setSearchSource("live");
        setVideos((current) => (replace ? live : [...current, ...live]));
        setHasMore(live.length === PAGE_SIZE);
        setLiveModeHint("תוצאות מחיפוש ב-Live");
      } finally {
        setLoading(false);
      }
    },
    [refreshLiveGroups]
  );

  useEffect(() => {
    loadPageRef.current = loadPage;
  }, [loadPage]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadPage(true, 0);
    }, 220);
    return () => window.clearTimeout(timer);
  }, [query, dubFilter, loadPage]);

  useEffect(() => {
    void refreshBookmarks();
  }, [refreshBookmarks]);

  useEffect(() => {
    if (liveGroupIds.length || searchSource !== "live") return;
    void refreshLiveGroups();
  }, [liveGroupIds.length, refreshLiveGroups, searchSource]);

  useEffect(() => {
    let cancelled = false;
    getScanStatus()
      .then((next) => {
        if (!cancelled) {
          prevRunning.current = next.running;
          setScanStatus(next);
        }
      })
      .catch(() => {
        // Keep the default idle state if the status endpoint is briefly unavailable.
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!scanStatus.running) return;

    let cancelled = false;
    const refresh = async () => {
      try {
        const next = await getScanStatus();
        if (cancelled) return;
        const wasRunning = prevRunning.current;
        prevRunning.current = next.running;
        setScanStatus(next);
        if (next.running && searchSourceRef.current === "library") {
          await loadPageRef.current?.(true, 0);
        }
        if (wasRunning && !next.running && searchSourceRef.current === "library") {
          await loadPageRef.current?.(true, 0);
        }
      } catch {
        // Keep current UI state if the status endpoint is briefly unavailable.
      }
    };

    refresh();
    const timer = window.setInterval(refresh, 3000);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [scanStatus.running]);

  async function handleLogout() {
    await logout();
    clearCredentials();
    onLoggedOut();
  }

  async function handleBookmarkSearch() {
    const q = query.trim();
    if (!q) return;
    const existing = bookmarks.find((bookmark) => bookmark.kind === "search" && bookmark.query === q);
    if (existing) {
      await removeBookmark(existing.id);
    } else {
      await bookmarkSearch(q);
    }
    await refreshBookmarks();
  }

  async function handleBookmarkVideo(video: Video) {
    const existing = bookmarks.find((bookmark) => bookmark.kind === "video" && bookmark.video_url === video.url);
    if (existing) {
      await removeBookmark(existing.id);
    } else {
      await bookmarkVideo(video);
    }
    await refreshBookmarks();
  }

  async function handleRemoveBookmark(bookmarkId: number) {
    await removeBookmark(bookmarkId);
    await refreshBookmarks();
  }

  function openBookmarkSearch(search: string) {
    setQuery(search);
    setLibraryOpen(false);
  }

  function openBookmarkVideo(video: Video) {
    setSelectedVideo(video);
    setLibraryOpen(false);
  }

  const currentSearchBookmarked = useMemo(() => {
    const q = query.trim();
    return !!q && bookmarks.some((bookmark) => bookmark.kind === "search" && bookmark.query === q);
  }, [bookmarks, query]);

  const videoBookmarkedSet = useMemo(
    () => new Set(bookmarks.filter((bookmark) => bookmark.kind === "video").map((bookmark) => bookmark.video_url)),
    [bookmarks]
  );

  useEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: "auto" });
    document.documentElement.scrollTop = 0;
    document.body.scrollTop = 0;
  }, []);

  async function handleShutdown() {
    setShuttingDown(true);
    try {
      await shutdownApp();
    } finally {
      window.close();
    }
  }

  return (
    <main className="relative flex h-screen w-screen flex-col overflow-y-auto bg-vault-cream text-vault-text">
      <div className="film-grain" />
      <header className="sticky top-0 z-30 border-b border-vault-border bg-vault-cream/92 backdrop-blur">
        <div className="flex flex-col gap-4 px-4 py-4 sm:px-6 xl:flex-row xl:items-center xl:justify-between xl:px-8">
          <div className="flex items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="grid h-12 w-12 place-items-center rounded-full bg-vault-coral text-white shadow-[0_10px_24px_rgba(255,127,106,0.22)]">
                <Vault className="h-5 w-5" />
              </div>
              <div>
                <h1 className="font-display text-3xl font-black leading-none">טלווולט</h1>
                <p className="text-sm text-vault-muted">{videos.length} סרטים</p>
              </div>
            </div>
            <div className="flex gap-2 xl:hidden">
              <button title="הספריה שלי" onClick={() => setLibraryOpen(true)} className="icon-button">
                <LibraryBig className="h-5 w-5" />
              </button>
              <button title="הגדרות הורה" onClick={() => setManagerOpen(true)} className="icon-button">
                <Settings className="h-5 w-5" />
              </button>
            </div>
          </div>

          <div className="flex min-w-0 flex-1 flex-wrap items-center gap-3 xl:justify-end">
            <SearchBar value={query} onChange={setQuery} />
            <button
              type="button"
              title="שמור חיפוש"
              onClick={handleBookmarkSearch}
              disabled={!query.trim()}
              className={`icon-button ${currentSearchBookmarked ? "bg-vault-coral text-white" : ""}`}
            >
              <BookmarkPlus className="h-5 w-5" />
            </button>
            <button type="button" title="הספריה שלי" onClick={() => setLibraryOpen(true)} className="icon-button hidden xl:grid">
              <LibraryBig className="h-5 w-5" />
            </button>
            <button type="button" title="הגדרות הורה" onClick={() => setManagerOpen(true)} className="icon-button hidden xl:grid">
              <Settings className="h-5 w-5" />
            </button>
            <button type="button" title="סגירת האפליקציה" onClick={handleShutdown} disabled={shuttingDown} className="icon-button hidden xl:grid">
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>
      </header>

      {scanStatus.running ? (
        <div className="border-b border-vault-teal/20 bg-vault-teal/12 px-4 py-3 text-sm text-vault-text sm:px-6 xl:px-8">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-full border border-vault-teal/20 bg-white/80 px-4 py-2 shadow-sm">
            <span className="inline-flex items-center gap-2">
              <RefreshCw className="h-4 w-4 animate-spin" />
              {scanStatus.current_group ? `סורקים את ${scanStatus.current_group}` : "סורקים"}
              {scanStatus.videos_found ? `, נוספו ${scanStatus.videos_found} סרטים` : ""}
            </span>
            <span className="text-xs text-vault-muted">{scanStatus.scanned_messages} הודעות נסרקו</span>
          </div>
        </div>
      ) : null}

      {query.trim() && liveModeHint ? (
        <div className="border-b border-vault-amber/25 bg-vault-amber/15 px-4 py-3 text-sm text-vault-text sm:px-6 xl:px-8">
          <div className="flex items-center gap-2 rounded-full border border-vault-amber/25 bg-white/80 px-4 py-2 shadow-sm">
            <Sparkles className="h-4 w-4 text-vault-coral" />
            {liveModeHint}
          </div>
        </div>
      ) : null}

      <section className="min-h-0 flex-1 px-4 py-5 sm:px-6 xl:px-8">
        {loading ? (
          <SkeletonGrid />
        ) : videos.length ? (
          <>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5">
              {videos.map((video, index) => (
                <VideoCard
                  key={`${video.id}-${video.url}`}
                  video={video}
                  index={index}
                  bookmarked={videoBookmarkedSet.has(video.url)}
                  onBookmark={handleBookmarkVideo}
                  onPlay={openBookmarkVideo}
                />
              ))}
            </div>
            {hasMore ? (
              <div className="mt-6 flex justify-center">
                <button
                  type="button"
                  onClick={() => {
                    const load = loadPageRef.current;
                    if (load) void load(false, videos.length);
                  }}
                  className="primary-button"
                >
                  <RefreshCw className="h-4 w-4" />
                  תוצאות נוספות
                </button>
              </div>
            ) : null}
          </>
        ) : query ? (
          <EmptyState title="אין תוצאות" body="אין סרטים מתאימים לחיפוש הנוכחי." onOpenManager={() => setManagerOpen(true)} />
        ) : (
          <div className="min-h-[55vh]" aria-hidden="true" />
        )}
      </section>

      <div className="fixed bottom-4 right-4 z-20 flex gap-2 xl:hidden">
        <button title="סגירת האפליקציה" onClick={handleShutdown} disabled={shuttingDown} className="icon-button">
          <X className="h-5 w-5" />
        </button>
        <button title="הספריה שלי" onClick={() => setLibraryOpen(true)} className="icon-button">
          <LibraryBig className="h-5 w-5" />
        </button>
      </div>

      <GroupManager
        open={managerOpen}
        onClose={() => setManagerOpen(false)}
        onVideosChanged={() => {
          void loadPage(true, 0);
          void refreshLiveGroups();
        }}
        status={scanStatus}
        onStatusChange={setScanStatus}
        onLogout={handleLogout}
        onSelectionChange={(groupIds) => {
          setLiveGroupIds(groupIds);
          if (searchSourceRef.current === "live") {
            void loadPage(true, 0);
          }
        }}
      />

      <MyLibraryPanel
        open={libraryOpen}
        bookmarks={bookmarks}
        onClose={() => setLibraryOpen(false)}
        onOpenSearch={openBookmarkSearch}
        onOpenVideo={openBookmarkVideo}
        onDeleteBookmark={handleRemoveBookmark}
      />

      <VideoPlayer video={selectedVideo} onClose={() => setSelectedVideo(null)} />
    </main>
  );
}

function EmptyState({ title, body, onOpenManager }: { title: string; body: string; onOpenManager: () => void }) {
  return (
    <div className="grid min-h-[55vh] place-items-center">
      <div className="max-w-md rounded-[28px] border border-vault-border bg-vault-panel p-8 text-center shadow-[0_18px_50px_rgba(80,60,30,0.08)]">
        <div className="mx-auto mb-5 grid h-16 w-16 place-items-center rounded-full bg-vault-amber text-vault-black">
          <Search className="h-6 w-6" />
        </div>
        <h2 className="text-2xl font-bold">{title}</h2>
        <p className="mt-2 text-sm leading-6 text-vault-muted">{body}</p>
        <button onClick={onOpenManager} className="primary-button mt-6">
          <Settings className="h-4 w-4" />
          הגדרות הורה
        </button>
      </div>
    </div>
  );
}
