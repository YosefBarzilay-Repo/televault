import os
from pathlib import Path
import json
import asyncio

from telethon import TelegramClient
from telethon.errors import SessionPasswordNeededError


BASE_DIR = Path(__file__).resolve().parent
SESSION_DIR = Path(os.environ.get("TELEVAULT_DATA_DIR", Path.home() / ".televault")).expanduser()
SESSION_DIR.mkdir(parents=True, exist_ok=True)
SESSION_NAME = str(SESSION_DIR / "televault")
CONFIG_PATH = SESSION_DIR / "credentials.json"

_pending_clients: dict[str, TelegramClient] = {}
_shared_client: TelegramClient | None = None
_shared_client_lock = asyncio.Lock()


def get_client(api_id: int, api_hash: str) -> TelegramClient:
    return TelegramClient(SESSION_NAME, api_id, api_hash)


def save_credentials(api_id: int, api_hash: str, phone: str) -> None:
    CONFIG_PATH.write_text(json.dumps({"api_id": api_id, "api_hash": api_hash, "phone": phone}), encoding="utf-8")


def load_credentials() -> tuple[int, str] | None:
    if not CONFIG_PATH.exists():
        return None
    data = json.loads(CONFIG_PATH.read_text(encoding="utf-8"))
    return int(data["api_id"]), str(data["api_hash"])


async def get_saved_client() -> TelegramClient:
    credentials = load_credentials()
    if not credentials:
        raise RuntimeError("Telegram API credentials are not configured")
    global _shared_client
    async with _shared_client_lock:
        if _shared_client is None:
            _shared_client = get_client(*credentials)
            await _shared_client.connect()
        elif not _shared_client.is_connected():
            await _shared_client.connect()
        return _shared_client


async def is_authenticated(api_id: int | None = None, api_hash: str | None = None) -> bool:
    if api_id and api_hash:
        client = get_client(api_id, api_hash)
        await client.connect()
        try:
            return await client.is_user_authorized()
        finally:
            await client.disconnect()
    return Path(f"{SESSION_NAME}.session").exists()


async def send_code(api_id: int, api_hash: str, phone: str) -> str:
    client = get_client(api_id, api_hash)
    await client.connect()
    result = await client.send_code_request(phone)
    _pending_clients[phone] = client
    return result.phone_code_hash


async def verify_code(
    api_id: int,
    api_hash: str,
    phone: str,
    code: str,
    password: str | None = None,
    phone_code_hash: str | None = None,
) -> None:
    client = _pending_clients.get(phone) or get_client(api_id, api_hash)
    if not client.is_connected():
        await client.connect()
    try:
        await client.sign_in(phone=phone, code=code, phone_code_hash=phone_code_hash)
    except SessionPasswordNeededError:
        if not password:
            raise
        await client.sign_in(password=password)
        save_credentials(api_id, api_hash, phone)
    else:
        save_credentials(api_id, api_hash, phone)
    finally:
        _pending_clients.pop(phone, None)
        await client.disconnect()


async def logout() -> None:
    global _shared_client
    if _shared_client and _shared_client.is_connected():
        await _shared_client.disconnect()
    _shared_client = None
    for client in list(_pending_clients.values()):
        if client.is_connected():
            await client.disconnect()
    _pending_clients.clear()
    for path in SESSION_DIR.glob("televault.session*"):
        path.unlink(missing_ok=True)
    CONFIG_PATH.unlink(missing_ok=True)
