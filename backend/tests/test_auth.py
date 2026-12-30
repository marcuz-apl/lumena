from datetime import datetime, timedelta, timezone
from pathlib import Path

from httpx import ASGITransport, AsyncClient
import pytest
from sqlalchemy import select

from app.config import Settings
from app.db.models import Session as DbSession, User
from app.main import create_app
from app.services.auth_service import (
    SESSION_COOKIE_NAME,
    hash_password,
    hash_session_token,
    verify_password,
)


def test_password_hashing_and_verification():
    pw = "CorrectHorseBatteryStaple!"
    hashed = hash_password(pw)
    parts = hashed.split("$")
    assert len(parts) == 6
    assert parts[0] == "scrypt"
    assert parts[1] == "16384"
    assert parts[2] == "8"
    assert parts[3] == "1"
    assert len(parts[4]) > 0
    assert len(parts[5]) > 0

    assert verify_password(pw, hashed) is True
    assert verify_password("wrong-password", hashed) is False
    assert verify_password(pw, "not-a-valid-hash") is False
    assert verify_password(pw, "scrypt$16384$8$1$bad") is False


@pytest.mark.asyncio
async def test_register_login_me_logout_and_session_hashing(tmp_path: Path):
    settings = Settings(
        database_url=f"sqlite+aiosqlite:///{(tmp_path / 'auth.db').as_posix()}",
        data_dir=str(tmp_path / "data"),
        session_ttl_days=30,
        cookie_secure=False,
    )
    app = create_app(settings=settings)
    async with app.router.lifespan_context(app):
        transport = ASGITransport(app=app)
        async with AsyncClient(transport=transport, base_url="http://test") as client:
            # Guest /auth/me -> 401
            guest_me = await client.get("/api/v1/auth/me")
            assert guest_me.status_code == 401

            # Register normalizes email and trims whitespace
            reg = await client.post(
                "/api/v1/auth/register",
                json={
                    "email": "  Alice@Example.COM  ",
                    "password": "supersecretpassword",
                    "displayName": "Alice",
                },
            )
            assert reg.status_code == 201
            reg_body = reg.json()
            assert reg_body["user"]["email"] == "alice@example.com"
            assert reg_body["user"]["displayName"] == "Alice"
            assert reg_body["user"]["role"] == "user"
            assert reg_body["quota"]["visualizationsUsed"] == 0
            assert reg_body["quota"]["storiesUsed"] == 0
            assert reg_body["quota"]["maxFileBytes"] == settings.max_user_upload_bytes
            assert reg_body["quota"]["maxStorageBytes"] == settings.max_user_storage_bytes
            assert reg_body["quota"]["maxVisualizations"] == settings.max_user_visualizations
            assert reg_body["quota"]["maxStories"] == settings.max_user_stories

            # Cookie attributes
            set_cookie = reg.headers.get("set-cookie", "")
            assert f"{SESSION_COOKIE_NAME}=" in set_cookie
            assert "HttpOnly" in set_cookie
            assert "SameSite=lax" in set_cookie or "samesite=lax" in set_cookie.lower()

            raw_token = client.cookies.get(SESSION_COOKIE_NAME)
            assert raw_token is not None

            # Verify DB stores SHA-256 hex digest, not raw token
            async with app.state.session_factory() as db:
                rows = (await db.execute(select(DbSession))).scalars().all()
                assert len(rows) == 1
                assert rows[0].id == hash_session_token(raw_token)
                assert rows[0].id != raw_token
                assert len(rows[0].id) == 64

            # Duplicate email -> 409
            dup = await client.post(
                "/api/v1/auth/register",
                json={
                    "email": "alice@example.com",
                    "password": "anotherpassword",
                    "displayName": "Alice 2",
                },
            )
            assert dup.status_code == 409

            # Short password -> 422
            short_pw = await client.post(
                "/api/v1/auth/register",
                json={"email": "short@example.com", "password": "short", "displayName": "S"},
            )
            assert short_pw.status_code == 422

            # Too long password -> 422
            long_pw = await client.post(
                "/api/v1/auth/register",
                json={"email": "long@example.com", "password": "a" * 129, "displayName": "L"},
            )
            assert long_pw.status_code == 422

            # /auth/me succeeds when signed in
            me = await client.get("/api/v1/auth/me")
            assert me.status_code == 200
            assert me.json()["user"]["email"] == "alice@example.com"
            assert "quota" in me.json()

            # Logout deletes session and clears cookie
            logout = await client.post("/api/v1/auth/logout")
            assert logout.status_code == 200
            async with app.state.session_factory() as db:
                rows = (await db.execute(select(DbSession))).scalars().all()
                assert len(rows) == 0

            after_logout = await client.get("/api/v1/auth/me")
            assert after_logout.status_code == 401

            # Invalid credentials -> generic 401
            bad_email = await client.post(
                "/api/v1/auth/login",
                json={"email": "nobody@example.com", "password": "supersecretpassword"},
            )
            assert bad_email.status_code == 401
            assert bad_email.json()["detail"] == "Invalid email or password."

            bad_pw = await client.post(
                "/api/v1/auth/login",
                json={"email": "alice@example.com", "password": "wrongpassword"},
            )
            assert bad_pw.status_code == 401
            assert bad_pw.json()["detail"] == "Invalid email or password."

            # Valid login -> 200 + cookie + { user, quota }
            login = await client.post(
                "/api/v1/auth/login",
                json={"email": "  ALICE@example.com ", "password": "supersecretpassword"},
            )
            assert login.status_code == 200
            assert login.json()["user"]["email"] == "alice@example.com"
            assert client.cookies.get(SESSION_COOKIE_NAME) is not None

            # Expired session returns 401 from /auth/me
            expired_token = client.cookies.get(SESSION_COOKIE_NAME)
            assert expired_token is not None
            async with app.state.session_factory() as db:
                sess = (
                    await db.execute(
                        select(DbSession).where(DbSession.id == hash_session_token(expired_token))
                    )
                ).scalar_one()
                sess.expires_at = datetime.now(timezone.utc) - timedelta(seconds=5)
                await db.commit()

            expired_me = await client.get("/api/v1/auth/me")
            assert expired_me.status_code == 401
