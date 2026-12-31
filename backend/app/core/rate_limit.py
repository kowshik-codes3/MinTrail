from __future__ import annotations

from collections import defaultdict, deque
import threading
import time
from fastapi import Request
from fastapi.responses import JSONResponse
from starlette.middleware.base import BaseHTTPMiddleware

UPLOAD_PATH_PREFIXES = ("/imports/", "/holdings/cas-import")


class RateLimitMiddleware(BaseHTTPMiddleware):
    """Lightweight per-IP sliding-window rate limiter with stricter upload caps."""

    def __init__(
        self,
        app,
        *,
        default_limit: int = 120,
        upload_limit: int = 10,
        window_seconds: int = 60,
    ) -> None:
        super().__init__(app)
        self.default_limit = default_limit
        self.upload_limit = upload_limit
        self.window_seconds = window_seconds
        self._lock = threading.Lock()
        self._hits: dict[tuple[str, str], deque[float]] = defaultdict(deque)

    def reset(self) -> None:
        with self._lock:
            self._hits.clear()

    def _client_key(self, request: Request) -> str:
        forwarded = request.headers.get("x-forwarded-for", "")
        if forwarded:
            return forwarded.split(",")[0].strip()
        return request.client.host if request.client else "unknown"

    async def dispatch(self, request: Request, call_next):
        path = request.url.path
        if request.method == "OPTIONS" or path == "/health":
            return await call_next(request)

        is_upload = path.startswith(UPLOAD_PATH_PREFIXES)
        bucket = "upload" if is_upload else "default"
        limit = self.upload_limit if is_upload else self.default_limit
        now = time.monotonic()
        cutoff = now - self.window_seconds
        key = (self._client_key(request), bucket)

        with self._lock:
            dq = self._hits[key]
            while dq and dq[0] <= cutoff:
                dq.popleft()
            if len(dq) >= limit:
                retry_after = max(1, int(self.window_seconds - (now - dq[0])) + 1)
                return JSONResponse(
                    status_code=429,
                    content={"detail": "Too many requests. Please wait a moment and try again."},
                    headers={"Retry-After": str(retry_after)},
                )
            dq.append(now)

        return await call_next(request)
