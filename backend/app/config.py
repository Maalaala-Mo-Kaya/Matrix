from typing import Literal

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    database_url: str
    allowed_origins: list[str] = []
    cookie_secure: bool = False
    session_ttl_hours: int = 12
    env: Literal["dev", "prod"] = "dev"


settings = Settings()  # pyright: ignore[reportCallIssue]
