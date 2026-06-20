import axios from "axios";

import type { Bookmark, Credentials, Group, ScanStatus, Video } from "../types";

export const API_BASE_URL = import.meta.env.VITE_API_URL ?? "";

export const api = axios.create({
  baseURL: API_BASE_URL,
});

export async function getAuthStatus() {
  const { data } = await api.get<{ authenticated: boolean }>("/auth/status");
  return data;
}

export async function sendCode(credentials: Credentials) {
  const { data } = await api.post<{ phone_code_hash: string }>("/auth/send-code", {
    api_id: Number(credentials.apiId),
    api_hash: credentials.apiHash,
    phone: credentials.phone,
  });
  return data;
}

export async function verifyCode(credentials: Credentials, code: string, password: string, phoneCodeHash?: string) {
  const { data } = await api.post<{ authenticated: boolean }>("/auth/verify-code", {
    api_id: Number(credentials.apiId),
    api_hash: credentials.apiHash,
    phone: credentials.phone,
    code,
    password: password || undefined,
    phone_code_hash: phoneCodeHash,
  });
  return data;
}

export async function logout() {
  const { data } = await api.post<{ authenticated: boolean }>("/auth/logout");
  return data;
}

export async function getGroups(credentials?: Credentials) {
  const { data } = await api.get<Group[]>("/groups");
  return data;
}

export async function updateGroupSelection(groupIds: number[]) {
  const { data } = await api.put<Group[]>("/groups/selection", { group_ids: groupIds });
  return data;
}

export async function startScan(groupIds: number[]) {
  const { data } = await api.post<ScanStatus>("/scan", { group_ids: groupIds });
  return data;
}

export async function getScanStatus() {
  const { data } = await api.get<ScanStatus>("/scan/status");
  return data;
}

export async function getVideos(q?: string, dubbed?: boolean | null, limit = 12, offset = 0) {
  const params: Record<string, string | boolean> = {};
  if (q) params.q = q;
  if (dubbed !== null && dubbed !== undefined) params.dubbed = dubbed;
  params.limit = String(limit);
  params.offset = String(offset);
  const { data } = await api.get<Video[]>("/videos", { params: Object.keys(params).length ? params : undefined });
  return data;
}

export async function searchLiveVideos(q: string, groupIds: number[], limit = 12, offset = 0) {
  const { data } = await api.get<Video[]>("/search/live", {
    params: {
      q,
      group_ids: groupIds.join(","),
      limit,
      offset,
    },
  });
  return data;
}

export async function getBookmarks() {
  const { data } = await api.get<Bookmark[]>("/bookmarks");
  return data;
}

export async function bookmarkSearch(query: string) {
  const { data } = await api.post<Bookmark>("/bookmarks/search", { query });
  return data;
}

export async function bookmarkVideo(video: Video) {
  const { data } = await api.post<Bookmark>("/bookmarks/video", {
    url: video.url,
    playback_url: video.playback_url,
    thumbnail_url: video.thumbnail_url,
    duration_seconds: video.duration_seconds,
    message_id: video.message_id,
    is_dubbed: video.is_dubbed ?? false,
    title: video.title,
    thumbnail: video.thumbnail,
    platform: video.platform,
    group_id: video.group_id,
    group_name: video.group_name,
  });
  return data;
}

export async function removeBookmark(bookmarkId: number) {
  const { data } = await api.delete<{ ok: boolean }>(`/bookmarks/${bookmarkId}`);
  return data;
}

export async function shutdownApp() {
  const { data } = await api.post<{ ok: boolean }>("/app/shutdown");
  return data;
}

export async function clearVideos() {
  const { data } = await api.delete<{ ok: boolean }>("/videos/clear");
  return data;
}
