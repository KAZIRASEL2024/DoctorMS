"""Application configuration using Pydantic v2 Settings."""
import os
from typing import List, Union
from pydantic import AnyHttpUrl, field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    PROJECT_NAME: str = "DoctorMS - Doctor & Clinic Management System"
    VERSION: str = "1.0.0"
    API_V1_STR: str = "/api/v1"
    ENVIRONMENT: str = "development"
    DEBUG: bool = True

    # Security & Tokens
    SECRET_KEY: str = os.getenv("SECRET_KEY", "doctorms-super-secret-production-and-development-jwt-key-32chars")
    ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 60 * 24 * 7  # 7 days (10080 minutes) so sessions persist across shifts
    REFRESH_TOKEN_EXPIRE_DAYS: int = 30  # 30 days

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
    CORS_ORIGINS: List[str] = [
        "http://localhost:3000",
        "http://127.0.0.1:3000",
        "http://localhost:8000"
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
        extra="allow"
    )

    @property
    def async_database_url(self) -> str:
        """Returns PostgreSQL asyncpg connection URL or fallback."""
        if os.getenv("DATABASE_URL"):
            return os.getenv("DATABASE_URL")
        return self.DATABASE_URL


settings = Settings()
