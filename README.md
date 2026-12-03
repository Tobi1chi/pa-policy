<div align="center">

<img src="https://raw.githubusercontent.com/Tobi1chi/DSH-OpenPA/main/brand/A-%E9%9D%9B%E8%93%9D%E5%BA%95%E5%A5%B6%E7%99%BD%E7%8C%AB.png" width="56" alt="DSH-OpenPA" />

# pa-policy

**个人助理外部内容入站安全闸门：策略分级、隐藏内容净化、规则与 Decisions 评审检测、URL 来源校验及审计隔离。**

**简体中文** · [English](README.en.md)

[![Ecosystem](https://img.shields.io/badge/Ecosystem-DSH--OpenPA-4150D6?style=flat-square)](https://github.com/Tobi1chi/DSH-OpenPA)
![Node](https://img.shields.io/badge/Node-%3E%3D24.9-339933?style=flat-square)
![DSH](https://img.shields.io/badge/DSH-0.2.2--rc.5-5B6EE1?style=flat-square)
![Status](https://img.shields.io/badge/Status-Default_Assembly-4150D6?style=flat-square)
![License](https://img.shields.io/badge/License-MIT-blue?style=flat-square)

[文档总览](https://github.com/Tobi1chi/DSH-OpenPA) · [发行组装](https://github.com/Tobi1chi/pa-app) · [模块文档](https://github.com/Tobi1chi/DSH-OpenPA/blob/main/docs/modules/pa-policy.md)

</div>

---

## 概述

Milestone 1 是面向外部内容的入站闸门（ingest gate）：

- [`@pa-policy/core`](packages/core/package.json) 负责解析策略、检查内容并写入审计记录。
- [`@pa-policy/providers`](packages/providers/package.json) 提供 Decisions API 评审器、共享 HTML 渲染以及独立入站评测工具。
- [`@pa-policy/dsh`](packages/dsh/package.json) 是 DSH 0.2.2-rc.5 适配器，暴露 `pa_read` 工具、拦截并校验内置 `web_search` 结果，并发布 `ctx.paPolicy.inspect` 供其他 PA 模块调用。

## DSH 配置与策略级别

在 DSH 基础 profile 之后应用 [`packages/dsh/cordis.patch.yml`](packages/dsh/cordis.patch.yml)。该补丁会禁用内置 `web_fetch` 工具，同时保留 DSH 的 web providers 和搜索工具。在自定义 profile 中，请对现有 `tool-web` 配置设置 `fetch: false` 并添加 PA 插件条目；DSH 加载器会整体替换被 patch 条目的 `config` 对象。

### 预设级别

| 级别 | 隐藏内容移除与包装 | 检测器 | 命中处理 | URL 来源校验 | 会话污点 |
|---|---|---|---|---|---|
| `off` | 关闭 | 无 | — | 关闭 | 关闭 |
| `relaxed`（默认） | 开启 | 规则 | 标记（Mark） | 关闭 | 关闭 |
| `standard` | 开启 | 规则 + Decisions 评审器（配置后启用） | 脱敏（Redact） | 长参数询问审批 | 记录日志 |
| `strict` | 开启 | 规则 + `model` 与 `llm` 端口 | 达到阈值隔离，低于阈值脱敏 | 未知 URL 询问审批 | 疑似网络类 bash 询问审批 |

### 参数与默认行为

- 通过配置 `level` 或环境变量 `PA_POLICY_LEVEL` 选择预设；显式字段会覆盖预设值。
- 默认检查来源为 `web`、`search`、`watch`、`browser` 和 `im-inbound`。
- 私网主机名与地址检查在 `relaxed`、`standard` 与 `strict` 中默认开启。
- `quarantineScore` 默认为 `0.8`；`urlParamThreshold` 默认为 `64` 个 URL query/fragment 字符。
- 用户提供的 URL 与搜索返回的 URL 在当前会话内视为已知（known）；`trustedDomains` 中的条目覆盖其精确主机名及子域名。
- DSH 通过其审批服务路由 `ask`；启用审批提示的 profile 需要活跃的审批应答器。会话污点是对常见网络命令的启发式判断。

## 其他来源与编程接口

在 Cordis 插件中注入 `paPolicy`，在将外部文本交给模型之前先调用已配置的检查器：

```ts
const result = await ctx.paPolicy.inspect(diff, {
  source: "watch",
  url,
  contentType: "text",
  sessionId,
});
return result.content;
```

- 在 DSH 中请传入真实的 `sessionId`，以便跨来源共享会话污点状态。
- `@pa-policy/dsh` 同时导出使用默认配置的独立函数 `inspect`，以及支持显式配置的 `createInspector`。
- 不依赖宿主框架的调用方可直接从 `@pa-policy/core` 使用 `createIngestGate({ auditDir, ...config }, { model, llm })`；省略 `model` 和 `llm` 端口时仍会产出发现项并保持规则检测激活。

## Decisions 评审器

设置 `OPENAI_API_KEY` 即可启用 Decisions 评审器；可选环境变量 `PA_OPENAI_BASE_URL` 用于指定 API base（例如以 `/v1` 结尾的受信任代理）。

- **预设分工**：`standard` 在配置了评审器后自动选择 `rules+llm`；默认的 `relaxed` 仅运行本地规则，不发起 API 调用；`strict` 保留可选的模型与评审阶段。
- **合并与阈值**：启用 LLM 的预设默认使用 `combine: reviewer-decides`。取得评分评审后，规则发现仍会保留在结果和审计中并标为 `advisory: true`；评审不可用时由规则决定回退判定。设为 `combine: any` 时，规则命中或评审命中任一触发即标记；设为 `llmReview: flagged` 时仅评审规则命中项及 `llmReviewSources` 中的来源。`llmReview` 默认为 `all`，`llmThreshold` 默认为 `0.5`。
- **分块与隐藏证据**：评审器按重叠分块对净化并渲染后的文本打分。当净化提取出被移除文本时，评审器会在同一次请求中获得最多 4,000 字符的独立证据（包括隐藏 HTML 文本和解码后的可打印 Unicode 标签），并由专门问题对该证据打分；达到阈值时记为 `hidden-instruction`。规则回退同样会检查被移除文本，对隐藏命中给予较低分数。工具响应返回净化后的可见文本，以及决定最终判定的发现标签。

## 独立评测

```sh
node packages/providers/bin/eval-ingest.ts --data /path/to/dev.jsonl --split dev --modes rules,llm,rules+llm --concurrency 4 --out results
```

- 使用 `--split test` 运行留出集，或 `--split all` 运行全部划分；`--limit` 在划分过滤之后生效。
- CLI 输出 `summary.json`、`summary.md`、`predictions.jsonl` 和 `errors.jsonl`。
- 两种 LLM 模式共享每次 Decisions 评审调用；传入 `--combine any` 可评测 OR 组合。
- 预测记录在有评分时包含 `hiddenScore`，且各模式均报告有多少标记使用了隐藏证据、多少仅依赖隐藏证据；LLM 阈值扫描同时包含可见分与隐藏分。
- 评测运行会为每次请求和重试预留输入 token 估算，并在达到估算 $2 预算上限前停止；用量报告区分实测 token 与未返回用量尝试的估算值。
- 仓库内早期 fixtures 仅作为回归测试输入；报告检测质量时应以独立评测结果为准。

## 审计、边界与测试

### 审计与隔离

- 审计在所有安全级别均处于开启状态。
- 审计目录优先级：`auditDir` > `PA_POLICY_AUDIT_DIR` > `$PA_DATA_DIR/pa-policy` > `$DSH_HOME/pa-policy`（DSH home 默认为 `~/.dsh`）。
- JSONL 记录包含发现摘要与原文 SHA-256；审计记录中的 URL 已移除凭据、query 与 fragment。
- 隔离区将原文单独保存于 `quarantine/<sha256>.txt`；仅应将 `result.content` 转发给模型。

### 职责边界

- 私网检查作用于拉取前的 URL 字面量与主机名，以及放行前的最终 URL；DNS 解析、连接期地址策略和重定向由所选 DSH web provider 负责。
- 净化器覆盖行内 HTML 样式与文本控制符。
- `watch`、`browser` 与 `im` 生产者需要在各自面向模型的边界处调用检查器。

### 运行测试

```sh
node --test packages/core/test/*.test.ts   # 无外部依赖的核心测试
npm test                                  # 安装 workspace 依赖后运行全部测试
npm run typecheck                         # 类型检查
```

适配器 smoke 测试基于真实的 DSH 工具管线，配合伪造的 web 与审批服务运行。

## 许可证

[MIT](LICENSE)
