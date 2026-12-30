from __future__ import annotations

from functools import lru_cache
from typing import Literal

from pydantic import Field, SecretStr, field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Typed, environment-driven application settings.

    Secrets use ``SecretStr`` so they are never accidentally serialized into logs.
    """

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
        case_sensitive=False,
    )

    app_name: str = Field(default="PathPilot", min_length=1)
    app_version: str = Field(default="0.1.0", min_length=1)
    environment: Literal["development", "staging", "production", "test"] = "development"
    log_level: Literal["DEBUG", "INFO", "WARNING", "ERROR"] = "INFO"
    api_v1_prefix: str = "/api/v1"

    cors_origins: str = "http://localhost:5173"

    # Supabase Auth & Database (configured in M3)
    supabase_url: str | None = None
    supabase_anon_key: str | None = None
    supabase_service_role_key: SecretStr | None = None
    supabase_jwt_secret: SecretStr | None = None
    supabase_jwks_url: str | None = None
    supabase_jwt_issuer: str | None = None
    supabase_jwt_audience: str = "authenticated"

    # PostgreSQL direct/pooled connection (SQLAlchemy 2.x asyncpg; backend only)
    database_url: SecretStr | None = None
    db_pool_size: int = Field(default=5, ge=1, le=50)
    db_max_overflow: int = Field(default=10, ge=0, le=50)
    db_pool_recycle_seconds: int = Field(default=1800, ge=60, le=7200)
    db_connect_timeout_seconds: float = Field(default=10.0, ge=1.0, le=60.0)

    # Multi-provider AI configuration (Gemini primary, Groq fallback; backend only)
    ai_primary_provider: str = Field(default="gemini", min_length=1)
    ai_fallback_provider: str | None = "groq"

    gemini_api_key: SecretStr | None = None
    gemini_model: str = "gemini-2.5-flash"

    groq_api_key: SecretStr | None = None
    groq_model: str = "llama-3.3-70b-versatile"

    ai_request_timeout_seconds: float = Field(default=45.0, ge=1.0, le=300.0)
    ai_max_retries_per_provider: int = Field(default=2, ge=0, le=3)
    ai_retry_base_delay_seconds: float = Field(default=0.5, ge=0.0, le=10.0)
    ai_retry_max_delay_seconds: float = Field(default=8.0, ge=0.1, le=60.0)

    # Upload & OCR safety guardrails
    max_upload_size_mb: int = Field(default=20, ge=1, le=100)
    max_pdf_pages: int = Field(default=100, ge=1, le=500)
    ocr_timeout_seconds: int = Field(default=60, ge=5, le=300)

    @field_validator("ai_primary_provider")
    @classmethod
    def normalize_primary_provider(cls, value: str) -> str:
        normalized = value.strip().lower()
        if not normalized:
            raise ValueError("AI_PRIMARY_PROVIDER must not be empty.")
        return normalized

    @field_validator("ai_fallback_provider")
    @classmethod
    def normalize_fallback_provider(cls, value: str | None) -> str | None:
        if value is None:
            return None
        normalized = value.strip().lower()
        return normalized or None

    @field_validator("cors_origins")
    @classmethod
    def reject_wildcard_cors(cls, value: str) -> str:
        origins = [item.strip() for item in value.split(",") if item.strip()]
        if "*" in origins:
            raise ValueError("Wildcard '*' CORS origin is forbidden when credentials are allowed.")
        return ",".join(origins)

    @property
    def cors_origin_list(self) -> list[str]:
        return [item.strip() for item in self.cors_origins.split(",") if item.strip()]

    @property
    def auth_configured(self) -> bool:
        return bool(self.supabase_jwt_secret or self.supabase_jwks_url)

    @property
    def resolved_jwt_issuer(self) -> str | None:
        if self.supabase_jwt_issuer and self.supabase_jwt_issuer.strip():
            return self.supabase_jwt_issuer.strip().rstrip("/")
        if self.supabase_url and self.supabase_url.strip():
            return f"{self.supabase_url.strip().rstrip('/')}/auth/v1"
        return None

    @property
    def sql_database_configured(self) -> bool:
        return bool(self.database_url and self.database_url.get_secret_value().strip())

    @property
    def database_configured(self) -> bool:
        return self.sql_database_configured or bool(
            self.supabase_url and (self.supabase_anon_key or self.supabase_service_role_key)
        )

    @property
    def ai_configured(self) -> bool:
        return bool(self.gemini_api_key or self.groq_api_key)

    def is_provider_configured(self, provider_name: str) -> bool:
        name = provider_name.strip().lower()
        if name == "gemini":
            return bool(self.gemini_api_key and self.gemini_api_key.get_secret_value().strip())
        if name == "groq":
            return bool(self.groq_api_key and self.groq_api_key.get_secret_value().strip())
        return False


@lru_cache(maxsize=1)
def get_settings() -> Settings:
    """Return cached settings instance."""
    return Settings()
