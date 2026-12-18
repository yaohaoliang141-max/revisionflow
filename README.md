# RevisionFlow（客户修改计划工具）

> 把零散、重复、互相矛盾的客户反馈，整理成一份**每条都有原文证据、并经过逐字核验**的修改计划。

适合视频、设计、广告、网站和软件外包团队。客户的意见散落在邮件、微信、会议纪要和文件批注里，RevisionFlow 帮你理清楚：该改什么、谁来改、哪些意见互相冲突、开工前必须先问客户什么。

有三种用法：

1. **网页工作台**：粘贴反馈或导入文件，选择 DeepSeek 或 OpenRouter，一键生成报告，可编辑后导出。
2. **MCP 工具**：接入 Claude Code、Codex、DeepSeek 系 Agent 框架等，让 AI 助手直接调用。
3. **命令行**：给不支持 MCP 的框架或自动化脚本使用。

## 截图

![工作台](public/screenshots/workspace.png)

![示例报告](public/screenshots/sample-report.png)

## 快速体验

```bash
npm install
npm run dev
```

打开 `http://localhost:3000`，点击 **查看示例报告**，无需 API Key。

## 功能

- 项目背景与团队名单；负责人只能从名单中选择
- 多条反馈来源，稳定编号（F001、F002…）；浏览器本地解析 TXT、Markdown、CSV、DOCX
- 模型可选：**DeepSeek**（默认）、**OpenRouter**（GPT、Claude、Gemini 等），也可由部署者配置**内网或本地模型**
- 输出 6 部分：修改任务、重复意见、矛盾意见、待澄清问题、摘要、客户回复邮件
- **证据逐字核验**：每条任务的引用都会和原文比对，找不到的标为"未核验"、降为"待澄清"，并压低置信度
- 统计数字根据任务列表实时计算，手动修改后自动更新
- 导出 CSV（Excel 直接打开、防公式注入）、Markdown 和 JSON
- 输出被截断、结构不合格时给出明确提示；DeepSeek 模式下会自动让模型修正一次

## 证据核验是怎么做的

模型可能"编造"一句客户没说过的话作为证据。RevisionFlow 不信任模型的自我报告，在服务端逐条检查：

| 检查项 | 不通过时的处理 |
| --- | --- |
| 证据原文是否真的出现在对应反馈中（忽略空格、全半角标点和大小写） | 标为"未核验"，状态改为"待澄清"，置信度不高于 30% |
| 引用的反馈编号是否存在 | 移除不存在的编号 |
| 负责人是否在团队名单中 | 改为"未分配" |
| 已确认、待澄清、受阻的数量 | 一律按任务列表重新计算 |

## 模型设置

| 服务商 | 默认模型 | 结构化方式 |
| --- | --- | --- |
| DeepSeek | `deepseek-chat` | JSON 模式 + 程序校验 + 一次自动修复 |
| OpenRouter | `openai/gpt-4o-2024-08-06` | 严格 JSON Schema |
| 自定义接口 | 由部署者配置 | 可选上述两种 |

Key 由用户在页面上填写，只用于当次请求，不会写入数据库、文件、Cookie 或浏览器存储。

### 部署者可选的环境变量

| 变量 | 说明 |
| --- | --- |
| `REVISIONFLOW_BASE_URL` | 开启"自定义接口"，填写 OpenAI 兼容地址，例如 `http://内网地址/v1` |
| `REVISIONFLOW_API_KEY` | 自定义接口的 Key。填写后，用户可以不填 Key 直接使用，适合内网部署；公网部署请不要设置 |
| `REVISIONFLOW_MODEL` / `REVISIONFLOW_MODE` | 自定义接口的模型名称，以及 `json_object` 或 `json_schema` |
| `REVISIONFLOW_RATE_LIMIT_PER_MIN` | 每个 IP 每分钟最多分析几次，默认 10 |

出于安全考虑，自定义接口的地址只能由部署者通过环境变量设置，页面上不能填写任意地址。

## 接入 Claude Code、Codex 和 DeepSeek Agent

```bash
npm run build:mcp
```

然后按 [docs/agent-integration.md](docs/agent-integration.md) 配置。不配置任何 Key 也能用：由宿主 Agent 自己分析，RevisionFlow 负责核验和导出。技能说明在 [skills/revisionflow/SKILL.md](skills/revisionflow/SKILL.md)。

## 限制

| 项目 | 限制 |
| --- | --- |
| 单个文件 | 最大 5 MB |
| 反馈来源 | 最多 10 个 |
| 反馈总字数 | 最多 8 万字 |
| 单次请求体 | 最大 1 MB |

暂不支持：PDF/图片/音视频解析、账号与项目保存、多人协作、第三方平台集成。

## 开发命令

```bash
npm run lint
npm run typecheck
npm run test        # 单元测试 + MCP 端到端测试
npm run test:e2e    # 浏览器端到端测试
npm run build
npm run build:mcp
```

本机已安装 Chrome 时，可以用 `PW_CHANNEL=chrome npm run test:e2e`，省去下载 Playwright 浏览器。

注意：在 exFAT 格式的磁盘上执行 `npm run build`，会因 Node 的 readlink 兼容问题报 `EISDIR`。请在 NTFS、APFS 或 ext4 磁盘上构建，开发模式不受影响。

## 路线图

- PDF、截图批注、视频时间码导入
- 项目保存与多轮修改对比（上一轮的任务这次改完没有）
- 飞书、企业微信、钉钉的导入与任务同步
- 客户确认页面

## 许可证

[MIT](LICENSE)

## 免责声明

RevisionFlow 只整理用户提供的项目反馈，不能代替项目判断、客户确认或法律审查。
