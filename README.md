# TeleVault

TeleVault is a local Telegram video library app. The FastAPI backend authenticates with Telegram through Telethon, scans selected groups/channels, stores playable records in SQLite, and serves them to a React/Vite frontend with an in-app player.

## Local Development

```bash
cd backend
pip install -r requirements.txt
uvicorn main:app --reload --port 8000
```

## Run Frontend

```bash
cd frontend
npm install
npm run dev
```

Open `http://localhost:5173`.

## Publish / Install

The app is now structured so it can be installed on another Windows machine without the source checkout:

1. Install Python 3.11+ on the build machine.
2. Run `powershell -ExecutionPolicy Bypass -File .\scripts\publish.ps1`.
3. Distribute the generated `release\TeleVault\TeleVaultLauncher.exe`.

Users only need that one executable. It extracts its bundled backend, frontend, and Python runtime at launch.

At runtime the launcher:

- starts the backend on `127.0.0.1:8000`
- stores Telegram sessions and app data in `%LOCALAPPDATA%\TeleVault`
- opens the app in Chrome when available, otherwise in the default browser
- no longer depends on the repository path being present
- uses the Python runtime bundled into the executable by PyInstaller

If you want network access from other devices on the LAN, set these environment variables before launch:

- `TELEVAULT_HOST`
- `TELEVAULT_PORT`
- `TELEVAULT_CORS_ORIGINS`
- `TELEVAULT_CORS_REGEX`

## Notes

- Telegram session files and credentials are stored in `%LOCALAPPDATA%\TeleVault` by default.
- The local SQLite database is stored in `%LOCALAPPDATA%\TeleVault\televault.db` by default.
- Telegram-native videos are streamed on demand through the backend `/stream/telegram/...` route. No media files are saved locally.
- API credentials are submitted to the backend for Telethon use and stored locally under `%LOCALAPPDATA%\TeleVault` so later group listing and scanning do not expose the API hash to frontend storage or URLs.
- Video scanning is asynchronous. The frontend polls `GET /scan/status` while a scan is running.
- A Windows launcher executable is available at `TeleVaultLauncher.exe` in the repo root. It starts the backend and opens the app in one step.
