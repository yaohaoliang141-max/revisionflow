#!/usr/bin/env node
/**
 * RevisionFlow MCP 服务（stdio）。可接入 Claude Code、Codex、DeepSeek 系 Agent 框架等任何支持 MCP 的客户端。
 *
 * 两种用法：
 * 1. 不需要额外 Key：revisionflow_prepare 拿到规则和已编号的反馈 → 当前 Agent 自己写报告 → revisionflow_verify 逐字核验。
 * 2. 交给指定模型：revisionflow_analyze 直接调用 DeepSeek / OpenRouter / 自定义接口（Key 从环境变量读取）。
 */
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";
import {
  analysisBrief,
  analyzeWithProvider,
  collectSources,
  normalizeProject,
  parseReport,
  projectInput,
  render,
  sourceInput,
  verificationSummary,
  verify,
  writeOutput,
} from "./core";

const VERSION = "0.2.0";
const server = new McpServer({ name: "revisionflow", version: VERSION });

const text = (t: string) => ({ content: [{ type: "text" as const, text: t }] });
const failure = (e: unknown) => ({
  isError: true,
  content: [{ type: "text" as const, text: e instanceof Error ? e.message : String(e) }],
});

const inputs = {
  project: projectInput,
  sources: z.array(sourceInput).optional().describe("反馈列表，原文原样粘贴"),
  source_files: z
    .array(z.string())
    .optional()
    .describe("本地反馈文件的绝对路径（TXT、MD、CSV、DOCX），会自动读取并编号"),
};

server.registerTool(
  "revisionflow_prepare",
  {
    title: "准备反馈分析",
    description:
      "把客户反馈编号（F001…），并返回 RevisionFlow 的分析规则和 JSON 输出结构。当前 Agent 按规则自行写出报告后，必须再调用 revisionflow_verify 做逐字核验。不需要任何 API Key。",
    inputSchema: inputs,
  },
  async ({ project, sources, source_files }) => {
    try {
      const p = normalizeProject(project);
      const s = await collectSources(sources, source_files);
      return text(
        `${analysisBrief(p, s)}\n\n## 编号后的反馈（调用 revisionflow_verify 时原样传回）\n${JSON.stringify(s, null, 2)}`,
      );
    } catch (e) {
      return failure(e);
    }
  },
);

server.registerTool(
  "revisionflow_verify",
  {
    title: "核验修改计划",
    description:
      "核验一份 RevisionFlow 报告：检查结构，逐字比对证据是否真的出现在反馈原文中，移除不存在的反馈编号，把不在团队名单里的负责人改为“未分配”，并重新计算统计数字。证据对不上的任务会降为“待澄清”。可选把结果导出成 Markdown / CSV / JSON 文件。",
    inputSchema: {
      ...inputs,
      report: z.record(z.any()).describe("要核验的报告 JSON 对象"),
      export_format: z.enum(["markdown", "csv", "json"]).optional(),
      output_path: z.string().optional().describe("导出文件的路径；不填则不写文件"),
    },
  },
  async ({ project, sources, source_files, report, export_format, output_path }) => {
    try {
      const p = normalizeProject(project);
      const s = await collectSources(sources, source_files);
      const checked = verify(p, s, report);
      let saved = "";
      if (output_path) {
        const path = await writeOutput(
          output_path,
          render(export_format ?? "markdown", p, checked.result, "当前 Agent"),
        );
        saved = `\n已导出：${path}`;
      }
      return text(
        `${verificationSummary(checked)}${saved}\n\n## 核验后的报告\n${JSON.stringify(checked.result, null, 2)}`,
      );
    } catch (e) {
      return failure(e);
    }
  },
);

server.registerTool(
  "revisionflow_analyze",
  {
    title: "调用模型分析反馈",
    description:
      "调用指定模型（默认 DeepSeek）把客户反馈整理成修改计划，并自动做证据核验。需要在 MCP 配置的环境变量里提供 DEEPSEEK_API_KEY、OPENROUTER_API_KEY，或 REVISIONFLOW_BASE_URL + REVISIONFLOW_API_KEY。",
    inputSchema: {
      ...inputs,
      provider: z.enum(["deepseek", "openrouter", "custom"]).optional(),
      model: z.string().optional().describe("模型名称，不填用服务商默认值"),
      export_format: z.enum(["markdown", "csv", "json"]).optional(),
      output_path: z.string().optional().describe("导出文件的路径；不填则不写文件"),
    },
  },
  async ({ project, sources, source_files, provider, model, export_format, output_path }) => {
    try {
      const p = normalizeProject(project);
      const s = await collectSources(sources, source_files);
      const out = await analyzeWithProvider(p, s, provider, model);
      if (!out.ok) return failure(new Error(`${out.error.code}：${out.error.message}`));
      const checked = { result: out.data, ...out.verification };
      let saved = "";
      if (output_path) {
        const path = await writeOutput(
          output_path,
          render(export_format ?? "markdown", p, out.data, out.model),
        );
        saved = `\n已导出：${path}`;
      }
      return text(
        `模型：${out.model}${out.repaired ? "（结构经过一次自动修复）" : ""}\n${verificationSummary(checked)}${saved}\n\n## 报告\n${JSON.stringify(out.data, null, 2)}`,
      );
    } catch (e) {
      return failure(e);
    }
  },
);

server.registerTool(
  "revisionflow_export",
  {
    title: "导出修改计划",
    description: "把（已核验的）报告导出为 Markdown、CSV（Excel 可直接打开）或 JSON 文件。",
    inputSchema: {
      project: projectInput,
      report: z.record(z.any()),
      format: z.enum(["markdown", "csv", "json"]),
      output_path: z.string().describe("输出文件路径"),
    },
  },
  async ({ project, report, format, output_path }) => {
    try {
      const p = normalizeProject(project);
      const data = parseReport(report);
      const path = await writeOutput(output_path, render(format, p, data, "RevisionFlow"));
      return text(`已导出：${path}`);
    } catch (e) {
      return failure(e);
    }
  },
);

const transport = new StdioServerTransport();
await server.connect(transport);
