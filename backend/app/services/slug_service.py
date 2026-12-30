import re
import secrets


def make_unique_slug(title: str) -> str:
    base = re.sub(r"[^a-z0-9]+", "-", title.lower()).strip("-")
    if not base:
        base = "item"
    # Reserve 9 chars for '-' + 8 hex chars so slugs always fit String(120)
    base = base[:100].rstrip("-") or "item"
    suffix = secrets.token_hex(4)
    return f"{base}-{suffix}"
