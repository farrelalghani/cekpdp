"""Application settings loaded from environment variables."""

from functools import lru_cache

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Typed application configuration with safe Rp 0 defaults."""

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    app_name: str = "CekPDP.id API"
    app_version: str = "1.0.0"
    cors_origins: str = "http://localhost:3000,http://127.0.0.1:3000"

    database_url: str | None = None

    gemini_api_key: str | None = None
    gemini_model: str = "gemini-2.5-flash"

    groq_api_key: str | None = None
    groq_model: str = "llama-3.3-70b-versatile"

    openrouter_api_key: str | None = None
    openrouter_model: str = "meta-llama/llama-3.3-70b-instruct:free"

    langfuse_public_key: str | None = None
    langfuse_secret_key: str | None = None
    langfuse_host: str = "https://cloud.langfuse.com"

    scan_timeout_seconds: float = 8.0
    llm_timeout_seconds: float = 10.0
    max_response_bytes: int = 2_097_152
    max_policy_bytes: int = 102_400
    max_redirects: int = 5
    rate_limit_per_minute: str = "10/minute"
    scan_cache_ttl_seconds: int = 86_400

    @property
    def cors_origin_list(self) -> list[str]:
        """Parse comma-separated CORS origins cleanly."""
        return [origin.strip() for origin in self.cors_origins.split(",") if origin.strip()]


@lru_cache(maxsize=1)
def get_settings() -> Settings:
    """Return cached singleton settings instance."""
    return Settings()
