import { Bookmark, BookmarkCheck, Play } from "lucide-react";

import { API_BASE_URL } from "../api/client";
import type { Video } from "../types";

function absoluteMediaUrl(url?: string | null) {
  if (!url) return null;
  if (url.startsWith("/")) return `${API_BASE_URL}${url}`;
  return url;
}

function initials(title: string) {
  return title
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join("");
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

export default function VideoCard({
  video,
  index,
  bookmarked,
  onBookmark,
  onPlay,
}: {
  video: Video;
  index: number;
  bookmarked: boolean;
  onBookmark: (video: Video) => void;
  onPlay: (video: Video) => void;
}) {
  const title = video.title || "ללא שם";
  const thumbnail = absoluteMediaUrl(video.thumbnail_url || video.thumbnail);

  return (
    <div
      className="group relative overflow-hidden rounded-[18px] border border-vault-border bg-vault-panel text-right shadow-[0_10px_22px_rgba(80,60,30,0.08)] transition duration-300 hover:-translate-y-0.5 hover:border-vault-coral/45 hover:shadow-[0_14px_26px_rgba(255,127,106,0.12)]"
      style={{ animation: "cardIn 420ms ease both", animationDelay: `${Math.min(index * 35, 350)}ms` }}
    >
      <div className="relative aspect-[4/3] overflow-hidden bg-white/60">
        {thumbnail ? (
          <img
            src={thumbnail}
            alt={title}
            loading="lazy"
            decoding="async"
            referrerPolicy="no-referrer"
            className="block h-full w-full object-cover object-center transition duration-500 group-hover:scale-105"
          />
        ) : (
          <div className="grid h-full place-items-center bg-[radial-gradient(circle_at_30%_20%,rgba(255,216,77,.35),transparent_35%),linear-gradient(135deg,#fff6de,#ffe0cf)]">
            <div className="grid h-12 w-12 place-items-center rounded-full bg-white text-sm font-black text-vault-coral shadow-md">
              {initials(title)}
            </div>
          </div>
        )}

        <button
          type="button"
          aria-label={bookmarked ? `הסר סימון ${title}` : `שמור את ${title}`}
          onClick={() => onBookmark(video)}
          className="absolute left-2 top-2 z-20 grid h-8 w-8 place-items-center rounded-full bg-white/92 text-vault-text shadow-md transition hover:scale-105"
        >
          {bookmarked ? <BookmarkCheck className="h-3.5 w-3.5 text-vault-coral" /> : <Bookmark className="h-3.5 w-3.5" />}
        </button>

        <span className="absolute right-2 top-2 rounded-full bg-black/60 px-2 py-0.5 text-[10px] font-bold text-white backdrop-blur">
          {formatDuration(video.duration_seconds)}
        </span>

        <span className="absolute bottom-0 left-0 right-0 bg-gradient-to-t from-black/88 via-black/32 to-transparent px-3 pb-2.5 pt-7">
          <span className="line-clamp-2 text-sm font-bold leading-5 text-white">{title}</span>
        </span>
        <button
          type="button"
          aria-label={`נגן ${title}`}
          onClick={() => onPlay(video)}
          className="absolute bottom-3 right-3 grid h-11 w-11 place-items-center rounded-full bg-vault-amber text-vault-black shadow-lg transition hover:scale-105"
        >
          <Play className="h-5 w-5 fill-current" />
        </button>
      </div>

      <div className="flex items-center justify-between gap-2 px-2.5 py-2">
        {video.is_dubbed ? (
          <span className="inline-flex rounded-full bg-vault-coral px-2.5 py-1 text-[11px] font-bold text-white">מדובב</span>
        ) : (
          <span className="inline-flex rounded-full bg-white/70 px-2.5 py-1 text-[11px] font-bold text-vault-muted">לא מדובב</span>
        )}
        <span className="inline-flex rounded-full bg-white/80 px-2.5 py-1 text-[11px] font-bold text-vault-muted">{formatDuration(video.duration_seconds)}</span>
      </div>
    </div>
  );
}
