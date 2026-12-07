"""Main FastAPI Application Entrypoint."""
import logging
from contextlib import asynccontextmanager
from fastapi import Depends, FastAPI, Request, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from sqlalchemy import select, text
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.api.v1.router import api_v1_router
from app.db.session import engine, AsyncSessionLocal, get_db
from app.db.seed import seed_demo_data
from app.models.appointment import Appointment
from app.models.doctor import DoctorProfile
from app.models.patient import Patient
from app.api.v1.public import flush_all_public_cache

logger = logging.getLogger(__name__)


@asynccontextmanager
async def lifespan(app: FastAPI):
    """Checks for an empty database on startup, seeds initial demo data safely, and handles shutdown."""
    try:
        async with AsyncSessionLocal() as session:
            has_doctor = (
                await session.execute(select(DoctorProfile.id).limit(1))
            ).scalar_one_or_none()
            has_patient = (
                await session.execute(select(Patient.id).limit(1))
            ).scalar_one_or_none()
            has_appointment = (
                await session.execute(select(Appointment.id).limit(1))
            ).scalar_one_or_none()

            if has_doctor is None and has_patient is None and has_appointment is None:
                logger.info("Empty database detected on startup; running full demo seed...")
                await seed_demo_data(session)
                logger.info("Startup demo database seeding completed.")
            else:
                logger.info("Database already contains records; skipping startup demo seed.")
    except Exception as exc:
        logger.warning(
            "Startup demo seed skipped or failed (continuing server startup): %s",
            exc,
            exc_info=True,
        )

    # Flush any stale/poisoned public cache keys left from previous deployments so
    # a cold startup never serves empty or malformed cached responses.
    try:
        flushed = await flush_all_public_cache()
        logger.info("Flushed %d stale public cache keys on startup", flushed)
    except Exception as exc:
        logger.warning("Public cache flush skipped (Redis may be unavailable): %s", exc)

    yield
    await engine.dispose()


app = FastAPI(
    title=settings.PROJECT_NAME,
    version=settings.VERSION,
    description="Multi-Tenant SaaS Doctor & Clinic Management System Backend API",
    lifespan=lifespan,
    docs_url="/docs",
    redoc_url="/redoc",
    openapi_url="/openapi.json"
)

# CORS Middleware - explicit allowlist plus Vercel/LAN origin regex
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.resolved_cors_origins,
    allow_origin_regex=settings.resolved_cors_origin_regex,
    allow_credentials=True,
    allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS", "HEAD"],
    allow_headers=["Authorization", "Content-Type", "X-Clinic-ID", "Accept"],
    expose_headers=["*"],
)


@app.exception_handler(IntegrityError)
async def integrity_error_handler(request: Request, exc: IntegrityError):
    """
    Catches PostgreSQL exclusion constraint or unique index violations,
    logs raw DB diagnostics server-side, and returns a safe HTTP 409 Conflict response.
    """
    error_msg = str(exc.orig) if hasattr(exc, "orig") else str(exc)
    logger.warning(
        "Database IntegrityError on %s %s: %s",
        request.method,
        request.url.path,
        error_msg,
    )
    if "prevent_doctor_appointment_overlap" in error_msg:
        return JSONResponse(
            status_code=status.HTTP_409_CONFLICT,
            content={
                "detail": "Double-booking prevented: Doctor already has an active appointment in this time range."
            }
        )
    content = {
        "detail": "A record with these unique details already exists or violates a data constraint."
    }
    if settings.DEBUG:
        content["technical"] = error_msg
    return JSONResponse(
        status_code=status.HTTP_409_CONFLICT,
        content=content,
    )


@app.get("/health", tags=["System"])
async def health_check(db: AsyncSession = Depends(get_db)):
    """Service health monitoring endpoint verifying live database connectivity."""
    try:
        await db.execute(text("SELECT 1"))
        return {
            "status": "healthy",
            "database": "connected",
            "service": settings.PROJECT_NAME,
            "version": settings.VERSION,
            "environment": settings.ENVIRONMENT,
        }
    except Exception as exc:
        logger.warning("Healthcheck database ping failed: %s", exc)
        return JSONResponse(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            content={
                "status": "degraded",
                "database": "unreachable",
            },
        )


# Mount API v1 Routes
app.include_router(api_v1_router, prefix=settings.API_V1_STR)

# Mount /uploads for static assets (doctor/patient avatars, signature images)
import os
from fastapi.staticfiles import StaticFiles

BACKEND_ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
UPLOAD_DIR = os.path.join(BACKEND_ROOT, "uploads")
os.makedirs(os.path.join(UPLOAD_DIR, "avatars"), exist_ok=True)
app.mount("/uploads", StaticFiles(directory=UPLOAD_DIR), name="uploads")
app.mount("/api/v1/uploads", StaticFiles(directory=UPLOAD_DIR), name="api_v1_uploads")
