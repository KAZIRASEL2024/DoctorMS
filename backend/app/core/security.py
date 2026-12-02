"""Password hashing and JWT authentication security utilities."""
import bcrypt
import jwt
import uuid as _uuid
from datetime import datetime, timedelta, timezone
from typing import Optional, Dict, Any

from app.core.config import settings
from app.core.redis import redis_set, redis_get


def hash_password(password: str) -> str:
    """Hashes a plain-text password with bcrypt salt."""
    salt = bcrypt.gensalt(rounds=12)
    hashed = bcrypt.hashpw(password.encode("utf-8"), salt)
    return hashed.decode("utf-8")


get_password_hash = hash_password


def verify_password(plain_password: str, hashed_password: str) -> bool:
    """Verifies a plain-text password against a bcrypt hash."""
    try:
        return bcrypt.checkpw(
            plain_password.encode("utf-8"),
            hashed_password.encode("utf-8")
        )
    except Exception:
        return False


def _now_utc() -> datetime:
    return datetime.now(timezone.utc)


def _token_ttl_seconds(exp: Optional[float]) -> int:
    if not exp:
        return settings.JWT_BLOCKLIST_TTL_SECONDS
    ttl = int(exp - _now_utc().timestamp())
    return max(ttl, 1)


def _blocklist_key(jti: str) -> str:
    return f"jwt:blocklist:{jti}"


async def revoke_token(token: str) -> bool:
    """Decode a token and persist its JTI in the Redis blocklist for its remaining lifetime.

    Returns True if the token was revoked (or already expired), False on undecodable token.
    """
    try:
        payload = decode_token(token)
    except Exception:
        return False
    jti = payload.get("jti")
    if not jti:
        return False
    ttl = _token_ttl_seconds(payload.get("exp"))
    return await redis_set(_blocklist_key(jti), "revoked", ttl)


async def is_token_revoked(token: str) -> bool:
    """Return True if the token's JTI is present in the Redis blocklist."""
    try:
        payload = decode_token(token)
    except Exception:
        return True
    jti = payload.get("jti")
    if not jti:
        return False
    return await redis_get(_blocklist_key(jti)) is not None


def create_access_token(
    subject: str,
    claims: Optional[Dict[str, Any]] = None,
    expires_delta: Optional[timedelta] = None
) -> str:
    """Generates a signed JWT access token containing subject and custom claims."""
    if expires_delta:
        expire = _now_utc() + expires_delta
    else:
        expire = _now_utc() + timedelta(minutes=settings.ACCESS_TOKEN_EXPIRE_MINUTES)

    jti = str(_uuid.uuid4())
    to_encode = {
        "sub": str(subject),
        "jti": jti,
        "exp": expire,
        "iat": _now_utc(),
        "type": "access"
    }
    if claims:
        to_encode.update(claims)

    return jwt.encode(to_encode, settings.SECRET_KEY, algorithm=settings.ALGORITHM)


def create_refresh_token(subject: str) -> str:
    """Generates a long-lived JWT refresh token."""
    expire = _now_utc() + timedelta(days=settings.REFRESH_TOKEN_EXPIRE_DAYS)
    jti = str(_uuid.uuid4())
    to_encode = {
        "sub": str(subject),
        "jti": jti,
        "exp": expire,
        "iat": _now_utc(),
        "type": "refresh"
    }
    return jwt.encode(to_encode, settings.SECRET_KEY, algorithm=settings.ALGORITHM)


def decode_token(token: str) -> Dict[str, Any]:
    """Decodes and validates a JWT token; raises jwt.PyJWTError if invalid/expired."""
    return jwt.decode(
        token,
        settings.SECRET_KEY,
        algorithms=[settings.ALGORITHM]
    )
