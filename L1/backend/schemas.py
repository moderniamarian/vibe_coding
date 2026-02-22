from datetime import datetime
from typing import Optional
from pydantic import BaseModel, ConfigDict


# ─── Auth ─────────────────────────────────────────────────────────────────────

class AuthRequest(BaseModel):
    username: str
    password: str


class AuthResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    username: str


# ─── Conversation ──────────────────────────────────────────────────────────────

class ConversationCreate(BaseModel):
    title: str = "新对话"
    mode: str = "chat"


class ConversationUpdate(BaseModel):
    title: str | None = None
    mode: str | None = None


class ConversationResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    title: str
    mode: str
    created_at: datetime
    updated_at: datetime


# ─── Message ───────────────────────────────────────────────────────────────────

class SendMessageRequest(BaseModel):
    content: str


class MessageResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    conversation_id: int
    role: str
    content: str
    reasoning_content: Optional[str] = None
    created_at: datetime
