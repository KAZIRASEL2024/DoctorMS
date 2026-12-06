"""Public-read cache keys, TTLs, and invalidation helpers for DoctorMS public endpoints.

This module centralizes the Redis cache surface for the heavy public read endpoints
(``/public/departments``, ``/public/lab-tests``, ``/doctors`` public list,
``/settings/public`` clinic settings). Mutating admin endpoints call the
``invalidate_*`` helpers below so cached public payloads are evicted whenever
doctors, departments, lab tests, or clinic settings change.
"""
import json
from typing import Any, Optional

from app.core.redis import (
    cache_get_json,
    cache_set_json,
    cache_set_json_nonempty,
    flush_pattern,
    redis_delete,
    redis_delete_pattern,
)

# ---------------------------------------------------------------------------
# Cache TTLs (seconds)
# ---------------------------------------------------------------------------
DEPARTMENTS_TTL = 120   # 2 minutes
LAB_TESTS_TTL = 120     # 2 minutes
DOCTORS_TTL = 120       # 2 minutes
CLINIC_TTL = 300        # 5 minutes (branding changes infrequently)

# ---------------------------------------------------------------------------
# Cache key prefixes
# ---------------------------------------------------------------------------
PREFIX_DEPARTMENTS = "public:departments"
PREFIX_LAB_TESTS = "public:lab-tests"
PREFIX_DOCTORS = "public:doctors"
PREFIX_CLINIC = "public:clinic"


def _departments_key(clinic_id: Optional[str]) -> str:
    tag = clinic_id or "all"
    return f"{PREFIX_DEPARTMENTS}:{tag}"


def _lab_tests_key(search: Optional[str], category: Optional[str], limit: int) -> str:
    return f"{PREFIX_LAB_TESTS}:{search or '-'}:{category or '-'}:{limit}"


def _doctors_key(specialization: Optional[str], category: Optional[str], clinic_id: Optional[str]) -> str:
    return f"{PREFIX_DOCTORS}:{specialization or '-'}:{category or '-'}:{clinic_id or '-'}"


def _clinic_key(clinic_id: Optional[str]) -> str:
    return f"{PREFIX_CLINIC}:{clinic_id or 'default'}"


# ---------------------------------------------------------------------------
# Get / set helpers (thin wrappers over redis helpers with JSON (de)serialization)
# ---------------------------------------------------------------------------

async def get_cached_departments(clinic_id: Optional[str]) -> Optional[Any]:
    return await cache_get_json(_departments_key(clinic_id))


async def set_cached_departments(clinic_id: Optional[str], value: Any, ttl: int = DEPARTMENTS_TTL) -> bool:
    return await cache_set_json_nonempty(_departments_key(clinic_id), value, ttl)


async def get_cached_lab_tests(search: Optional[str], category: Optional[str], limit: int) -> Optional[Any]:
    return await cache_get_json(_lab_tests_key(search, category, limit))


async def set_cached_lab_tests(search: Optional[str], category: Optional[str], limit: int, value: Any, ttl: int = LAB_TESTS_TTL) -> bool:
    return await cache_set_json_nonempty(_lab_tests_key(search, category, limit), value, ttl)


async def get_cached_doctors(specialization: Optional[str], category: Optional[str], clinic_id: Optional[str]) -> Optional[Any]:
    return await cache_get_json(_doctors_key(specialization, category, clinic_id))


async def set_cached_doctors(specialization: Optional[str], category: Optional[str], clinic_id: Optional[str], value: Any, ttl: int = DOCTORS_TTL) -> bool:
    return await cache_set_json_nonempty(_doctors_key(specialization, category, clinic_id), value, ttl)


async def get_cached_clinic(clinic_id: Optional[str]) -> Optional[Any]:
    return await cache_get_json(_clinic_key(clinic_id))


async def set_cached_clinic(clinic_id: Optional[str], value: Any, ttl: int = CLINIC_TTL) -> bool:
    return await cache_set_json_nonempty(_clinic_key(clinic_id), value, ttl)


# ---------------------------------------------------------------------------
# Invalidation helpers (call from admin/mutating endpoints)
# ---------------------------------------------------------------------------

async def invalidate_departments_cache() -> int:
    return await redis_delete_pattern(f"{PREFIX_DEPARTMENTS}:*")


async def invalidate_lab_tests_cache() -> int:
    return await redis_delete_pattern(f"{PREFIX_LAB_TESTS}:*")


async def invalidate_doctors_cache() -> int:
    return await redis_delete_pattern(f"{PREFIX_DOCTORS}:*")


async def invalidate_clinic_cache() -> int:
    return await redis_delete_pattern(f"{PREFIX_CLINIC}:*")


async def invalidate_all_public_cache() -> int:
    total = 0
    total += await invalidate_departments_cache()
    total += await invalidate_lab_tests_cache()
    total += await invalidate_doctors_cache()
    total += await invalidate_clinic_cache()
    return total


async def flush_all_public_cache() -> int:
    """Flush every stale public:* cache key (used on backend startup to clear poisoned entries)."""
    total = 0
    total += await flush_pattern(f"{PREFIX_DEPARTMENTS}:*")
    total += await flush_pattern(f"{PREFIX_LAB_TESTS}:*")
    total += await flush_pattern(f"{PREFIX_DOCTORS}:*")
    total += await flush_pattern(f"{PREFIX_CLINIC}:*")
    return total
