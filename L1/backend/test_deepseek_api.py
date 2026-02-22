"""
DeepSeek API 接口测试脚本
目的：验证两种模式的流式输出字段结构，供前端接口对接参考

测试项：
  1. deepseek-chat  （普通对话，无思考）
  2. deepseek-chat  （开启思考模式 via extra_body）
  3. deepseek-reasoner（原生推理模型）
"""

import json
import time
from openai import OpenAI

# ── 配置 ──────────────────────────────────────────────────────────────────────
API_KEY  = "sk-dd7683daf4bd415fbc1fe3e694db0dd3"
BASE_URL = "https://api.deepseek.com"
TEST_MSG = "用一句话解释什么是递归"   # 短消息，减少 token 消耗

client = OpenAI(api_key=API_KEY, base_url=BASE_URL)

DIVIDER = "=" * 70


def log(title: str):
    print(f"\n{DIVIDER}")
    print(f"  {title}")
    print(DIVIDER)


def inspect_chunk(chunk, index: int):
    """打印单个 chunk 的原始结构（前5个 + 最后1个）"""
    choice = chunk.choices[0] if chunk.choices else None
    delta  = choice.delta if choice else None

    fields = {
        "chunk.id":                    chunk.id,
        "chunk.object":                chunk.object,
        "chunk.model":                 chunk.model,
        "chunk.created":               chunk.created,
        "choice.index":                choice.index if choice else None,
        "choice.finish_reason":        choice.finish_reason if choice else None,
        "delta.role":                  getattr(delta, "role",              None) if delta else None,
        "delta.content":               repr(getattr(delta, "content",     None)) if delta else None,
        "delta.reasoning_content":     repr(getattr(delta, "reasoning_content", None)) if delta else None,
        "delta.thinking":              repr(getattr(delta, "thinking",    None)) if delta else None,
        "chunk.usage":                 getattr(chunk, "usage",            None),
    }

    print(f"\n── chunk #{index} ──")
    for k, v in fields.items():
        if v is not None:
            print(f"   {k:<35} = {v}")


# ══════════════════════════════════════════════════════════════════════════════
# 测试 1：deepseek-chat 普通流式对话
# ══════════════════════════════════════════════════════════════════════════════
def test_chat_stream():
    log("TEST 1: deepseek-chat  普通流式对话（无思考）")

    messages = [{"role": "user", "content": TEST_MSG}]
    stream = client.chat.completions.create(
        model="deepseek-chat",
        messages=messages,
        stream=True,
        stream_options={"include_usage": True},   # 请求末尾返回 usage 信息
    )

    content        = ""
    chunk_count    = 0
    finish_reason  = None
    usage_info     = None
    first_5_chunks = []

    print("\n[流式内容片段]")
    for chunk in stream:
        chunk_count += 1
        delta = chunk.choices[0].delta if chunk.choices else None

        if chunk_count <= 5:
            first_5_chunks.append(chunk)

        if delta and delta.content:
            content += delta.content
            print(delta.content, end="", flush=True)

        if chunk.choices and chunk.choices[0].finish_reason:
            finish_reason = chunk.choices[0].finish_reason

        if getattr(chunk, "usage", None):
            usage_info = chunk.usage

    print("\n\n[前 5 个 chunk 详细字段]")
    for i, c in enumerate(first_5_chunks):
        inspect_chunk(c, i + 1)

    print("\n[汇总]")
    print(f"  总 chunk 数          : {chunk_count}")
    print(f"  finish_reason        : {finish_reason}")
    print(f"  content 总长度       : {len(content)} 字符")
    print(f"  完整 content         : {repr(content)}")
    if usage_info:
        print(f"  usage.prompt_tokens  : {usage_info.prompt_tokens}")
        print(f"  usage.completion_tokens: {usage_info.completion_tokens}")
        print(f"  usage.total_tokens   : {usage_info.total_tokens}")

    return {
        "model": "deepseek-chat",
        "mode": "normal",
        "content": content,
        "chunk_count": chunk_count,
        "finish_reason": finish_reason,
        "usage": usage_info,
    }


# ══════════════════════════════════════════════════════════════════════════════
# 测试 2：deepseek-chat + thinking 参数（混合推理模式）
# ══════════════════════════════════════════════════════════════════════════════
def test_chat_thinking_stream():
    log("TEST 2: deepseek-chat + extra_body thinking（混合推理）")

    messages = [{"role": "user", "content": TEST_MSG}]
    stream = client.chat.completions.create(
        model="deepseek-chat",
        messages=messages,
        stream=True,
        stream_options={"include_usage": True},
        extra_body={"thinking": {"type": "enabled"}},
    )

    reasoning_content = ""
    content           = ""
    chunk_count       = 0
    finish_reason     = None
    usage_info        = None
    first_5_chunks    = []

    # 追踪字段出现情况
    seen_fields = set()

    print("\n[流式内容片段] （R=思考, C=正文）")
    for chunk in stream:
        chunk_count += 1
        delta = chunk.choices[0].delta if chunk.choices else None

        if chunk_count <= 5:
            first_5_chunks.append(chunk)

        if delta:
            # 检测所有 delta 字段
            for attr in ["role", "content", "reasoning_content", "thinking"]:
                val = getattr(delta, attr, None)
                if val is not None:
                    seen_fields.add(attr)

            rc = getattr(delta, "reasoning_content", None)
            tc = getattr(delta, "thinking", None)       # 备用字段名
            cc = getattr(delta, "content", None)

            # reasoning_content 优先，thinking 备用
            if rc:
                reasoning_content += rc
                print(f"[R]{rc}", end="", flush=True)
            elif tc:
                reasoning_content += tc
                print(f"[R]{tc}", end="", flush=True)
            elif cc:
                content += cc
                print(f"[C]{cc}", end="", flush=True)

        if chunk.choices and chunk.choices[0].finish_reason:
            finish_reason = chunk.choices[0].finish_reason

        if getattr(chunk, "usage", None):
            usage_info = chunk.usage

    print("\n\n[前 5 个 chunk 详细字段]")
    for i, c in enumerate(first_5_chunks):
        inspect_chunk(c, i + 1)

    print("\n[汇总]")
    print(f"  总 chunk 数              : {chunk_count}")
    print(f"  finish_reason            : {finish_reason}")
    print(f"  delta 出现的字段         : {seen_fields}")
    print(f"  reasoning_content 长度   : {len(reasoning_content)} 字符")
    print(f"  content 长度             : {len(content)} 字符")
    print(f"  reasoning_content 前100字: {repr(reasoning_content[:100])}")
    print(f"  content 前100字          : {repr(content[:100])}")
    if usage_info:
        print(f"  usage.prompt_tokens      : {usage_info.prompt_tokens}")
        print(f"  usage.completion_tokens  : {usage_info.completion_tokens}")
        print(f"  usage.total_tokens       : {usage_info.total_tokens}")

    return {
        "model": "deepseek-chat",
        "mode": "thinking",
        "reasoning_content": reasoning_content,
        "content": content,
        "chunk_count": chunk_count,
        "finish_reason": finish_reason,
        "seen_fields": list(seen_fields),
        "usage": usage_info,
    }


# ══════════════════════════════════════════════════════════════════════════════
# 测试 3：deepseek-reasoner 原生推理模型
# ══════════════════════════════════════════════════════════════════════════════
def test_reasoner_stream():
    log("TEST 3: deepseek-reasoner  原生推理模型")

    messages = [{"role": "user", "content": TEST_MSG}]
    stream = client.chat.completions.create(
        model="deepseek-reasoner",
        messages=messages,
        stream=True,
        stream_options={"include_usage": True},
    )

    reasoning_content = ""
    content           = ""
    chunk_count       = 0
    finish_reason     = None
    usage_info        = None
    first_5_chunks    = []
    seen_fields       = set()

    # 记录阶段切换点
    phase             = "reasoning"   # reasoning → content
    phase_switch_at   = None

    print("\n[流式内容片段] （R=思考, C=正文）")
    for chunk in stream:
        chunk_count += 1
        delta = chunk.choices[0].delta if chunk.choices else None

        if chunk_count <= 5:
            first_5_chunks.append(chunk)

        if delta:
            for attr in ["role", "content", "reasoning_content", "thinking"]:
                val = getattr(delta, attr, None)
                if val is not None:
                    seen_fields.add(attr)

            rc = getattr(delta, "reasoning_content", None)
            cc = getattr(delta, "content", None)

            if rc:
                reasoning_content += rc
                if phase == "content":
                    # 不应该发生，但记录
                    print("[!unexpected reasoning after content]", end="")
                print(f"[R]{rc}", end="", flush=True)
            elif cc:
                if phase == "reasoning":
                    phase = "content"
                    phase_switch_at = chunk_count
                    print("\n[--- 思考结束，开始正文 ---]")
                content += cc
                print(f"[C]{cc}", end="", flush=True)

        if chunk.choices and chunk.choices[0].finish_reason:
            finish_reason = chunk.choices[0].finish_reason

        if getattr(chunk, "usage", None):
            usage_info = chunk.usage

    print("\n\n[前 5 个 chunk 详细字段]")
    for i, c in enumerate(first_5_chunks):
        inspect_chunk(c, i + 1)

    print("\n[汇总]")
    print(f"  总 chunk 数              : {chunk_count}")
    print(f"  finish_reason            : {finish_reason}")
    print(f"  delta 出现的字段         : {seen_fields}")
    print(f"  阶段切换发生在 chunk #   : {phase_switch_at}")
    print(f"  reasoning_content 长度   : {len(reasoning_content)} 字符")
    print(f"  content 长度             : {len(content)} 字符")
    print(f"  reasoning_content 前100字: {repr(reasoning_content[:100])}")
    print(f"  content 前100字          : {repr(content[:100])}")
    if usage_info:
        print(f"  usage.prompt_tokens      : {usage_info.prompt_tokens}")
        print(f"  usage.completion_tokens  : {usage_info.completion_tokens}")
        print(f"  usage.reasoning_tokens   : {getattr(usage_info, 'completion_tokens_details', None)}")
        print(f"  usage.total_tokens       : {usage_info.total_tokens}")

    return {
        "model": "deepseek-reasoner",
        "mode": "reasoner",
        "reasoning_content": reasoning_content,
        "content": content,
        "chunk_count": chunk_count,
        "finish_reason": finish_reason,
        "seen_fields": list(seen_fields),
        "phase_switch_at": phase_switch_at,
        "usage": usage_info,
    }


# ══════════════════════════════════════════════════════════════════════════════
# 总结报告
# ══════════════════════════════════════════════════════════════════════════════
def print_summary(results: list):
    log("接口字段汇总报告（用于前端对接）")

    report = {
        "SSE_chunk_公共字段": {
            "chunk.id":      "str  – 本次请求唯一 ID（如 chatcmpl-xxx）",
            "chunk.object":  "str  – 固定值 'chat.completion.chunk'",
            "chunk.model":   "str  – 实际使用的模型名",
            "chunk.created": "int  – Unix 时间戳",
        },
        "chunk.choices[0] 字段": {
            "index":         "int  – 固定 0",
            "finish_reason": "str|None – None(流式中) / 'stop'(结束) / 'length'",
        },
        "chunk.choices[0].delta 字段": {
            "role":              "str|None – 首个 chunk 为 'assistant'，后续为 None",
            "content":          "str|None – 正文增量；思考阶段为 None 或 ''",
            "reasoning_content": "str|None – 思考链增量；仅 deepseek-reasoner 或 thinking 模式",
        },
        "末尾 usage chunk": {
            "说明":              "stream_options={'include_usage':True} 时，最后一个 chunk 携带",
            "usage.prompt_tokens":     "int",
            "usage.completion_tokens": "int",
            "usage.total_tokens":      "int",
        },
    }

    for section, fields in report.items():
        print(f"\n【{section}】")
        for k, v in fields.items():
            print(f"  {k:<35}: {v}")

    print("\n【各测试模式 delta 字段对比】")
    header = f"  {'模式':<30} {'content':<12} {'reasoning_content':<20} {'thinking':<12}"
    print(header)
    print("  " + "-" * 70)
    for r in results:
        fields = r.get("seen_fields", ["content"])
        has_content    = "content" in fields
        has_reasoning  = "reasoning_content" in fields
        has_thinking   = "thinking" in fields
        label = f"{r['model']} ({r['mode']})"
        mark = lambda b: "YES" if b else "---"
        print(f"  {label:<30} {mark(has_content):<12} {mark(has_reasoning):<20} {mark(has_thinking):<12}")

    print("""
【前端 SSE 处理建议】
  后端统一将 DeepSeek 的流式 chunk 转换为以下自定义 SSE 事件推送给前端：

    event: thinking
    data: {"delta": "..."}          ← 对应 delta.reasoning_content 的增量

    event: message
    data: {"delta": "..."}          ← 对应 delta.content 的增量

    event: done
    data: {"reasoning_content": "完整思考链", "content": "完整正文"}

  前端根据 event 类型决定渲染目标：
    thinking → ThinkingPanel
    message  → ChatWindow
    done     → 结束流、保存数据库
""")


# ══════════════════════════════════════════════════════════════════════════════
if __name__ == "__main__":
    results = []

    try:
        r1 = test_chat_stream()
        results.append(r1)
        time.sleep(1)
    except Exception as e:
        print(f"\n[ERROR] TEST 1 失败: {e}")

    try:
        r2 = test_chat_thinking_stream()
        results.append(r2)
        time.sleep(1)
    except Exception as e:
        print(f"\n[ERROR] TEST 2 失败: {e}")

    try:
        r3 = test_reasoner_stream()
        results.append(r3)
    except Exception as e:
        print(f"\n[ERROR] TEST 3 失败: {e}")

    print_summary(results)
