import { useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { Bookmark, LibraryBig, Play, Search, Trash2, X } from "lucide-react";

import { API_BASE_URL } from "../api/client";
import type { Bookmark as SavedBookmark, Video } from "../types";

function absoluteMediaUrl(url?: string | null) {
  if (!url) return null;
  if (url.startsWith("/")) return `${API_BASE_URL}${url}`;
  return url;
}

function formatDuration(seconds?: number | null) {
  if (seconds === null || seconds === undefined || Number.isNaN(seconds)) return "--:--";
  const total = Math.max(0, Math.floor(seconds));
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const secs = total % 60;
  if (hours > 0) return `${hours}:${String(minutes).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
  return `${minutes}:${String(secs).padStart(2, "0")}`;
}

function toVideo(bookmark: SavedBookmark): Video {
  return {
    id: bookmark.id,
    url: bookmark.video_url || bookmark.query || "",
    playback_url: bookmark.playback_url,
    thumbnail_url: bookmark.thumbnail_url,
    duration_seconds: bookmark.duration_seconds,
    message_id: bookmark.message_id,
    is_dubbed: bookmark.is_dubbed,
    title: bookmark.title || bookmark.query || "ללא שם",
    thumbnail: bookmark.thumbnail,
    platform: (bookmark.platform as Video["platform"]) || "other",
    group_id: bookmark.group_id || 0,
    group_name: bookmark.group_name || "",
    sender_name: null,
    date_sent: null,
    created_at: bookmark.created_at,
  };
}

type Props = {
  open: boolean;
  bookmarks: SavedBookmark[];
  onClose: () => void;
  onOpenSearch: (query: string) => void;
  onOpenVideo: (video: Video) => void;
  onDeleteBookmark: (bookmarkId: number) => void;
};

export default function MyLibraryPanel({ open, bookmarks, onClose, onOpenSearch, onOpenVideo, onDeleteBookmark }: Props) {
  const searchBookmarks = bookmarks.filter((bookmark) => bookmark.kind === "search");
  const videoBookmarks = bookmarks.filter((bookmark) => bookmark.kind === "video");
  const contentRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    contentRef.current?.scrollTo({ top: 0, left: 0, behavior: "auto" });
  }, [open]);

  if (typeof document === "undefined") {
    return null;
  }

  return createPortal(
    <div className={`fixed inset-0 z-[9998] ${open ? "pointer-events-auto" : "pointer-events-none"}`}>
      <button aria-label="סגור פריטים שמורים" onClick={onClose} className={`absolute inset-0 bg-black/55 transition ${open ? "opacity-100" : "opacity-0"}`} />
      <div className="relative grid h-full place-items-center p-3 sm:p-5">
        <section
          className={`relative z-10 flex h-[88vh] w-full max-w-6xl flex-col overflow-hidden rounded-[32px] border border-vault-border bg-vault-panel shadow-[0_28px_80px_rgba(30,20,10,0.22)] transition duration-300 ${
            open ? "scale-100 opacity-100" : "scale-95 opacity-0"
          }`}
        >
          <header className="flex items-center justify-between gap-4 border-b border-vault-border bg-white/70 px-5 py-4 sm:px-6">
            <div>
              <p className="text-xs font-bold uppercase tracking-[0.2em] text-vault-coral">הספרייה שלי</p>
              <h2 className="text-2xl font-black text-vault-text">פריטים שמורים</h2>
            </div>
            <button title="סגירה" onClick={onClose} className="icon-button">
              <X className="h-5 w-5" />
            </button>
          </header>

          <div ref={contentRef} className="min-h-0 flex-1 overflow-y-auto px-5 py-5 sm:px-6">
            <div className="space-y-6">
              <section>
                <div className="mb-3 flex items-center gap-2">
                  <Search className="h-4 w-4 text-vault-coral" />
                  <h3 className="text-lg font-bold">חיפושים שמורים</h3>
                </div>
                {searchBookmarks.length ? (
                  <div className="flex flex-wrap gap-3">
                    {searchBookmarks.map((bookmark) => (
                      <div key={bookmark.id} className="flex items-center gap-2 rounded-full border border-vault-border bg-white/80 px-3 py-2 shadow-sm">
                        <button type="button" onClick={() => onOpenSearch(bookmark.query || "")} className="text-sm font-semibold text-vault-text">
                          {bookmark.query}
                        </button>
                        <button
                          type="button"
                          aria-label="מחק חיפוש שמור"
                          onClick={() => onDeleteBookmark(bookmark.id)}
                          className="grid h-8 w-8 place-items-center rounded-full bg-vault-cream text-vault-muted transition hover:text-vault-coral"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    ))}
                  </div>
                ) : (
                  <EmptyHint text="כאן יופיעו חיפושים ששמרתם." />
                )}
              </section>

              <section>
                <div className="mb-3 flex items-center gap-2">
                  <LibraryBig className="h-4 w-4 text-vault-coral" />
                  <h3 className="text-lg font-bold">סרטים שמורים</h3>
                </div>
                {videoBookmarks.length ? (
                  <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                    {videoBookmarks.map((bookmark) => {
                      const video = toVideo(bookmark);
                      const thumbnail = absoluteMediaUrl(video.thumbnail_url || video.thumbnail);
                      return (
                        <div key={bookmark.id} className="overflow-hidden rounded-[24px] border border-vault-border bg-white/80 shadow-sm">
                          <button type="button" onClick={() => onOpenVideo(video)} className="group block w-full text-right">
                            <div className="relative aspect-video bg-white/60">
                              {thumbnail ? (
                                <img src={thumbnail} alt={video.title || "ללא שם"} className="h-full w-full object-cover" />
                              ) : (
                                <div className="grid h-full place-items-center bg-[linear-gradient(135deg,#fff6de,#ffe0cf)]">
                                  <Bookmark className="h-8 w-8 text-vault-coral" />
                                </div>
                              )}
                              <span className="absolute right-3 top-3 rounded-full bg-black/60 px-2.5 py-1 text-xs font-bold text-white">
                                {formatDuration(video.duration_seconds)}
                              </span>
                              <span className="absolute bottom-0 left-0 right-0 bg-gradient-to-t from-black/88 via-black/32 to-transparent px-4 pb-4 pt-10">
                                <span className="line-clamp-2 text-sm font-bold leading-5 text-white">{video.title}</span>
                              </span>
                              <span className="absolute bottom-3 right-3 grid h-10 w-10 place-items-center rounded-full bg-vault-amber text-vault-black">
                                <Play className="h-4 w-4 fill-current" />
                              </span>
                            </div>
                          </button>
                          <div className="flex items-center justify-between gap-3 px-4 py-3">
                            {video.is_dubbed ? (
                              <span className="inline-flex rounded-full bg-vault-coral px-3 py-1 text-xs font-bold text-white">מדובב</span>
                            ) : (
                              <span className="inline-flex rounded-full bg-white/70 px-3 py-1 text-xs font-bold text-vault-muted">לא מדובב</span>
                            )}
                            <button
                              type="button"
                              aria-label="מחק סרט שמור"
                              onClick={() => onDeleteBookmark(bookmark.id)}
                              className="grid h-9 w-9 place-items-center rounded-full bg-vault-cream text-vault-muted transition hover:text-vault-coral"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <EmptyHint text="כאן יופיעו הסרטים ששמרתם." />
                )}
              </section>
            </div>
          </div>
        </section>
      </div>
    </div>,
    document.body
  );
}

function EmptyHint({ text }: { text: string }) {
  return <div className="rounded-[24px] border border-dashed border-vault-border bg-white/70 px-4 py-5 text-sm text-vault-muted">{text}</div>;
}
