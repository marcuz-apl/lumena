from datetime import datetime, timezone
import hashlib

from fastapi import Request


def compute_daily_session_hash(request: Request) -> str:
    """Compute a daily-salted non-reversible SHA-256 hash without storing raw IPs."""
    day_salt = datetime.now(timezone.utc).strftime("%Y-%m-%d")
    client_host = request.client.host if request.client else "unknown"
    user_agent = request.headers.get("user-agent", "")
    raw = f"lumena:{day_salt}:{client_host}:{user_agent}".encode("utf-8")
    return hashlib.sha256(raw).hexdigest()
