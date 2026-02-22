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
    status: pending
  - id: p4-frontend-thinking-live
    content: "[Phase 4] 前端对接推理模式：Thinking Panel 实时渲染 reasoning_content，完成后折叠并展示最终回复"
    status: pending
  - id: p4-model-switch
    content: "[Phase 4] 实现对话模式/推理模式切换：前端开关控制，后端路由到不同 DeepSeek 服务"
    status: pending
  - id: p4-e2e-test
    content: "[Phase 4] 端到端联调验证：两种模式均可正常流式输出，思考过程正确展示"
    status: pending
isProject: false
---

# ChatGPT-like 对话问答系统规划（DeepSeek 版）

## 技术架构总览

```mermaid
flowchart TB
    subgraph client [前端 Next.js]
        Login[登录页]
        Sidebar[会话侧边栏]
        ChatWindow[对话窗口]
        ThinkingPanel[思考过程面板]
        ModeSwitch[模式切换开关]
    end

    subgraph server [后端 FastAPI]
        AuthRouter[认证路由]
        ConvRouter[会话路由]
        MsgRouter[消息路由]
        ChatSvc[deepseek-chat 服务]
        ReasonerSvc[deepseek-reasoner 服务]
    end

    subgraph storage [存储层]
        DB[(SQLite)]
    end

    subgraph ai [DeepSeek AI]
        DSChat[deepseek-chat\n普通对话]
        DSReasoner[deepseek-reasoner\n推理模式]
    end

    client -->|HTTP + EventSource SSE| server
    server --> storage
    MsgRouter -->|对话模式| ChatSvc --> DSChat
    MsgRouter -->|推理模式| ReasonerSvc --> DSReasoner
    DSReasoner -->|reasoning_content\n思考链| ThinkingPanel
    DSReasoner -->|content\n最终回复| ChatWindow
    DSChat -->|content| ChatWindow
```



## 技术选型

- **前端**: Next.js 14 (App Router) + TypeScript + Tailwind CSS + shadcn/ui
- **后端**: Python FastAPI + SQLAlchemy ORM
- **数据库**: SQLite
- **实时通信**: Server-Sent Events (SSE) 流式输出
- **AI 模型**: DeepSeek API（兼容 OpenAI SDK 格式）
- **认证**: JWT（用户名/密码）

---

## 数据库设计

```
users              conversations           messages
──────────         ──────────────────      ──────────────────────────
id                 id                      id
username           user_id (FK)            conversation_id (FK)
password_hash      title                   role (user/assistant)
created_at         mode (chat/reasoner)    content
                   created_at              reasoning_content
                   updated_at              created_at
```

> `messages.reasoning_content` 存储 deepseek-reasoner 返回的思考链，普通对话模式下为空。

---

## 目录结构

```
L1/
├── frontend/
│   ├── app/
│   │   ├── page.tsx                  # 重定向到 /chat
│   │   ├── login/page.tsx
│   │   └── chat/
│   │       ├── layout.tsx            # 侧边栏 + 主区域布局
│   │       └── [id]/page.tsx
│   ├── components/
│   │   ├── Sidebar.tsx               # 会话列表
│   │   ├── ChatWindow.tsx            # 消息滚动区
│   │   ├── MessageBubble.tsx         # 单条消息气泡
│   │   ├── ThinkingPanel.tsx         # 思考过程折叠面板
│   │   ├── InputBox.tsx              # 输入框 + 发送/停止
│   │   └── ModelModeSwitch.tsx       # 对话/推理模式切换
│   └── lib/
│       ├── api.ts                    # 封装后端 REST 请求
│       └── useSSE.ts                 # SSE 流式接收 Hook
│
├── backend/
│   ├── main.py
│   ├── routers/
│   │   ├── auth.py
│   │   ├── conversations.py
│   │   └── messages.py
│   ├── models.py
│   ├── schemas.py
│   ├── services/
│   │   ├── deepseek_chat.py          # deepseek-chat 流式封装
│   │   └── deepseek_reasoner.py      # deepseek-reasoner 流式封装（含 reasoning_content）
│   └── requirements.txt
│
└── .env.example
```

---

## SSE 数据协议设计

后端通过 SSE 向前端推送两种事件类型，前端按 `event` 字段区分渲染目标：

```
# 推理模式下的思考链片段 → 渲染到 ThinkingPanel
event: thinking
data: {"delta": "让我先分析这道题..."}

# 最终回复片段 → 渲染到 ChatWindow
event: message
data: {"delta": "根据分析，答案是..."}

# 流结束信号
event: done
data: {"reasoning_content": "完整思考链", "content": "完整回复"}
```

---

## 开发阶段规划

### Phase 1 — 初始化 & 接口健康验证

**目标**: 前后端项目跑通，确认互相可以通信。

**后端**:

- 初始化 FastAPI 项目，配置 SQLAlchemy + SQLite，生成数据库表
- 暴露 `GET /api/health` 返回 `{"status": "ok", "timestamp": "..."}`
- 启动服务，默认监听 `http://localhost:8000`

**前端**:

- 初始化 Next.js 14 项目，配置 Tailwind CSS + shadcn/ui
- 创建一个简单的健康状态页，启动时调用 `GET /api/health`
- 页面显示后端连通状态（绿色 Connected / 红色 Disconnected + 错误信息）

**验收标准**: 前端页面显示「后端连接正常」，控制台无报错。

---

### Phase 2 — 前端 UI 全量开发（使用 Mock 数据）

**目标**: 完成所有界面组件，视觉和交互效果达到目标状态，不依赖真实后端。

**主布局**:

- 左侧 `Sidebar`：Mock 会话列表，支持新建/重命名/删除/切换（纯状态操作）
- 右侧 `ChatWindow`：消息滚动区，自动滚到底部

**消息展示**:

- `MessageBubble`：用户消息靠右（蓝色），AI 消息靠左（白色/灰色）
- `react-markdown` + `react-syntax-highlighter` 渲染 Markdown 和代码块
- 代码块右上角「复制」按钮

**思考过程面板** (`ThinkingPanel`):

- 位于 AI 消息气泡上方
- 默认展开，显示「思考中...」动效（旋转图标 + 省略号）
- 思考完成后可点击折叠/展开，折叠后显示「查看思考过程」
- 内容区用浅灰色背景、等宽字体渲染思考链文本

**底部输入区** (`InputBox`):

- 多行文本框，`Enter` 发送，`Shift+Enter` 换行
- 右侧「发送」按钮，生成中变为「停止」按钮（红色）
- 左侧 `ModelModeSwitch`：Toggle 切换「对话模式」/「推理模式」

**登录页**:

- 居中卡片，用户名 + 密码输入 + 登录按钮
- 表单校验（非空、密码最小长度）

**验收标准**: 所有 UI 组件用 Mock 数据正常渲染，交互状态正确切换。

---

### Phase 3 — 后端开发 & 联调对话模式

**目标**: 完成后端全部接口，前端替换 Mock 数据，对话模式（deepseek-chat）端到端跑通。

**认证模块**:

- `POST /api/auth/register` — 注册，密码 bcrypt 加密
- `POST /api/auth/login` — 登录，返回 JWT
- JWT 中间件保护所有非 health 接口

**会话模块**:

- `GET /api/conversations` — 列表
- `POST /api/conversations` — 新建（`mode` 字段：chat / reasoner）
- `PATCH /api/conversations/{id}` — 重命名
- `DELETE /api/conversations/{id}` — 删除

**消息模块**:

- `GET /api/conversations/{id}/messages` — 获取历史
- `POST /api/conversations/{id}/messages` — 发送消息，流式 SSE 返回

**deepseek-chat 服务** (`services/deepseek_chat.py`):

- 使用 `openai` SDK，`base_url` 设为 DeepSeek API 地址
- 携带历史消息上下文，`stream=True`
- 逐 token 以 `event: message` 推送，结束时发 `event: done`

**前端联调**:

- 替换登录、会话列表、历史消息的 Mock 数据为真实 API
- `useSSE` Hook 对接 `POST /api/conversations/{id}/messages`，解析 `event: message` 渲染到 `ChatWindow`

**验收标准**: 登录后可新建会话，发送消息，看到 deepseek-chat 流式回复。

---

### Phase 4 — 集成 DeepSeek 推理模式 & 端到端联调

**目标**: 接入 deepseek-reasoner，前端实时展示思考过程，两种模式均完整可用。

**deepseek-reasoner 服务** (`services/deepseek_reasoner.py`):

- 同样使用 `openai` SDK，模型名改为 `deepseek-reasoner`
- 流式解析时区分两个字段：
  - `chunk.choices[0].delta.reasoning_content` → 推送 `event: thinking`
  - `chunk.choices[0].delta.content` → 推送 `event: message`
- 流结束时推送 `event: done`，携带完整 `reasoning_content` 和 `content` 供存库

**后端路由**:

- `POST /api/conversations/{id}/messages` 根据会话 `mode` 字段分发到不同 Service

**前端对接推理模式**:

- `useSSE` Hook 新增对 `event: thinking` 的处理：实时追加到 `ThinkingPanel` 内容
- 收到 `event: done` 后，`ThinkingPanel` 关闭「思考中」动效，内容可折叠
- 模式切换开关创建会话时传入 `mode` 参数

**端到端验收**:

- 对话模式：无 ThinkingPanel，直接流式显示回复
- 推理模式：ThinkingPanel 实时滚动显示思考链 → 思考结束折叠 → 最终回复流式渲染

