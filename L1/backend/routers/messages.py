import json
import asyncio
from typing import AsyncGenerator

from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import StreamingResponse
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select

from database import get_db, AsyncSessionLocal
from models import User, Conversation, Message
from schemas import SendMessageRequest, MessageResponse
from auth_utils import get_current_user
from services.deepseek_chat import stream_chat
from services.deepseek_reasoner import stream_reasoner

router = APIRouter(prefix="/api/conversations", tags=["messages"])


@router.get("/{conv_id}/messages", response_model=list[MessageResponse])
async def get_messages(
    conv_id: int,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    conv = await _get_user_conv(conv_id, current_user.id, db)
    result = await db.execute(
        select(Message)
        .where(Message.conversation_id == conv.id)
        .order_by(Message.created_at)
    )
    return result.scalars().all()


@router.post("/{conv_id}/messages")
async def send_message(
    conv_id: int,
    body: SendMessageRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    conv = await _get_user_conv(conv_id, current_user.id, db)

    # 1. Save user message
    user_msg = Message(conversation_id=conv.id, role="user", content=body.content)
    db.add(user_msg)

    # 2. Auto-title on first message
    if conv.title == "新对话":
        short = body.content[:20] + ("…" if len(body.content) > 20 else "")
        conv.title = short

    await db.commit()

    # 3. Build history for context (role + content only, no reasoning_content)
    result = await db.execute(
        select(Message)
        .where(Message.conversation_id == conv.id)
        .order_by(Message.created_at)
    )
    history = result.scalars().all()
    api_messages = [{"role": m.role, "content": m.content} for m in history]

    # 4. Return SSE stream, routing by conversation mode
    return StreamingResponse(
        _generate(conv.id, conv.mode, api_messages),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "X-Accel-Buffering": "no",
            "Connection": "keep-alive",
        },
    )


# ─── SSE generator ────────────────────────────────────────────────────────────

async def _generate(
    conv_id: int,
    mode: str,
    api_messages: list[dict],
) -> AsyncGenerator[str, None]:
    """
    Streams SSE events to the client.

    对话模式 (chat):    only "message" events
    推理模式 (reasoner): "thinking" events first, then "message" events
    Both modes end with a "done" event.
    """
    reasoning_content = ""
    reply_content = ""

    def sse(event: str, data: dict) -> str:
        return f"event: {event}\ndata: {json.dumps(data, ensure_ascii=False)}\n\n"

    # Select the appropriate service
    stream: AsyncGenerator[tuple[str, str], None]
    if mode == "reasoner":
        stream = stream_reasoner(api_messages)
    else:
        stream = stream_chat(api_messages)

    try:
        async for event_type, delta in stream:
            if event_type == "thinking":
                reasoning_content += delta
                yield sse("thinking", {"delta": delta})
            elif event_type == "message":
                reply_content += delta
                yield sse("message", {"delta": delta})
    except asyncio.CancelledError:
        # Client disconnected — save whatever was accumulated
        pass
    except Exception as e:
        yield sse("error", {"detail": str(e)})
        return

    # 5. Save AI reply to DB
    async with AsyncSessionLocal() as session:
        ai_msg = Message(
            conversation_id=conv_id,
            role="assistant",
            content=reply_content,
            reasoning_content=reasoning_content if reasoning_content else None,
        )
        session.add(ai_msg)
        await session.commit()

    yield sse("done", {
        "reasoning_content": reasoning_content,
        "content": reply_content,
    })


# ─── Helper ───────────────────────────────────────────────────────────────────

async def _get_user_conv(conv_id: int, user_id: int, db: AsyncSession) -> Conversation:
    conv = await db.get(Conversation, conv_id)
    if not conv or conv.user_id != user_id:
        raise HTTPException(status_code=404, detail="会话不存在")
    return conv
