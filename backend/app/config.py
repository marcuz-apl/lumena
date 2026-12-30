from functools import lru_cache
from pathlib import Path
from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict


def _read_app_version() -> str:
    version_file = Path(__file__).resolve().parents[2] / "VERSION"
    if version_file.is_file():
        return version_file.read_text(encoding="utf-8").strip() or "0.4.0"
    return "0.4.0"


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8", extra="ignore")

    lumena_brand_name: str = "Lumena"
    app_version: str = Field(default_factory=_read_app_version)
    database_url: str = "sqlite+aiosqlite:///./lumena_data/lumena.db"
    data_dir: str = "./lumena_data"
    max_guest_upload_mb: int = 10
    max_user_upload_mb: int = 50
    session_ttl_days: int = 30
    cookie_secure: bool = False
    max_user_storage_mb: int = 250
    max_user_visualizations: int = 100
    max_user_stories: int = 50
    embed_frame_ancestors: str = "*"

    @property
    def data_path(self) -> Path:
        return Path(self.data_dir).resolve()

    @property
    def datasets_path(self) -> Path:
        return self.data_path / "datasets"

    @property
    def max_guest_upload_bytes(self) -> int:
        return self.max_guest_upload_mb * 1024 * 1024

    @property
    def max_user_upload_bytes(self) -> int:
        return self.max_user_upload_mb * 1024 * 1024

    @property
    def max_user_storage_bytes(self) -> int:
        return self.max_user_storage_mb * 1024 * 1024

    @property
    def db_dialect(self) -> str:
        url = self.database_url.lower()
        if url.startswith("postgresql") or url.startswith("postgres"):
            return "postgresql"
        if url.startswith("mysql") or url.startswith("mariadb"):
            return "mariadb"
        return "sqlite"


@lru_cache
def get_settings() -> Settings:
    return Settings()
