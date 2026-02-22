"""
DeepSeek 对话模式服务

- 模型：deepseek-chat
- 无思维链，仅输出正文
- 流中仅有 delta.content，yield ("message", delta)
"""

from typing import AsyncGenerator
from openai import AsyncOpenAI
from config import settings

MODEL = "deepseek-chat"

_client = AsyncOpenAI(
    api_key=settings.deepseek_api_key,
    base_url="https://api.deepseek.com",
)


async def stream_chat(
    messages: list[dict],
) -> AsyncGenerator[tuple[str, str], None]:
    """
    对话模式流式输出。
    Yields ("message", delta_str)
    """
    stream = await _client.chat.completions.create(
        model=MODEL,
        messages=messages,
        stream=True,
    )
    try:
        async for chunk in stream:
            if not chunk.choices:
                continue
            cc = getattr(chunk.choices[0].delta, "content", None)
            if cc:
                yield ("message", cc)
    finally:
        await stream.close()
