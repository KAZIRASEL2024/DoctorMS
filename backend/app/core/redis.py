"""Async Redis client helper with graceful degradation for caching & JWT blocklist.

Uses ``redis.asyncio`` via ``settings.REDIS_URL``. If Redis is temporarily
unreachable every operation degrades to a safe no-op (cache miss / no block)
so the application keeps running without Redis.
"""
import json
import logging
from typing import Any, Optional

import redis.asyncio as aioredis
from pydantic import BaseModel
from redis.exceptions import RedisError

from app.core.config import settings

logger = logging.getLogger(__name__)

_redis_client: Optional[aioredis.Redis] = None


async def get_redis() -> Optional[aioredis.Redis]:
    """Lazily create (once) and return a shared async Redis client, or None if unavailable."""
    global _redis_client
    if _redis_client is not None:
        return _redis_client
    try:
        client = aioredis.from_url(
            settings.REDIS_URL,
            encoding="utf-8",
            decode_responses=True,
            socket_connect_timeout=2,
            socket_timeout=2,
            health_check_interval=30,
        )
        await client.ping()
        _redis_client = client
        logger.info("Redis client connected at %s", settings.REDIS_URL)
        return _redis_client
    except (RedisError, OSError, Exception) as exc:  # noqa: BLE001
        logger.warning("Redis unavailable (%s). Caching/blocklist degrade to no-op.", exc)
        _redis_client = None
        return None


async def redis_get(key: str) -> Optional[str]:
    client = await get_redis()
    if client is None:
        return None
    try:
        return await client.get(key)
    except (RedisError, RuntimeError):
        # RuntimeError covers a client bound to a closed event loop (e.g. tests / reconnects).
        return None


async def redis_set(key: str, value: str, ttl: int) -> bool:
    client = await get_redis()
    if client is None:
        return False
    try:
        await client.set(key, value, ex=ttl)
        return True
    except (RedisError, RuntimeError):
        return False


async def redis_delete(key: str) -> int:
    client = await get_redis()
    if client is None:
        return 0
    try:
        return await client.delete(key)
    except (RedisError, RuntimeError):
        return 0


async def redis_delete_pattern(pattern: str) -> int:
    client = await get_redis()
    if client is None:
        return 0
    try:
        deleted = 0
        cursor = 0
        while True:
            cursor, keys = await client.scan(cursor=cursor, match=pattern, count=100)
            if keys:
                deleted += await client.delete(*keys)
            if cursor == 0:
                break
        return deleted
    except (RedisError, RuntimeError):
        return 0


async def flush_pattern(pattern: str) -> int:
    """Flush all Redis keys matching ``pattern`` (used to evict stale public cache on startup)."""
    return await redis_delete_pattern(pattern)


def _to_jsonable(value: Any) -> Any:
    """Recursively convert Pydantic models / ORM objects to JSON-serializable primitives.

    Pydantic v2 models are converted via ``.model_dump(mode="json")`` so they can be
    safely stored in Redis and later deserialized back into plain dicts/lists.
    """
    if isinstance(value, BaseModel):
        return value.model_dump(mode="json")
    if isinstance(value, list):
        return [_to_jsonable(v) for v in value]
    if isinstance(value, dict):
        return {k: _to_jsonable(v) for k, v in value.items()}
    return value


async def cache_set_json(key: str, value: Any, ttl: int) -> bool:
    """JSON-serialize ``value`` and store in Redis with ``ttl`` seconds."""
    try:
        return await redis_set(key, json.dumps(_to_jsonable(value), default=str), ttl)
    except (TypeError, ValueError):
        return False


async def cache_set_json_nonempty(key: str, value: Any, ttl: int) -> bool:
    """Cache ``value`` only when it is non-empty, so cold starts never poison Redis with ``[]``."""
    try:
        jsonable = _to_jsonable(value)
    except (TypeError, ValueError):
        return False
    if isinstance(jsonable, list) and len(jsonable) == 0:
        return False
    if isinstance(jsonable, dict) and len(jsonable) == 0:
        return False
    return await cache_set_json(key, jsonable, ttl)


async def cache_get_json(key: str) -> Optional[Any]:
    """Return JSON-deserialized cached value, or None on miss / bad payload."""
    raw = await redis_get(key)
    if raw is None:
        return None
    try:
        return json.loads(raw)
    except (TypeError, ValueError):
        return None
