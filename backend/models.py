from datetime import datetime, timezone
from typing import Literal, Optional

from pydantic import BaseModel
from sqlmodel import Field, SQLModel


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


class Video(SQLModel, table=True):
    id: Optional[int] = Field(default=None, primary_key=True)
    url: str = Field(index=True, unique=True)
    playback_url: Optional[str] = None
    thumbnail_url: Optional[str] = None
    duration_seconds: Optional[int] = Field(default=None, index=True)
    message_id: Optional[int] = Field(default=None, index=True)
    is_dubbed: bool = Field(default=False, index=True)
    title: Optional[str] = None
    thumbnail: Optional[str] = None
    platform: str = Field(default="other", index=True)
    group_id: int = Field(index=True)
    group_name: str
    sender_name: Optional[str] = None
    date_sent: Optional[datetime] = Field(default=None, index=True)
    created_at: datetime = Field(default_factory=utcnow, index=True)


class Bookmark(SQLModel, table=True):
    id: Optional[int] = Field(default=None, primary_key=True)
    kind: str = Field(index=True)
    query: Optional[str] = Field(default=None, index=True)
    video_url: Optional[str] = Field(default=None, index=True)
    playback_url: Optional[str] = None
    thumbnail_url: Optional[str] = None
    duration_seconds: Optional[int] = Field(default=None, index=True)
    message_id: Optional[int] = Field(default=None, index=True)
    is_dubbed: bool = Field(default=False, index=True)
    title: Optional[str] = None
    thumbnail: Optional[str] = None
    platform: Optional[str] = Field(default=None, index=True)
    group_id: Optional[int] = Field(default=None, index=True)
    group_name: Optional[str] = None
    created_at: datetime = Field(default_factory=utcnow, index=True)


class GroupCache(SQLModel, table=True):
    id: int = Field(primary_key=True)
    title: str
    kind: str = "group"
    peer_type: str = "channel"
    access_hash: Optional[int] = None
    username: Optional[str] = None
    selected: bool = True
    updated_at: datetime = Field(default_factory=utcnow)


class AuthSendCodeRequest(BaseModel):
    api_id: int
    api_hash: str
    phone: str


class AuthVerifyCodeRequest(BaseModel):
    api_id: int
    api_hash: str
    phone: str
    code: str
    password: Optional[str] = None
    phone_code_hash: Optional[str] = None


class GroupSelection(BaseModel):
    group_ids: list[int]


class BookmarkSearchRequest(BaseModel):
    query: str


class BookmarkVideoRequest(BaseModel):
    url: str
    playback_url: Optional[str] = None
    thumbnail_url: Optional[str] = None
    duration_seconds: Optional[int] = None
    message_id: Optional[int] = None
    is_dubbed: bool = False
    title: Optional[str] = None
    thumbnail: Optional[str] = None
    platform: Optional[str] = None
    group_id: Optional[int] = None
    group_name: Optional[str] = None


class BookmarkResponse(BaseModel):
    id: int
    kind: Literal["search", "video"]
    query: Optional[str] = None
    video_url: Optional[str] = None
    playback_url: Optional[str] = None
    thumbnail_url: Optional[str] = None
    duration_seconds: Optional[int] = None
    message_id: Optional[int] = None
    is_dubbed: bool = False
    title: Optional[str] = None
    thumbnail: Optional[str] = None
    platform: Optional[str] = None
    group_id: Optional[int] = None
    group_name: Optional[str] = None
    created_at: datetime


class AuthStatus(BaseModel):
    authenticated: bool


class SendCodeResponse(BaseModel):
    phone_code_hash: str


class ScanStatus(BaseModel):
    running: bool = False
    total_groups: int = 0
    current_group: Optional[str] = None
    scanned_messages: int = 0
    videos_found: int = 0
    error: Optional[str] = None
