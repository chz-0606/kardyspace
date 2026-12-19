from pathlib import Path

from pydantic import Field, SecretStr
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8", extra="ignore")

    database_url: str = "sqlite:///./data/dev.db"
    auto_create_tables: bool = True
    media_dir: Path = Path("data/media")
    cookie_secure: bool = False
    session_hours: int = Field(168, ge=1, le=720)
    cors_origins: list[str] = ["http://localhost:5173", "http://127.0.0.1:5173"]
    max_pixels: int = Field(40_000_000, ge=1, le=50_000_000)
    owner_username: str = Field("kardy", min_length=1, max_length=64)
    owner_password: SecretStr | None = None


settings = Settings()
