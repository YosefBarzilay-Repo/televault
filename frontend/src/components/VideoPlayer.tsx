import { X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

import { API_BASE_URL } from "../api/client";
import type { Video } from "../types";

function absolutePlaybackUrl(video: Video) {
  const url = video.playback_url || video.url;
  if (url.startsWith("/")) return `${API_BASE_URL}${url}`;
  return url;
}

function youtubeEmbedUrl(url: string) {
  const parsed = new URL(url);
  let id = "";
  if (parsed.hostname.includes("youtu.be")) {
    id = parsed.pathname.split("/").filter(Boolean)[0] ?? "";
  } else {
    id = parsed.searchParams.get("v") ?? "";
  }
  return id ? `https://www.youtube.com/embed/${id}?autoplay=1&rel=0` : url;
}

function canUseVideoTag(video: Video) {
  return video.platform === "telegram" || video.platform === "direct";
}

function absoluteMediaUrl(url?: string | null) {
  if (!url) return null;
  if (url.startsWith("/")) return `${API_BASE_URL}${url}`;
  return url;
}

export default function VideoPlayer({ video, onClose }: { video: Video | null; onClose: () => void }) {
  const [playbackFailed, setPlaybackFailed] = useState(false);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [buffering, setBuffering] = useState(false);

  useEffect(() => {
    setPlaybackFailed(false);
    setBuffering(false);
  }, [video?.id]);

  useEffect(() => {
    if (!video || !canUseVideoTag(video)) return;
    const el = videoRef.current;
    if (!el) return;
    const tryPlay = () => {
      el.play().catch(() => undefined);
    };
    el.addEventListener("canplay", tryPlay);
    return () => el.removeEventListener("canplay", tryPlay);
  }, [video]);

  if (!video || typeof document === "undefined") {
    return null;
  }

  const playbackUrl = absolutePlaybackUrl(video);
  const title = video.title || "סרט";

  return createPortal(
    <div className="fixed inset-0 z-[9999] bg-black/80 p-3 backdrop-blur-sm md:p-6">
      <button aria-label="סגירת נגן" onClick={onClose} className="absolute inset-0 z-0 h-full w-full" />
      <section className="relative z-10 mx-auto flex h-full max-w-6xl flex-col overflow-hidden rounded-[32px] border border-vault-border bg-vault-panel shadow-[0_24px_80px_rgba(0,0,0,0.28)]">
        <header className="flex items-center justify-between gap-4 border-b border-vault-border bg-white/80 px-4 py-3 sm:px-5">
          <div className="min-w-0">
            <h2 className="truncate text-lg font-black text-vault-text sm:text-xl">{title}</h2>
          </div>
          <button title="סגירה" onClick={onClose} className="icon-button shrink-0">
            <X className="h-5 w-5" />
          </button>
        </header>

        <div className="grid min-h-0 flex-1 place-items-center bg-black">
          {playbackFailed ? (
            <div className="max-w-md rounded-[24px] border border-vault-border bg-white/90 p-5 text-center text-sm leading-6 text-vault-text">
              הניגון לא הצליח כרגע. נסו שוב בעוד רגע.
            </div>
          ) : null}
          {video.platform === "youtube" ? (
            <iframe
              title={title}
              src={youtubeEmbedUrl(video.url)}
              className="h-full w-full"
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
              allowFullScreen
            />
          ) : canUseVideoTag(video) ? (
            <video
              ref={videoRef}
              src={playbackUrl}
              poster={absoluteMediaUrl(video.thumbnail_url || video.thumbnail) ?? undefined}
              className="h-full max-h-full w-full bg-black object-contain"
              controls
              autoPlay
              playsInline
              preload="metadata"
              onCanPlay={() => {
                setPlaybackFailed(false);
                setBuffering(false);
                videoRef.current?.play().catch(() => undefined);
              }}
              onLoadedMetadata={() => {
                setBuffering(false);
                videoRef.current?.play().catch(() => undefined);
              }}
              onWaiting={() => {
                setBuffering(true);
              }}
              onError={() => setPlaybackFailed(true)}
            />
          ) : (
            <iframe title={title} src={playbackUrl} className="h-full w-full bg-black" onLoad={() => setPlaybackFailed(false)} />
          )}
          {buffering && !playbackFailed ? (
            <div className="absolute bottom-6 left-1/2 z-20 -translate-x-1/2 rounded-full bg-black/70 px-4 py-2 text-sm font-semibold text-white">
              טוען וידאו
            </div>
          ) : null}
        </div>
      </section>
    </div>,
    document.body
  );
}
