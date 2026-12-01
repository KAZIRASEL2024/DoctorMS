"""Public Hospital Assistant Chatbot endpoints (unauthenticated).

Backed by live PostgreSQL data via app.services.chatbot_service.
"""
from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.session import get_db
from app.services import chatbot_service

public_router = APIRouter(prefix="/public", tags=["Public Hospital Assistant Chatbot"])


class ChatbotQuery(BaseModel):
    message: str = Field(..., min_length=1, max_length=1000)


@public_router.get("/assistant-context")
async def assistant_context(db: AsyncSession = Depends(get_db)):
    """Returns the live assistant context: clinic info, doctors, lab tests, units."""
    context = await chatbot_service.build_context(db)
    return context


@public_router.post("/chatbot")
async def chatbot_query(payload: ChatbotQuery, db: AsyncSession = Depends(get_db)):
    """Answers a free-text visitor query using live hospital data (EN + Banglish)."""
    message = (payload.message or "").strip()
    if not message:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Message must not be empty.",
        )
    answer = await chatbot_service.answer_query(db, message)
    return answer