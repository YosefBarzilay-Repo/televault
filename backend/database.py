import os
from pathlib import Path
from typing import Iterable

from sqlmodel import Session, SQLModel, and_, create_engine, delete, or_, select

from models import Bookmark, GroupCache, Video, utcnow


BASE_DIR = Path(__file__).resolve().parent
DATA_DIR = Path(os.environ.get("TELEVAULT_DATA_DIR", BASE_DIR / "data")).expanduser()
DATA_DIR.mkdir(parents=True, exist_ok=True)

DATABASE_URL = f"sqlite:///{DATA_DIR / 'televault.db'}"
engine = create_engine(DATABASE_URL, connect_args={"check_same_thread": False})


def init_db() -> None:
    SQLModel.metadata.create_all(engine)
    with engine.begin() as connection:
        columns = {row[1] for row in connection.exec_driver_sql("PRAGMA table_info(video)").fetchall()}
        if "playback_url" not in columns:
            connection.exec_driver_sql("ALTER TABLE video ADD COLUMN playback_url TEXT")
        if "thumbnail_url" not in columns:
            connection.exec_driver_sql("ALTER TABLE video ADD COLUMN thumbnail_url TEXT")
        if "duration_seconds" not in columns:
            connection.exec_driver_sql("ALTER TABLE video ADD COLUMN duration_seconds INTEGER")
        if "message_id" not in columns:
            connection.exec_driver_sql("ALTER TABLE video ADD COLUMN message_id INTEGER")
        if "is_dubbed" not in columns:
            connection.exec_driver_sql("ALTER TABLE video ADD COLUMN is_dubbed INTEGER NOT NULL DEFAULT 0")
        group_columns = {row[1] for row in connection.exec_driver_sql("PRAGMA table_info(groupcache)").fetchall()}
        if "peer_type" not in group_columns:
            connection.exec_driver_sql("ALTER TABLE groupcache ADD COLUMN peer_type TEXT NOT NULL DEFAULT 'channel'")
        if "access_hash" not in group_columns:
            connection.exec_driver_sql("ALTER TABLE groupcache ADD COLUMN access_hash INTEGER")


def get_session() -> Iterable[Session]:
    with Session(engine) as session:
        yield session


def upsert_groups(groups: list[GroupCache]) -> None:
    with Session(engine) as session:
        for group in groups:
            existing = session.get(GroupCache, group.id)
            if existing:
                existing.title = group.title
                existing.kind = group.kind
                existing.peer_type = group.peer_type
                existing.access_hash = group.access_hash
                existing.username = group.username
                existing.updated_at = utcnow()
            else:
                session.add(group)
        session.commit()


def set_group_selection(selected_ids: list[int]) -> None:
    selected = set(selected_ids)
    with Session(engine) as session:
        groups = list(session.exec(select(GroupCache)))
        for group in groups:
            group.selected = group.id in selected
            group.updated_at = utcnow()
        session.commit()


def list_cached_groups() -> list[GroupCache]:
    with Session(engine) as session:
        return list(session.exec(select(GroupCache).order_by(GroupCache.title)))


def save_video_if_new(video: Video) -> bool:
    with Session(engine) as session:
        existing = session.exec(select(Video).where(Video.url == video.url)).first()
        if existing:
            return False
        session.add(video)
        session.commit()
        return True


def video_exists(url: str) -> bool:
    with Session(engine) as session:
        return session.exec(select(Video.id).where(Video.url == url)).first() is not None


def search_videos(q: str | None = None, dubbed: bool | None = None, limit: int | None = None, offset: int | None = None) -> list[Video]:
    with Session(engine) as session:
        query = select(Video).where(
            or_(
                Video.platform.in_(["youtube", "twitter", "direct"]),
                and_(Video.platform == "telegram", Video.message_id.is_not(None)),
            )
        )
        if dubbed is True:
            query = query.where(Video.is_dubbed.is_(True))
        elif dubbed is False:
            query = query.where(Video.is_dubbed.is_(False))
        if q:
            term = f"%{q.lower()}%"
            query = query.where(
                or_(
                    Video.title.ilike(term),
                    Video.group_name.ilike(term),
                    Video.sender_name.ilike(term),
                    Video.url.ilike(term),
            )
        )
        query = query.order_by(Video.date_sent.desc(), Video.created_at.desc())
        if offset:
            query = query.offset(offset)
        if limit:
            query = query.limit(limit)
        videos = list(session.exec(query))
        for video in videos:
            if video.platform == "telegram" and video.message_id is not None:
                video.playback_url = f"/stream/telegram/{video.group_id}/{video.message_id}"
                video.thumbnail_url = video.thumbnail_url or f"/thumbnail/telegram/{video.group_id}/{video.message_id}"
        return videos


def clear_videos() -> None:
    with Session(engine) as session:
        session.exec(delete(Video))
        session.commit()


def list_bookmarks() -> list[Bookmark]:
    with Session(engine) as session:
        return list(session.exec(select(Bookmark).order_by(Bookmark.created_at.desc())))


def search_bookmark_exists(query: str) -> Bookmark | None:
    with Session(engine) as session:
        return session.exec(select(Bookmark).where(Bookmark.kind == "search", Bookmark.query == query)).first()


def video_bookmark_exists(url: str) -> Bookmark | None:
    with Session(engine) as session:
        return session.exec(select(Bookmark).where(Bookmark.kind == "video", Bookmark.video_url == url)).first()


def save_search_bookmark(query: str) -> Bookmark:
    query = query.strip()
    with Session(engine) as session:
        existing = session.exec(select(Bookmark).where(Bookmark.kind == "search", Bookmark.query == query)).first()
        if existing:
            return existing
        bookmark = Bookmark(kind="search", query=query)
        session.add(bookmark)
        session.commit()
        session.refresh(bookmark)
        return bookmark


def save_video_bookmark(video: Bookmark) -> Bookmark:
    with Session(engine) as session:
        existing = session.exec(select(Bookmark).where(Bookmark.kind == "video", Bookmark.video_url == video.video_url)).first()
        if existing:
            existing.playback_url = video.playback_url
            existing.thumbnail_url = video.thumbnail_url
            existing.duration_seconds = video.duration_seconds
            existing.message_id = video.message_id
            existing.is_dubbed = video.is_dubbed
            existing.title = video.title
            existing.thumbnail = video.thumbnail
            existing.platform = video.platform
            existing.group_id = video.group_id
            existing.group_name = video.group_name
            session.commit()
            session.refresh(existing)
            return existing
        session.add(video)
        session.commit()
        session.refresh(video)
        return video


def delete_bookmark(bookmark_id: int) -> None:
    with Session(engine) as session:
        bookmark = session.get(Bookmark, bookmark_id)
        if bookmark:
            session.delete(bookmark)
            session.commit()
