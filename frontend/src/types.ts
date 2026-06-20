export type AuthStatus = {
  authenticated: boolean;
};

export type Group = {
  id: number;
  title: string;
  kind: string;
  username?: string | null;
  selected: boolean;
};

export type Video = {
  id: number;
  url: string;
  playback_url?: string | null;
  thumbnail_url?: string | null;
  duration_seconds?: number | null;
  message_id?: number | null;
  is_dubbed?: boolean;
  title?: string | null;
  thumbnail?: string | null;
  platform: "youtube" | "telegram" | "twitter" | "direct" | "other";
  group_id: number;
  group_name: string;
  sender_name?: string | null;
  date_sent?: string | null;
  created_at: string;
};

export type Bookmark = {
  id: number;
  kind: "search" | "video";
  query?: string | null;
  video_url?: string | null;
  playback_url?: string | null;
  thumbnail_url?: string | null;
  duration_seconds?: number | null;
  message_id?: number | null;
  is_dubbed?: boolean;
  title?: string | null;
  thumbnail?: string | null;
  platform?: string | null;
  group_id?: number | null;
  group_name?: string | null;
  created_at: string;
};

export type Credentials = {
  apiId: string;
  apiHash: string;
  phone: string;
};

export type ScanStatus = {
  running: boolean;
  total_groups: number;
  current_group?: string | null;
  scanned_messages: number;
  videos_found: number;
  error?: string | null;
};
