import asyncio
import re
from dataclasses import dataclass
from typing import Iterable
from urllib.parse import parse_qs, urlparse

from telethon import TelegramClient
from telethon.tl.types import (
    Channel,
    Chat,
    DocumentAttributeFilename,
    DocumentAttributeVideo,
    InputPeerChannel,
    InputPeerChat,
    Message,
    MessageMediaDocument,
    MessageMediaWebPage,
    User,
)

from database import save_video_if_new, upsert_groups
from models import GroupCache, ScanStatus, Video


URL_RE = re.compile(r"https?://[^\s<>'\"]+", re.IGNORECASE)
VIDEO_EXTENSIONS = (".mp4", ".mov", ".m4v", ".webm", ".mkv")
status = ScanStatus()


@dataclass
class ExtractedVideo:
    url: str
    playback_url: str | None
    thumbnail_url: str | None
    duration_seconds: int | None
    message_id: int | None
    title: str | None
    thumbnail: str | None
    platform: str
    is_dubbed: bool


def resolve_group_entity(group: GroupCache, client: TelegramClient):
    if group.username:
        return group.username
    if group.peer_type == "chat":
        return InputPeerChat(group.id)
    if group.access_hash is not None:
        return InputPeerChannel(group.id, group.access_hash)
    return group.id


def classify_platform(url: str) -> str:
    parsed = urlparse(url)
    host = parsed.netloc.lower()
    path = parsed.path.lower()
    if "youtube.com" in host or "youtu.be" in host:
        return "youtube"
    if "twitter.com" in host or "x.com" in host:
        return "twitter"
    if path.endswith(VIDEO_EXTENSIONS):
        return "direct"
    return "other"


def youtube_thumbnail(url: str) -> str | None:
    parsed = urlparse(url)
    host = parsed.netloc.lower()
    video_id = None
    if "youtu.be" in host:
        video_id = parsed.path.strip("/").split("/")[0]
    elif "youtube.com" in host:
        video_id = parse_qs(parsed.query).get("v", [None])[0]
    if not video_id:
        return None
    return f"https://img.youtube.com/vi/{video_id}/mqdefault.jpg"


def clean_url(url: str) -> str:
    return url.rstrip(").,;]")


def is_telegram_web_link(url: str) -> bool:
    host = urlparse(url).netloc.lower()
    return host in {"t.me", "telegram.me"} or host.endswith(".t.me")


def first_title_line(message: Message, fallback: str | None = None) -> str | None:
    text = message.message or ""
    lines = [line.strip() for line in text.splitlines() if line.strip()]
    if not lines:
        return fallback

    candidate = lines[0]
    if URL_RE.fullmatch(candidate):
        return fallback or candidate
    return candidate


def message_mentions_dubbed(message: Message) -> bool:
    return "מדובב" in (message.message or "")


def telegram_thumbnail_url(group_id: int, message: Message) -> str:
    return f"/thumbnail/telegram/{group_id}/{message.id}"


def extract_duration(message: Message) -> int | None:
    document = None
    if isinstance(message.media, MessageMediaDocument):
        document = message.media.document
    elif isinstance(message.media, MessageMediaWebPage) and message.media.webpage:
        document = getattr(message.media.webpage, "document", None)
    if not document:
        return None

    for attribute in getattr(document, "attributes", []) or []:
        if isinstance(attribute, DocumentAttributeVideo):
            return getattr(attribute, "duration", None)
    return getattr(document, "duration", None)


def extract_from_message(group_id: int, message: Message) -> list[ExtractedVideo]:
    urls = [clean_url(match.group(0)) for match in URL_RE.finditer(message.message or "")]
    preview_title = None
    preview_available = False

    if isinstance(message.media, MessageMediaWebPage) and message.media.webpage:
        webpage = message.media.webpage
        preview_title = getattr(webpage, "title", None) or getattr(webpage, "site_name", None)
        if getattr(webpage, "url", None) and webpage.url not in urls:
            urls.append(webpage.url)
        preview_available = bool(getattr(webpage, "photo", None) or getattr(webpage, "document", None))

    videos: list[ExtractedVideo] = []
    dubbed = message_mentions_dubbed(message)
    for url in dict.fromkeys(urls):
        if is_telegram_web_link(url):
            continue
        platform = classify_platform(url)
        if platform == "other":
            continue
        videos.append(
            ExtractedVideo(
                url=url,
                playback_url=url if platform == "direct" else None,
                thumbnail_url=telegram_thumbnail_url(group_id, message) if preview_available else None,
                duration_seconds=extract_duration(message),
                message_id=None,
                title=first_title_line(message, preview_title or urlparse(url).netloc),
                thumbnail=youtube_thumbnail(url),
                platform=platform,
                is_dubbed=dubbed,
            )
        )
    return videos


def document_filename(message: Message) -> str:
    document = getattr(message, "document", None)
    for attribute in getattr(document, "attributes", []) or []:
        if isinstance(attribute, DocumentAttributeFilename):
            return attribute.file_name
    return f"telegram-video-{message.id}.mp4"


async def extract_native_video(group_id: int, message: Message) -> ExtractedVideo | None:
    if not isinstance(message.media, MessageMediaDocument):
        return None
    document = message.media.document
    if not getattr(document, "mime_type", "").startswith("video/"):
        return None

    source_url = f"telegram://message/{group_id}/{message.id}"
    return ExtractedVideo(
        url=source_url,
        playback_url=f"/stream/telegram/{group_id}/{message.id}",
        thumbnail_url=telegram_thumbnail_url(group_id, message),
        duration_seconds=extract_duration(message),
        message_id=message.id,
        title=first_title_line(message, document_filename(message)),
        thumbnail=None,
        platform="telegram",
        is_dubbed=message_mentions_dubbed(message),
    )


def live_video_key(group_id: int, message_id: int, url: str) -> str:
    return f"{group_id}:{message_id}:{url}"


async def build_live_search_results(
    client: TelegramClient,
    groups: Iterable[GroupCache],
    query: str,
    limit_per_group: int = 20,
) -> list[Video]:
    async def search_group(group: GroupCache) -> list[Video]:
        entity = await client.get_entity(resolve_group_entity(group, client))
        group_name = getattr(entity, "title", group.title or str(group.id))
        group_results: list[Video] = []
        seen: set[str] = set()

        async for message in client.iter_messages(entity, search=query, limit=limit_per_group):
            extracted_items = extract_from_message(group.id, message)
            native_video = await extract_native_video(group.id, message)
            if native_video:
                extracted_items.append(native_video)

            for index, extracted in enumerate(extracted_items):
                key = live_video_key(group.id, message.id, extracted.url)
                if key in seen:
                    continue
                seen.add(key)
                title = extracted.title or first_title_line(message, group_name) or group_name
                group_results.append(
                    Video(
                        id=group.id * 1_000_000 + message.id * 10 + index,
                        url=extracted.url,
                        playback_url=extracted.playback_url,
                        thumbnail_url=extracted.thumbnail_url,
                        duration_seconds=extracted.duration_seconds,
                        message_id=extracted.message_id,
                        is_dubbed=extracted.is_dubbed,
                        title=title,
                        thumbnail=extracted.thumbnail,
                        platform=extracted.platform,
                        group_id=group.id,
                        group_name=group_name,
                        sender_name=None,
                        date_sent=message.date,
                    )
                )
        return group_results

    grouped = await asyncio.gather(*(search_group(group) for group in groups))
    results = [video for group_results in grouped for video in group_results]
    results.sort(key=lambda item: (item.date_sent or item.created_at), reverse=True)
    return results


async def fetch_groups(client: TelegramClient) -> list[GroupCache]:
    dialogs = await client.get_dialogs()
    groups: list[GroupCache] = []
    for dialog in dialogs:
        entity = dialog.entity
        if isinstance(entity, (Channel, Chat)):
            kind = "channel" if getattr(entity, "broadcast", False) else "group"
            peer_type = "channel" if isinstance(entity, Channel) else "chat"
            groups.append(
                GroupCache(
                    id=entity.id,
                    title=getattr(entity, "title", "Untitled"),
                    kind=kind,
                    peer_type=peer_type,
                    access_hash=getattr(entity, "access_hash", None),
                    username=getattr(entity, "username", None),
                )
            )
    upsert_groups(groups)
    return groups


async def sender_name(client: TelegramClient, sender_id: int | None) -> str | None:
    if not sender_id:
        return None
    try:
        sender = await client.get_entity(sender_id)
    except Exception:
        return None
    if isinstance(sender, User):
        return " ".join(filter(None, [sender.first_name, sender.last_name])) or sender.username
    return getattr(sender, "title", None) or getattr(sender, "username", None)


async def scan_groups(client: TelegramClient, group_ids: Iterable[int], limit_per_group: int = 500) -> ScanStatus:
    global status
    ids = list(group_ids)
    status = ScanStatus(running=True, total_groups=len(ids), scanned_messages=0, videos_found=0)
    try:
        cached_groups = {group.id: group for group in await fetch_groups(client)}
        for group_id in ids:
            cached_group = cached_groups.get(group_id)
            entity = await client.get_entity(resolve_group_entity(cached_group, client)) if cached_group else await client.get_entity(group_id)
            group_name = getattr(entity, "title", str(group_id))
            status.current_group = group_name
            async for message in client.iter_messages(entity, limit=limit_per_group):
                status.scanned_messages += 1
                extracted_items = extract_from_message(group_id, message)
                native_video = await extract_native_video(group_id, message)
                if native_video:
                    extracted_items.append(native_video)

                for extracted in extracted_items:
                    saved = save_video_if_new(
                        Video(
                            url=extracted.url,
                            playback_url=extracted.playback_url,
                            thumbnail_url=extracted.thumbnail_url,
                            duration_seconds=extracted.duration_seconds,
                            message_id=extracted.message_id,
                            is_dubbed=extracted.is_dubbed,
                            title=extracted.title,
                            thumbnail=extracted.thumbnail,
                            platform=extracted.platform,
                            group_id=group_id,
                            group_name=group_name,
                            sender_name=await sender_name(client, message.sender_id),
                            date_sent=message.date,
                        )
                    )
                    if saved:
                        status.videos_found += 1
                await asyncio.sleep(0.5)
        return status
    except Exception as exc:
        status.error = str(exc)
        raise
    finally:
        status.running = False
