from __future__ import annotations

import os
import socket
import subprocess
import sys
import time
import webbrowser
from pathlib import Path
import urllib.request

APP_HOST = os.environ.get("TELEVAULT_HOST", "127.0.0.1")
DATA_ROOT = Path(os.environ.get("LOCALAPPDATA", Path.home())) / "TeleVault"
LOG_PATH = DATA_ROOT / "launcher.log"
BACKEND_LOG_PATH = DATA_ROOT / "backend.log"
BACKEND_FLAG = "--televault-backend"


def log(message: str) -> None:
    DATA_ROOT.mkdir(parents=True, exist_ok=True)
    with LOG_PATH.open("a", encoding="utf-8") as handle:
        handle.write(f"{time.strftime('%Y-%m-%d %H:%M:%S')} {message}\n")


def resource_root() -> Path:
    if getattr(sys, "frozen", False):
        return Path(sys._MEIPASS)  # type: ignore[attr-defined]
    return Path(__file__).resolve().parent.parent


def choose_port() -> int:
    requested = os.environ.get("TELEVAULT_PORT")
    if requested:
        return int(requested)
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as sock:
        sock.bind((APP_HOST, 0))
        return int(sock.getsockname()[1])


def start_backend(port: int) -> subprocess.Popen[bytes]:
    env = os.environ.copy()
    env["TELEVAULT_DATA_DIR"] = str(DATA_ROOT)
    env["TELEVAULT_PORT"] = str(port)
    env["TELEVAULT_FRONTEND_DIST"] = str(resource_root() / "frontend" / "dist")
    cmd = [str(sys.executable), BACKEND_FLAG]
    DATA_ROOT.mkdir(parents=True, exist_ok=True)
    backend_log = BACKEND_LOG_PATH.open("ab")
    return subprocess.Popen(cmd, env=env, stdout=backend_log, stderr=subprocess.STDOUT)


def wait_for_backend(process: subprocess.Popen[bytes], app_url: str) -> None:
    deadline = time.time() + 30
    while time.time() < deadline:
        exit_code = process.poll()
        if exit_code is not None:
            raise RuntimeError(f"TeleVault backend exited with code {exit_code}. See {BACKEND_LOG_PATH}")
        try:
            with urllib.request.urlopen(f"{app_url}/auth/status", timeout=1) as response:
                if response.status < 400:
                    return
        except Exception:
            time.sleep(0.5)
    raise TimeoutError("TeleVault backend did not start")


def run_backend() -> int:
    bundle_root = resource_root()
    backend_dir = bundle_root / "backend"
    sys.path.insert(0, str(backend_dir))
    os.environ["TELEVAULT_DATA_DIR"] = str(DATA_ROOT)
    os.environ["TELEVAULT_FRONTEND_DIST"] = str(bundle_root / "frontend" / "dist")

    import uvicorn  # type: ignore
    import main as backend_main  # type: ignore

    port = int(os.environ.get("TELEVAULT_PORT", "8000"))
    log(f"backend mode starting on {APP_HOST}:{port}")
    uvicorn.run(
        backend_main.app,
        host=APP_HOST,
        port=port,
        log_level="info",
    )
    return 0


def main() -> int:
    if BACKEND_FLAG in sys.argv:
        try:
            return run_backend()
        except Exception as exc:
            log(f"backend fatal: {exc!r}")
            raise

    try:
        port = choose_port()
        app_url = f"http://{APP_HOST}:{port}"
        log(f"launcher starting on {app_url}")
        backend = start_backend(port)
        try:
            wait_for_backend(backend, app_url)
            webbrowser.open(app_url)
            log("browser opened")
            return backend.wait()
        except Exception as exc:
            log(f"backend/browser failure: {exc!r}")
            backend.terminate()
            raise
    except Exception as exc:
        log(f"fatal: {exc!r}")
        return 1


if __name__ == "__main__":
    raise SystemExit(main())
