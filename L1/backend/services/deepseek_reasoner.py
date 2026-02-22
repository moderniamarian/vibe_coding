"""
DeepSeek 推理模式服务（含思维链）

- 模型：deepseek-chat + extra_body={"thinking": {"type": "enabled"}}
  （等效于 deepseek-reasoner，统一使用 deepseek-chat 接入）
- 流中区分两个字段：
    delta.reasoning_content → 思考链片段 → yield ("thinking", delta)
    delta.content           → 正文片段   → yield ("message",  delta)
- 两段内容互斥，不会同时出现

测试结论（来自 test_deepseek_api.py）：
  - delta.thinking 字段不存在，使用 delta.reasoning_content
  - 思考阶段结束后 delta.reasoning_content 变为 None，content 开始有值
"""

from typing import AsyncGenerator
from openai import AsyncOpenAI
from config import settings

MODEL = "deepseek-chat"

_client = AsyncOpenAI(
    api_key=settings.deepseek_api_key,
    base_url="https://api.deepseek.com",
)


async def stream_reasoner(
    messages: list[dict],
) -> AsyncGenerator[tuple[str, str], None]:
    """
    推理模式流式输出。
    Yields:
      ("thinking", delta_str)  — 思考链增量
      ("message",  delta_str)  — 正文增量
    """
    stream = await _client.chat.completions.create(
        model=MODEL,
        messages=messages,
        stream=True,
        extra_body={"thinking": {"type": "enabled"}},
    )
    try:
        async for chunk in stream:
            if not chunk.choices:
                continue
            delta = chunk.choices[0].delta
            rc = getattr(delta, "reasoning_content", None)
            cc = getattr(delta, "content", None)
            if rc:
                yield ("thinking", rc)
            elif cc:
                yield ("message", cc)
    finally:
        await stream.close()
