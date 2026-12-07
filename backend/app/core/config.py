"""Application configuration using Pydantic v2 Settings."""
import json
import os
import socket
from typing import Any, List, Optional
from pydantic import field_validator, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


_INSECURE_SECRET_KEYS = {
    "",
    "changeme",
    "secret",
    "doctorms-super-secret-production-and-development-jwt-key-32chars",
    "production-secure-32-byte-secret-key-change-me",
    "replace-with-a-very-secure-random-secret-key-in-production-min-32-chars",
}


class Settings(BaseSettings):
    PROJECT_NAME: str = "DoctorMS - Doctor & Clinic Management System"
    VERSION: str = "1.0.0"
    API_V1_STR: str = "/api/v1"
    ENVIRONMENT: str = "development"
    DEBUG: bool = False

    # Security & Tokens
    SECRET_KEY: str = os.getenv(
        "SECRET_KEY",
        "doctorms-super-secret-production-and-development-jwt-key-32chars",
    )
    ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 60  # 1-hour access tokens; rotated via /auth/refresh
    REFRESH_TOKEN_EXPIRE_DAYS: int = 30  # 30 days
    JWT_BLOCKLIST_TTL_SECONDS: int = 60 * 60 * 24 * 30  # blocklist entries mirror refresh-token lifetime

    # Database
    DATABASE_URL: str = "sqlite+aiosqlite:///./doctorms_dev.db"
    POSTGRES_SERVER: str = "localhost"
    POSTGRES_PORT: int = 5432
    POSTGRES_USER: str = "postgres"
    POSTGRES_PASSWORD: str = "postgres_secure_password"
    POSTGRES_DB: str = "doctorms_db"

    # Redis
    REDIS_URL: str = "redis://localhost:6379/0"

    # CORS
    CORS_ORIGINS: list[str] = [
        "http://localhost:3000",
        "http://127.0.0.1:3000",
        "http://192.168.100.118:3000",
    ]

    # SSLCommerz Payment Gateway
    SSLCZ_STORE_ID: str = os.getenv("SSLCZ_STORE_ID", "testbox")
    SSLCZ_STORE_PASS: str = os.getenv("SSLCZ_STORE_PASS", "qwerty")
    SSLCZ_IS_SANDBOX: bool = os.getenv("SSLCZ_IS_SANDBOX", "True").lower() in ("true", "1", "yes")
    FRONTEND_URL: str = os.getenv("FRONTEND_URL", "http://localhost:3000")
    BACKEND_URL: str = os.getenv("BACKEND_URL", "http://localhost:8000")

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        case_sensitive=True,
        extra="allow",
    )

    @field_validator("CORS_ORIGINS", mode="before")
    @classmethod
    def parse_cors_origins(cls, value: Any) -> list[str]:
        default_origins = [
            "http://localhost:3000",
            "http://127.0.0.1:3000",
            "http://192.168.100.118:3000",
        ]
        if value is None or value == "":
            return default_origins
        if isinstance(value, list):
            return [str(v).strip().rstrip("/") for v in value if str(v).strip()]
        if isinstance(value, str):
            raw = value.strip()
            if raw.startswith("["):
                try:
                    parsed = json.loads(raw)
                    if isinstance(parsed, list):
                        return [str(v).strip().rstrip("/") for v in parsed if str(v).strip()]
                except json.JSONDecodeError:
                    pass
            return [item.strip().rstrip("/") for item in raw.split(",") if item.strip()]
        return default_origins

    @model_validator(mode="after")
    def validate_production_security(self) -> "Settings":
        env = (self.ENVIRONMENT or "development").strip().lower()
        secret = (self.SECRET_KEY or "").strip()
        if env == "production" and (secret in _INSECURE_SECRET_KEYS or len(secret) < 32):
            raise RuntimeError(
                "Insecure configuration: ENVIRONMENT=production requires SECRET_KEY to be a "
                "non-default secret of at least 32 characters."
            )
        return self

    @property
    def resolved_cors_origins(self) -> List[str]:
        """Returns explicit CORS origins from settings, FRONTEND_URL, and local dev LAN origins."""
        origins: List[str] = list(self.CORS_ORIGINS)
        frontend = (self.FRONTEND_URL or "").strip().rstrip("/")
        if frontend and frontend not in origins:
            origins.append(frontend)

        if (self.ENVIRONMENT or "development").strip().lower() != "production":
            dev_defaults = [
                "http://localhost:3000",
                "http://127.0.0.1:3000",
                "http://localhost:8000",
                "http://127.0.0.1:8000",
                "http://192.168.100.118:3000",
            ]
            try:
                _, _, ips = socket.gethostbyname_ex(socket.gethostname())
                for ip in ips:
                    if ip and not ip.startswith("127."):
                        dev_defaults.append(f"http://{ip}:3000")
            except Exception:
                pass
            for origin in dev_defaults:
                if origin not in origins:
                    origins.append(origin)

        return origins

    @property
    def resolved_cors_origin_regex(self) -> Optional[str]:
        """Allows Vercel deployments in all environments and private RFC-1918 LAN/loopback origins in non-production."""
        vercel_regex = r"https://.*\.vercel\.app"
        if (self.ENVIRONMENT or "development").strip().lower() == "production":
            return vercel_regex
        return (
            rf"({vercel_regex}|"
            r"^https?://("
            r"localhost|127\.0\.0\.1|"
            r"192\.168\.\d{1,3}\.\d{1,3}|"
            r"10\.\d{1,3}\.\d{1,3}\.\d{1,3}|"
            r"172\.(1[6-9]|2\d|3[01])\.\d{1,3}\.\d{1,3}"
            r")(:\d+)?$)"
        )

    @property
    def async_database_url(self) -> str:
        """Returns PostgreSQL asyncpg connection URL or fallback."""
        if os.getenv("DATABASE_URL"):
            return os.getenv("DATABASE_URL")
        return self.DATABASE_URL


settings = Settings()
