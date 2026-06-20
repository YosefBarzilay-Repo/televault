import asyncio
import os
import sys
from pathlib import Path
from typing import AsyncIterator

from fastapi import Depends, FastAPI, HTTPException, Query, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse
from fastapi.responses import Response, FileResponse
from fastapi.staticfiles import StaticFiles
from sqlmodel import Session
from telethon.errors import SessionPasswordNeededError

import auth
import scanner
from database import clear_videos, delete_bookmark, get_session, init_db, list_bookmarks, list_cached_groups, save_search_bookmark, save_video_bookmark, search_videos, set_group_selection
from models import (
    Bookmark,
    BookmarkResponse,
    BookmarkSearchRequest,
    BookmarkVideoRequest,
    AuthSendCodeRequest,
    AuthStatus,
    AuthVerifyCodeRequest,
    GroupCache,
    GroupSelection,
    ScanStatus,
    SendCodeResponse,
    Video,
)


app = FastAPI(title="TeleVault API")

BASE_DIR = Path(__file__).resolve().parent


def resolve_frontend_dist() -> Path:
    candidates: list[Path] = []
    if os.environ.get("TELEVAULT_FRONTEND_DIST"):
        candidates.append(Path(os.environ["TELEVAULT_FRONTEND_DIST"]))
    if getattr(sys, "frozen", False) and hasattr(sys, "_MEIPASS"):
        candidates.append(Path(sys._MEIPASS) / "frontend" / "dist")  # type: ignore[attr-defined]
    candidates.append(BASE_DIR.parent / "frontend" / "dist")

    for candidate in candidates:
        resolved = candidate.resolve()
        if (resolved / "index.html").exists():
            return resolved
    return candidates[0].resolve()


FRONTEND_DIST = resolve_frontend_dist()
print(f"TeleVault frontend dist: {FRONTEND_DIST} exists={FRONTEND_DIST.exists()}", flush=True)
APP_HOST = os.environ.get("TELEVAULT_HOST", "127.0.0.1")
APP_PORT = int(os.environ.get("TELEVAULT_PORT", "8000"))
CORS_ORIGINS = [
    origin.strip()
    for origin in os.environ.get("TELEVAULT_CORS_ORIGINS", "http://localhost:5173,http://127.0.0.1:5173").split(",")
    if origin.strip()
]
CORS_ALLOW_REGEX = os.environ.get(
    "TELEVAULT_CORS_REGEX",
    r"^http://(localhost|127\.0\.0\.1|10\.\d+\.\d+\.\d+|192\.168\.\d+\.\d+):(\d+)$",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=CORS_ORIGINS,
    allow_origin_regex=CORS_ALLOW_REGEX,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


def parse_group_ids(group_ids: str | None) -> list[int]:
    if not group_ids:
        return []
    values: list[int] = []
    for item in group_ids.split(","):
        text = item.strip()
        if not text:
            continue
        values.append(int(text))
    return values


@app.on_event("startup")
def on_startup() -> None:
    init_db()

if FRONTEND_DIST.exists():
    app.mount("/assets", StaticFiles(directory=FRONTEND_DIST / "assets"), name="assets")


@app.post("/auth/send-code", response_model=SendCodeResponse)
async def send_code(payload: AuthSendCodeRequest) -> SendCodeResponse:
    try:
        phone_code_hash = await auth.send_code(payload.api_id, payload.api_hash, payload.phone)
        return SendCodeResponse(phone_code_hash=phone_code_hash)
    except Exception as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@app.post("/auth/verify-code", response_model=AuthStatus)
async def verify_code(payload: AuthVerifyCodeRequest) -> AuthStatus:
    try:
        await auth.verify_code(
            payload.api_id,
            payload.api_hash,
            payload.phone,
            payload.code,
            payload.password,
            payload.phone_code_hash,
        )
        return AuthStatus(authenticated=True)
    except SessionPasswordNeededError as exc:
        raise HTTPException(status_code=401, detail="Two-factor password required") from exc
    except Exception as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@app.get("/auth/status", response_model=AuthStatus)
async def auth_status() -> AuthStatus:
    return AuthStatus(authenticated=await auth.is_authenticated())


@app.post("/auth/logout", response_model=AuthStatus)
async def logout() -> AuthStatus:
    await auth.logout()
    return AuthStatus(authenticated=False)


@app.get("/groups", response_model=list[GroupCache])
async def groups() -> list[GroupCache]:
    cached = list_cached_groups()
    if cached:
        return cached

    try:
        client = await auth.get_saved_client()
        if not await client.is_user_authorized():
            raise HTTPException(status_code=401, detail="Telegram session is not authorized")
        return await scanner.fetch_groups(client)
    except RuntimeError as exc:
        raise HTTPException(status_code=401, detail=str(exc)) from exc


@app.put("/groups/selection", response_model=list[GroupCache])
async def update_group_selection(payload: GroupSelection) -> list[GroupCache]:
    set_group_selection(payload.group_ids)
    return list_cached_groups()


@app.post("/scan", response_model=ScanStatus)
async def scan(payload: GroupSelection) -> ScanStatus:
    if scanner.status.running:
        return scanner.status

    async def run_scan() -> None:
        client = await auth.get_saved_client()
        await scanner.scan_groups(client, payload.group_ids)

    asyncio.create_task(run_scan())
    scanner.status = ScanStatus(running=True, total_groups=len(payload.group_ids))
    return scanner.status


@app.get("/scan/status", response_model=ScanStatus)
async def scan_status() -> ScanStatus:
    return scanner.status


@app.get("/videos", response_model=list[Video])
async def videos(
    q: str | None = None,
    dubbed: bool | None = Query(default=None),
    limit: int | None = Query(default=12, ge=1, le=100),
    offset: int | None = Query(default=0, ge=0),
    _: Session = Depends(get_session),
) -> list[Video]:
    return search_videos(q, dubbed, limit=limit, offset=offset)


@app.delete("/videos/clear", response_model=dict[str, bool])
async def clear() -> dict[str, bool]:
    clear_videos()
    return {"ok": True}


def bookmark_to_response(bookmark: Bookmark) -> BookmarkResponse:
    return BookmarkResponse(
        id=bookmark.id or 0,
        kind=bookmark.kind,  # type: ignore[arg-type]
        query=bookmark.query,
        video_url=bookmark.video_url,
        playback_url=bookmark.playback_url,
        thumbnail_url=bookmark.thumbnail_url,
        duration_seconds=bookmark.duration_seconds,
        message_id=bookmark.message_id,
        is_dubbed=bookmark.is_dubbed,
        title=bookmark.title,
        thumbnail=bookmark.thumbnail,
        platform=bookmark.platform,
        group_id=bookmark.group_id,
        group_name=bookmark.group_name,
        created_at=bookmark.created_at,
    )


@app.get("/bookmarks", response_model=list[BookmarkResponse])
async def bookmarks() -> list[BookmarkResponse]:
    return [bookmark_to_response(item) for item in list_bookmarks()]


@app.post("/bookmarks/search", response_model=BookmarkResponse)
async def bookmark_search(payload: BookmarkSearchRequest) -> BookmarkResponse:
    return bookmark_to_response(save_search_bookmark(payload.query))


@app.post("/bookmarks/video", response_model=BookmarkResponse)
async def bookmark_video(payload: BookmarkVideoRequest) -> BookmarkResponse:
    return bookmark_to_response(
        save_video_bookmark(
            Bookmark(
                kind="video",
                query=None,
                video_url=payload.url,
                playback_url=payload.playback_url,
                thumbnail_url=payload.thumbnail_url,
                duration_seconds=payload.duration_seconds,
                message_id=payload.message_id,
                is_dubbed=payload.is_dubbed,
                title=payload.title,
                thumbnail=payload.thumbnail,
                platform=payload.platform,
                group_id=payload.group_id,
                group_name=payload.group_name,
            )
        )
    )


@app.delete("/bookmarks/{bookmark_id}", response_model=dict[str, bool])
async def remove_bookmark(bookmark_id: int) -> dict[str, bool]:
    delete_bookmark(bookmark_id)
    return {"ok": True}


@app.post("/app/shutdown", response_model=dict[str, bool])
async def shutdown_app() -> dict[str, bool]:
    async def exit_process() -> None:
        await asyncio.sleep(0.2)
        os._exit(0)

    asyncio.create_task(exit_process())
    return {"ok": True}


@app.get("/search/live", response_model=list[Video])
async def live_search(
    q: str,
    group_ids: str = Query(..., description="Comma-separated Telegram group IDs"),
    limit: int = Query(default=12, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
) -> list[Video]:
    ids = parse_group_ids(group_ids)
    if not q.strip():
        raise HTTPException(status_code=400, detail="Search query is required")
    if not ids:
        raise HTTPException(status_code=400, detail="At least one group id is required")

    try:
        client = await auth.get_saved_client()
        cached_groups = [group for group in list_cached_groups() if group.selected and group.id in ids]
        if not cached_groups or any(group.peer_type == "channel" and group.access_hash is None and not group.username for group in cached_groups):
            cached_groups = [group for group in (await scanner.fetch_groups(client)) if group.selected and group.id in ids]
        if not cached_groups:
            raise HTTPException(status_code=400, detail="No channels or groups are selected for live search")
        results = await scanner.build_live_search_results(client, cached_groups, q.strip(), limit + offset)
        return results[offset : offset + limit]
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except RuntimeError as exc:
        raise HTTPException(status_code=401, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(status_code=500, detail="Live search failed") from exc


@app.get("/stream/telegram/{group_id}/{message_id}")
async def stream_telegram_video(group_id: int, message_id: int, request: Request):
    try:
        client = await auth.get_saved_client()
        cached_groups = list_cached_groups()
        group = next((item for item in cached_groups if item.id == group_id), None)
        if not group or (not group.username and group.access_hash is None):
            refreshed = await scanner.fetch_groups(client)
            group = next((item for item in refreshed if item.id == group_id), group)
        if group:
            entity = await client.get_entity(scanner.resolve_group_entity(group, client))
        else:
            entity = await client.get_entity(group_id)
        message = await client.get_messages(entity, ids=message_id)
        if not message or not getattr(message, "media", None):
            raise HTTPException(status_code=404, detail="Video not found")

        document = getattr(message.media, "document", None)
        if not document or not getattr(document, "mime_type", "").startswith("video/"):
            raise HTTPException(status_code=404, detail="Not a video")

        file_size = getattr(document, "size", None)
        mime_type = getattr(document, "mime_type", "video/mp4")
        range_header = request.headers.get("range")
        start = 0
        end = file_size - 1 if file_size is not None else None

        if range_header and file_size is not None:
            try:
                units, spec = range_header.split("=", 1)
                if units.strip().lower() == "bytes":
                    start_text, end_text = spec.split("-", 1)
                    if start_text.strip():
                        start = int(start_text)
                    if end_text.strip():
                        end = min(int(end_text), file_size - 1)
            except ValueError:
                start = 0
                end = file_size - 1 if file_size is not None else None

        async def chunker() -> AsyncIterator[bytes]:
            async for chunk in client.iter_download(message.media, offset=start, chunk_size=64 * 1024, request_size=64 * 1024):
                yield bytes(chunk)

        headers = {
            "Accept-Ranges": "bytes",
            "Cache-Control": "no-store, no-transform",
            "Connection": "keep-alive",
            "X-Content-Type-Options": "nosniff",
        }
        status_code = 200
        media_length = file_size
        if file_size is not None and range_header:
            status_code = 206
            headers["Content-Range"] = f"bytes {start}-{end}/{file_size}"
            media_length = end - start + 1 if end is not None else file_size
        if media_length is not None:
            headers["Content-Length"] = str(media_length)

        async def ranged_chunker() -> AsyncIterator[bytes]:
            remaining = media_length
            async for chunk in chunker():
                if remaining is None:
                    yield chunk
                    continue
                if remaining <= 0:
                    break
                piece = chunk[:remaining]
                remaining -= len(piece)
                if piece:
                    yield piece
                if remaining <= 0:
                    break

        return StreamingResponse(ranged_chunker(), media_type=mime_type, status_code=status_code, headers=headers)
    except HTTPException:
        raise
    except (ConnectionError, PermissionError, OSError) as exc:
        raise HTTPException(status_code=503, detail="Telegram playback is temporarily unavailable") from exc
    except Exception as exc:
        raise HTTPException(status_code=500, detail="Telegram playback failed") from exc


@app.get("/thumbnail/telegram/{group_id}/{message_id}")
async def telegram_thumbnail(group_id: int, message_id: int):
    try:
        client = await auth.get_saved_client()
        cached_groups = list_cached_groups()
        group = next((item for item in cached_groups if item.id == group_id), None)
        if not group or (not group.username and group.access_hash is None):
            refreshed = await scanner.fetch_groups(client)
            group = next((item for item in refreshed if item.id == group_id), group)
        if group:
            entity = await client.get_entity(scanner.resolve_group_entity(group, client))
        else:
            entity = await client.get_entity(group_id)
        message = await client.get_messages(entity, ids=message_id)
        if not message or not getattr(message, "media", None):
            raise HTTPException(status_code=404, detail="Thumbnail not found")

        blob = await client.download_media(message, bytes, thumb=0)
        if not blob:
            raise HTTPException(status_code=404, detail="Thumbnail not found")
        return Response(content=blob, media_type="image/jpeg")
    except HTTPException:
        raise
    except (ConnectionError, PermissionError, OSError) as exc:
        raise HTTPException(status_code=503, detail="Telegram thumbnail is temporarily unavailable") from exc
    except Exception as exc:
        raise HTTPException(status_code=500, detail="Telegram thumbnail failed") from exc


@app.get("/{full_path:path}")
async def frontend_spa(full_path: str):
    if not FRONTEND_DIST.exists():
        raise HTTPException(status_code=404, detail="Frontend build not found")
    if full_path.startswith(("auth/", "groups", "scan", "videos", "search/", "stream/", "thumbnail/", "bookmarks/", "app/")):
        raise HTTPException(status_code=404, detail="Not found")

    index_file = FRONTEND_DIST / "index.html"
    if not index_file.exists():
        raise HTTPException(status_code=404, detail="Frontend build not found")
    return FileResponse(index_file)
