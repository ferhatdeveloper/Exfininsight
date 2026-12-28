#!/usr/bin/env python3
"""Dev / console / frozen entry: python run.py | ExfinApi.exe --host 0.0.0.0 --port 8000

Worker mode (RabbitMQ report consumer):
  ExfinApi.exe --worker
  python run.py --worker
"""

from __future__ import annotations

import argparse
import os
import sys


def _ensure_stdio() -> None:
    # Windowed PyInstaller (console=False) leaves stdout/stderr as None.
    if sys.stdout is None:
        sys.stdout = open(os.devnull, "w", encoding="utf-8")
    if sys.stderr is None:
        sys.stderr = open(os.devnull, "w", encoding="utf-8")


def _parse_args(argv: list[str] | None = None) -> argparse.Namespace:
    parser = argparse.ArgumentParser(description="EXFIN Insight API")
    parser.add_argument(
        "--worker",
        action="store_true",
        help="RabbitMQ report job consumer (ExfinApiWorker); not the HTTP API",
    )
    parser.add_argument(
        "--host",
        default=None,
        help="Bind host (default: settings / API_HOST)",
    )
    parser.add_argument(
        "--port",
        type=int,
        default=None,
        help="Bind port (default: settings / API_PORT)",
    )
    parser.add_argument(
        "--log-level",
        default=None,
        help="Uvicorn log level (default: settings)",
    )
    return parser.parse_args(argv)


def main(argv: list[str] | None = None) -> None:
    _ensure_stdio()
    args = _parse_args(argv)

    if args.worker:
        # Frozen exe + NSSM: same binary, separate service ExfinApiWorker.
        # Prefer scripts/rabbit_worker when source tree present; else app entry.
        try:
            from scripts.rabbit_worker import main as worker_main  # type: ignore
        except ImportError:
            from app.worker_main import main as worker_main  # type: ignore

        raise SystemExit(worker_main())

    # Import after argv parse so --help works without loading the full app
    import uvicorn

    from app.config import get_settings
    from app.main import app

    settings = get_settings()
    host = args.host if args.host else settings.api_host
    port = args.port if args.port is not None else settings.api_port
    log_level = (args.log_level or settings.log_level).lower()

    # Pass app object (not "app.main:app" string) so PyInstaller frozen exe works
    uvicorn.run(
        app,
        host=host,
        port=port,
        reload=False,
        log_level=log_level,
    )


if __name__ == "__main__":
    main(sys.argv[1:])
