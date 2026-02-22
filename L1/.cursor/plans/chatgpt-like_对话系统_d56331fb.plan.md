---
name: ChatGPT-like 对话系统
overview: 构建一个接入 DeepSeek 模型的对话问答系统，同时支持对话模式（deepseek-chat）和推理模式（deepseek-reasoner），并展示模型思考过程。
todos:
  - id: p1-backend-init
    content: "[Phase 1] 初始化 FastAPI 项目，配置 SQLAlchemy + SQLite，创建数据库模型，暴露 GET /api/health 健康检查接口"
    status: completed
  - id: p1-frontend-init
    content: "[Phase 1] 初始化 Next.js 14 项目，配置 Tailwind CSS + shadcn/ui，创建基础页面骨架"
    status: completed
  - id: p1-health-test
    content: "[Phase 1] 前端调用后端 /api/health 接口并展示连通状态，验证前后端通信正常"
    status: completed
  - id: p2-ui-layout
    content: "[Phase 2] 实现主布局：左侧会话列表侧边栏 + 右侧对话区域（纯 UI，使用 Mock 数据）"
    status: completed
  - id: p2-ui-chat
    content: "[Phase 2] 实现对话消息区：用户气泡、AI 气泡、Markdown 渲染、代码高亮、代码块复制"
    status: completed
  - id: p2-ui-thinking
    content: "[Phase 2] 实现「思考过程」展示组件：可折叠的 Thinking Panel，流式逐字渲染思考链"
    status: completed
  - id: p2-ui-input
    content: "[Phase 2] 实现底部输入框：Enter 发送、Shift+Enter 换行、停止生成按钮、模型切换开关"
    status: completed
  - id: p2-ui-login
    content: "[Phase 2] 实现登录页面 UI（含表单校验）"
    status: completed
  - id: p3-backend-auth
    content: "[Phase 3] 实现认证模块：注册/登录接口 + JWT 中间件"
    status: completed
  - id: p3-backend-conv
    content: "[Phase 3] 实现会话 CRUD 接口（列表、新建、重命名、删除）及消息历史接口"
    status: completed
  - id: p3-backend-deepseek-chat
    content: "[Phase 3] 封装 deepseek-chat 服务：携带上下文历史，流式 SSE 返回 content"
    status: completed
  - id: p3-backend-connect-frontend
    content: "[Phase 3] 将前端 Mock 数据替换为真实后端接口，联调登录 + 会话管理"
    status: completed
  - id: p4-deepseek-reasoner
    content: "[Phase 4] 集成 deepseek-reasoner 推理接口：SSE 流中区分 reasoning_content 与 content，分别推送给前端"
    status: completed
  - id: p4-frontend-thinking-live
    content: "[Phase 4] 前端对接推理模式：Thinking Panel 实时渲染 reasoning_content，完成后折叠并展示最终回复"
    status: completed
  - id: p4-model-switch
    content: "[Phase 4] 实现对话模式/推理模式切换：前端开关控制，后端路由到不同 DeepSeek 服务"
    status: completed
  - id: p4-e2e-test
    content: "[Phase 4] 端到端联调验证：两种模式均可正常流式输出，思考过程正确展示"
    status: completed
isProject: false
---

# ChatGPT-like 对话问答系统规划（DeepSeek 版）

> **项目状态：全部 Phase 已完成（Phase 1 ~ Phase 4）**
> 代码已推送至 GitHub：`git@github.com:moderniamarian/vibe_coding.git`

---

## 技术架构总览

```mermaid
flowchart TB
    subgraph client [前端 Next.js 14]
        Login[登录页 / 注册]
        Sidebar[会话侧边栏]
        ChatWindow[对话窗口]
        ThinkingPanel[思考过程面板]
        ModeSwitch[模式切换开关]
    end

    subgraph server [后端 FastAPI]
        AuthRouter[认证路由\nPOST /register /login]
        ConvRouter[会话路由\nGET/POST/PATCH/DELETE]
        MsgRouter[消息路由\nGET/POST SSE]
        ChatSvc[deepseek_chat.py\n对话模式]
        ReasonerSvc[deepseek_reasoner.py\n推理模式]
    end

    subgraph storage [存储层]
        DB[(SQLite\nchat.db)]
    end

    subgraph ai [DeepSeek API]
        DSChat[deepseek-chat\n普通对话]
        DSReasoner[deepseek-chat\n+ thinking enabled\n推理模式]
    end

    client -->|JWT Bearer + fetch SSE| server
    server --> storage
    MsgRouter -->|conv.mode = chat| ChatSvc --> DSChat
    MsgRouter -->|conv.mode = reasoner| ReasonerSvc --> DSReasoner
    DSReasoner -->|event: thinking\nreasoning_content| ThinkingPanel
    DSReasoner -->|event: message\ncontent| ChatWindow
    DSChat -->|event: message\ncontent| ChatWindow
```



---

## 技术选型


| 层级          | 技术                                                     |
| ----------- | ------------------------------------------------------ |
| 前端框架        | Next.js 14 (App Router) + TypeScript                   |
| UI 组件       | Tailwind CSS + shadcn/ui                               |
| Markdown 渲染 | react-markdown + remark-gfm + react-syntax-highlighter |
| 状态管理        | React Context API（ChatContext）                         |
| 后端框架        | Python FastAPI                                         |
| ORM         | SQLAlchemy 2.0（async）                                  |
| 数据库         | SQLite（aiosqlite）                                      |
| 实时通信        | Server-Sent Events（SSE）—— fetch + ReadableStream       |
| AI 模型       | DeepSeek API（openai SDK 兼容格式）                          |
| 认证          | JWT（python-jose） + bcrypt（passlib）                     |


---

## 数据库设计

```
users              conversations           messages
──────────         ──────────────────      ──────────────────────────
id                 id                      id
username           user_id (FK)            conversation_id (FK)
password_hash      title                   role (user / assistant)
created_at         mode (chat/reasoner)    content
                   created_at              reasoning_content (nullable)
                   updated_at              created_at
```

> `messages.reasoning_content`：推理模式下存储思考链全文，对话模式下为 NULL。

---

## 目录结构（实际交付）

```
L1/
├── .env.example                          # 环境变量模板（不含真实密钥）
├── .gitignore
│
├── backend/
│   ├── .env                              # 实际密钥（已加入 .gitignore）
│   ├── requirements.txt
│   ├── config.py                         # pydantic-settings 配置加载
│   ├── database.py                       # SQLAlchemy async 引擎 + 初始化
│   ├── models.py                         # User / Conversation / Message ORM
│   ├── schemas.py                        # Pydantic 请求/响应 Schema
│   ├── auth_utils.py                     # JWT 签发/验证 + bcrypt + get_current_user
│   ├── main.py                           # FastAPI 入口，注册路由，CORS
│   ├── routers/
│   │   ├── auth.py                       # POST /api/auth/register|login
│   │   ├── conversations.py              # GET/POST/PATCH/DELETE /api/conversations
│   │   └── messages.py                   # GET|POST /api/conversations/{id}/messages
│   └── services/
│       ├── deepseek_chat.py              # 对话模式：stream_chat()
│       └── deepseek_reasoner.py          # 推理模式：stream_reasoner()
│
└── frontend/
    ├── app/
    │   ├── page.tsx                      # 重定向到 /chat
    │   ├── login/page.tsx                # 登录/注册页
    │   └── chat/
    │       ├── layout.tsx                # ChatShell（鉴权 + ChatProvider）
    │       ├── page.tsx                  # 自动跳转第一个会话
    │       └── [id]/page.tsx             # 会话详情（懒加载消息）
    ├── components/
    │   ├── ChatShell.tsx                 # 客户端鉴权守卫 + Provider 包裹
    │   ├── Sidebar.tsx                   # 会话列表（新建/重命名/删除/切换）
    │   ├── ChatWindow.tsx                # 消息滚动区 + 自动跟随
    │   ├── MessageBubble.tsx             # 单条消息气泡 + Markdown
    │   ├── ThinkingPanel.tsx             # 思考过程折叠面板（自动折叠）
    │   ├── InputBox.tsx                  # 输入框 + 发送/停止 + 模式边框
    │   └── ModelModeSwitch.tsx           # 对话/推理 Toggle
    ├── context/
    │   └── ChatContext.tsx               # 全局状态（会话/消息/流式/模式）
    └── lib/
        ├── api.ts                        # REST + SSE fetch 封装
        └── utils.ts                      # cn() Tailwind 工具函数
```

---

## SSE 数据协议

后端通过 SSE 向前端推送，前端按 `event` 字段区分渲染目标：

```
# 推理模式思考链片段 → 追加到 ThinkingPanel
event: thinking
data: {"delta": "让我先分析这道题..."}

# 正文片段 → 追加到 ChatWindow
event: message
data: {"delta": "根据分析，答案是..."}

# 流结束 → 持久化 + 更新消息最终状态
event: done
data: {"reasoning_content": "完整思考链", "content": "完整回复"}

# 异常（可选）
event: error
data: {"detail": "错误信息"}
```

---

## 核心交互流程

### 推理模式消息流

```
用户发送消息
    │
    ▼
POST /api/conversations/{id}/messages
    │
    ├─ 保存用户消息到 DB
    ├─ 加载历史上下文
    └─ stream_reasoner(messages)
            │
            ├─ delta.reasoning_content → event: thinking → ThinkingPanel 展开追加
            │
            ├─ delta.content → event: message → ThinkingPanel 自动折叠，正文开始渲染
            │
            └─ 流结束 → event: done → 保存 AI 消息（含 reasoning_content）到 DB
```

### 模式切换逻辑

```
用户点击 ModelModeSwitch
    │
    ├─ setCurrentMode(mode)           — 更新 UI toggle
    ├─ 更新 conv.mode（本地状态）
    └─ PATCH /api/conversations/{id}  — 持久化到 DB
            │
            └─ 下次发消息时后端读取 conv.mode，路由到正确 Service
```

---

## 开发阶段完成情况

### ✅ Phase 1 — 初始化 & 接口健康验证

- FastAPI 项目初始化，SQLAlchemy + SQLite，数据库表自动建立
- `GET /api/health` 接口上线
- Next.js 14 前端初始化，Tailwind CSS + shadcn/ui 配置完成
- 前端健康状态页验证前后端通信

### ✅ Phase 2 — 前端 UI 全量开发（Mock 数据）

- 主布局：左侧会话侧边栏 + 右侧对话区
- 消息气泡、Markdown 渲染、代码高亮、复制按钮
- ThinkingPanel：流式思考链展示、可折叠
- InputBox：Enter 发送、Shift+Enter 换行、停止生成
- ModelModeSwitch：对话/推理切换 Toggle
- 登录页：注册/登录切换、表单校验

### ✅ Phase 3 — 后端开发 & 联调对话模式

- 认证：`POST /api/auth/register` + `/login`，bcrypt + JWT
- 会话 CRUD：列表、新建、重命名/改模式（PATCH）、删除
- 消息：历史查询 + SSE 流式发送（event: message/done）
- DeepSeek Chat 服务：上下文历史携带，流式输出
- 前端全量替换 Mock：登录、会话管理、消息流对接
- AbortController 实现停止生成；懒加载消息历史

### ✅ Phase 4 — DeepSeek 推理模式 & 端到端联调

- 拆分 `deepseek_chat.py`（对话）和 `deepseek_reasoner.py`（推理）
- 推理模式：`deepseek-chat` + `extra_body={"thinking":{"type":"enabled"}}`
- 后端按 `conv.mode` 路由到对应 Service
- ThinkingPanel 自动折叠：思考结束 → 面板折叠 → 正文流式输出
- 模式 Toggle 持久化写库，导航/刷新后保持同步
- 输入框推理模式显示紫色边框视觉区分

---

## 关键实现说明

### DeepSeek 模型接入

按照实测字段规范（`test_deepseek_api.py`），统一使用 `deepseek-chat` 模型名：


| 模式   | 参数                                           | 思考链字段                     |
| ---- | -------------------------------------------- | ------------------------- |
| 对话模式 | 无额外参数                                        | 无                         |
| 推理模式 | `extra_body={"thinking":{"type":"enabled"}}` | `delta.reasoning_content` |


> `delta.thinking` 字段不存在，实际字段为 `delta.reasoning_content`。

### 前端 SSE 解析

使用 `fetch` + `ReadableStream`（非 `EventSource`），原因：

- `EventSource` 不支持 POST 请求
- `EventSource` 不支持自定义 `Authorization` Header

