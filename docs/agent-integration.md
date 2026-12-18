# 接入 AI 编程助手 / Agent 框架

RevisionFlow 提供两种接入方式，任何 Agent 都能用：

| 方式 | 适用 | 文件 |
| --- | --- | --- |
| **MCP 服务**（推荐） | Claude Code、Codex、Cursor，以及支持 MCP 的 DeepSeek 系 Agent 框架 | `dist/revisionflow-mcp.mjs` |
| **命令行** | 不支持 MCP、但能执行命令的框架 | `dist/revisionflow-cli.mjs` |

配套的技能说明在 `skills/revisionflow/SKILL.md`，告诉 Agent 什么时候用、按什么流程用。

## 第一步：打包

```bash
npm install
npm run build:mcp
```

生成的两个 `.mjs` 文件已包含全部依赖，只需要 Node.js 20 以上即可运行，不依赖 `node_modules`。下文用 `<RF>` 代表 RevisionFlow 的目录，例如 `E:/workplace/projects/revisionflow`。

## MCP 工具一览

| 工具 | 作用 | 需要 Key |
| --- | --- | --- |
| `revisionflow_prepare` | 给反馈编号，返回分析规则和输出结构，由当前 Agent 自己分析 | 不需要 |
| `revisionflow_verify` | 逐字核验证据、修正编号和负责人、重算统计，可导出文件 | 不需要 |
| `revisionflow_analyze` | 调用 DeepSeek、OpenRouter 或自定义接口完成分析，并自动核验 | 需要 |
| `revisionflow_export` | 把报告导出为 Markdown、CSV 或 JSON | 不需要 |

**不配置任何 Key 也能用：** 由宿主 Agent（Claude、GPT、DeepSeek 都可以）自己分析，再交给 `revisionflow_verify` 核验。

## 环境变量（只在使用 `revisionflow_analyze` 时需要）

| 变量 | 说明 |
| --- | --- |
| `DEEPSEEK_API_KEY` | DeepSeek 的 Key；默认服务商就是 DeepSeek |
| `OPENROUTER_API_KEY` | OpenRouter 的 Key |
| `REVISIONFLOW_PROVIDER` | 默认服务商：`deepseek`、`openrouter` 或 `custom` |
| `REVISIONFLOW_MODEL` | 默认模型名称 |
| `REVISIONFLOW_BASE_URL`、`REVISIONFLOW_API_KEY`、`REVISIONFLOW_MODE` | 自定义的 OpenAI 兼容接口，例如公司内网模型、vLLM、Ollama（`http://localhost:11434/v1`）。`REVISIONFLOW_MODE` 可选 `json_object` 或 `json_schema` |

## Claude Code

```bash
claude mcp add revisionflow -s user -e DEEPSEEK_API_KEY=你的Key -- node <RF>/dist/revisionflow-mcp.mjs
```

不用 DeepSeek 分析时，去掉 `-e ...` 即可。安装技能：把 `skills/revisionflow` 整个目录复制到 `~/.claude/skills/`。

## Codex

在 `~/.codex/config.toml` 中加入：

```toml
[mcp_servers.revisionflow]
command = "node"
args = ["<RF>/dist/revisionflow-mcp.mjs"]
env = { DEEPSEEK_API_KEY = "你的Key" }
```

安装技能：把 `skills/revisionflow` 复制到 `~/.codex/skills/`。

## DeepSeek 系 Agent 框架及其他 MCP 客户端

大多数框架使用下面这种 `mcpServers` 配置格式（具体文件位置以框架文档为准）：

```json
{
  "mcpServers": {
    "revisionflow": {
      "command": "node",
      "args": ["<RF>/dist/revisionflow-mcp.mjs"],
      "env": { "DEEPSEEK_API_KEY": "你的Key" }
    }
  }
}
```

- 框架本身就运行在 DeepSeek 模型上时，推荐 `prepare` + `verify` 的用法，不需要再配 Key：分析由 DeepSeek 完成，核验由 RevisionFlow 完成。
- 框架支持 Agent Skills（`SKILL.md`）时，把 `skills/revisionflow` 放进它的技能目录。
- 不支持技能的框架，可以把 `SKILL.md` 的"流程"和"硬性规则"两节放进系统提示词。

## 命令行（不支持 MCP 时）

```bash
node <RF>/dist/revisionflow-cli.mjs prepare --input job.json
node <RF>/dist/revisionflow-cli.mjs verify  --input job.json --report report.json --out 修改计划.md
node <RF>/dist/revisionflow-cli.mjs analyze --input job.json --provider deepseek --out 修改计划.csv --format csv
```

`verify` 有未核验项时退出码为 1，方便在脚本里判断。
