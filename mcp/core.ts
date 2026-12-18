/**
 * MCP 工具与命令行共用的逻辑（Node 环境）。网页端的分析、校验、导出代码在这里被原样复用。
 */
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { basename, dirname, extname, resolve } from "node:path";
import Papa from "papaparse";
import { z } from "zod";
import { runAnalysis } from "../lib/analyze";
import { fullReportMarkdown, revisionPlanCsv } from "../lib/exports";
import { JSON_SHAPE_HINT, SYSTEM_PROMPT, formatAnalysisInput } from "../lib/prompt";
import { customProviderFromEnv, isProviderId, PROVIDERS } from "../lib/providers";
import { analysisResultSchema } from "../lib/schema";
import {
  CHANNELS,
  PROJECT_TYPES,
  type AnalysisResult,
  type Channel,
  type FeedbackSource,
  type ProjectContext,
  type ProjectType,
} from "../lib/types";
import { MAX_TOTAL_CHARS, totalFeedbackCharacters } from "../lib/validation";
import { verifyReport } from "../lib/verify";

export const projectInput = z.object({
  name: z.string().min(1).describe("项目名称"),
  type: z
    .string()
    .optional()
    .describe(`项目类型，可选值：${PROJECT_TYPES.join("、")}`),
  description: z.string().optional().describe("项目说明"),
  currentVersion: z.string().optional().describe("当前版本，如“粗剪 V2”"),
  team: z
    .array(z.object({ name: z.string(), role: z.string().optional() }))
    .optional()
    .describe("团队成员。负责人只能从这里选；不提供则全部为“未分配”"),
});

export const sourceInput = z.object({
  id: z
    .string()
    .regex(/^F\d{3}$/)
    .optional()
    .describe("反馈编号，如 F001；不填自动编号"),
  name: z.string().optional().describe("来源名称，如“市场总监邮件”"),
  channel: z
    .string()
    .optional()
    .describe(`渠道，可选值：${CHANNELS.join("、")}`),
  author: z.string().optional(),
  authorRole: z.string().optional(),
  date: z.string().optional(),
  text: z.string().min(1).describe("反馈原文，务必原样粘贴，不要改写"),
});

export type ProjectInput = z.infer<typeof projectInput>;
export type SourceInput = z.infer<typeof sourceInput>;

export function normalizeProject(p: ProjectInput): ProjectContext {
  return {
    name: p.name,
    type: (PROJECT_TYPES as readonly string[]).includes(p.type ?? "")
      ? (p.type as ProjectType)
      : "其他",
    description: p.description ?? "",
    currentVersion: p.currentVersion ?? "",
    team: (p.team ?? []).map((m, i) => ({ id: `t${i + 1}`, name: m.name, role: m.role ?? "" })),
  };
}

export function normalizeSources(list: SourceInput[]): FeedbackSource[] {
  const used = new Set(list.map((s) => s.id).filter(Boolean) as string[]);
  let next = 1;
  const nextId = () => {
    while (used.has(`F${String(next).padStart(3, "0")}`)) next++;
    const id = `F${String(next).padStart(3, "0")}`;
    used.add(id);
    return id;
  };
  return list.map((s) => ({
    id: s.id ?? nextId(),
    name: s.name ?? "",
    channel: (CHANNELS as readonly string[]).includes(s.channel ?? "")
      ? (s.channel as Channel)
      : "其他",
    author: s.author ?? "",
    authorRole: s.authorRole ?? "",
    date: s.date ?? "",
    text: s.text,
  }));
}

/** 读取本地反馈文件（TXT / MD / CSV / DOCX），供 Agent 直接传文件路径。 */
export async function readFeedbackFile(path: string): Promise<SourceInput> {
  const full = resolve(path);
  const ext = extname(full).toLowerCase();
  let text: string;
  if (ext === ".docx") {
    const mammoth = await import("mammoth");
    text = (await mammoth.extractRawText({ path: full })).value;
  } else if (ext === ".csv") {
    const raw = await readFile(full, "utf8");
    const parsed = Papa.parse<Record<string, string>>(raw.replace(/^\uFEFF/, ""), {
      header: true,
      skipEmptyLines: true,
    });
    text = parsed.data
      .map(
        (row, i) =>
          `第 ${i + 1} 行：\n${Object.entries(row)
            .filter(([, v]) => v)
            .map(([k, v]) => `${k}: ${v}`)
            .join("\n")}`,
      )
      .join("\n\n");
  } else if (ext === ".txt" || ext === ".md") {
    text = (await readFile(full, "utf8")).replace(/^\uFEFF/, "");
  } else {
    throw new Error(`不支持的文件类型：${basename(full)}（仅支持 TXT、MD、CSV、DOCX）`);
  }
  return { name: basename(full), channel: "文档", text: text.trim() };
}

export async function collectSources(sources: SourceInput[] = [], files: string[] = []) {
  const fromFiles = await Promise.all(files.map(readFeedbackFile));
  const all = normalizeSources([...sources, ...fromFiles].filter((s) => s.text.trim()));
  if (!all.length) throw new Error("没有可分析的反馈：请提供 sources 或 source_files。");
  if (totalFeedbackCharacters(all) > MAX_TOTAL_CHARS)
    throw new Error(`反馈总字数超过 ${MAX_TOTAL_CHARS} 字上限，请拆分后分批处理。`);
  return all;
}

export function analysisBrief(project: ProjectContext, sources: FeedbackSource[]) {
  return [
    "# RevisionFlow 分析说明",
    "",
    "请你（当前 Agent）按以下系统规则完成分析，生成 JSON 报告后，调用 revisionflow_verify 做逐字核验。",
    "",
    "## 规则",
    SYSTEM_PROMPT,
    "",
    "## 输出结构",
    JSON_SHAPE_HINT,
    "",
    "## 本次输入（反馈已编号）",
    formatAnalysisInput(project, sources),
  ].join("\n");
}

/** 只做结构校验，不改动内容。 */
export function parseReport(report: unknown): AnalysisResult {
  const parsed = analysisResultSchema.safeParse(report);
  if (!parsed.success) {
    const problems = parsed.error.issues
      .slice(0, 8)
      .map((i) => `- ${i.path.join(".") || "根对象"}：${i.message}`)
      .join("\n");
    throw new Error(`报告结构不符合要求：\n${problems}`);
  }
  return parsed.data as AnalysisResult;
}

export function verify(project: ProjectContext, sources: FeedbackSource[], report: unknown) {
  return verifyReport(parseReport(report), sources, project.team);
}

export async function analyzeWithProvider(
  project: ProjectContext,
  sources: FeedbackSource[],
  providerName: string | undefined,
  modelName: string | undefined,
  env: Record<string, string | undefined> = process.env,
) {
  const choice = providerName ?? env.REVISIONFLOW_PROVIDER ?? "deepseek";
  let target;
  if (choice === "custom") {
    const custom = customProviderFromEnv(env);
    if (!custom) throw new Error("没有配置 REVISIONFLOW_BASE_URL，无法使用自定义接口。");
    target = { ...custom, model: modelName || custom.model };
  } else if (isProviderId(choice)) {
    const preset = PROVIDERS[choice];
    target = {
      baseUrl: preset.baseUrl,
      mode: preset.mode,
      maxOutputTokens: preset.maxOutputTokens,
      apiKey: env[preset.envKey]?.trim() || "",
      model: modelName || env.REVISIONFLOW_MODEL || preset.defaultModel,
    };
  } else {
    throw new Error(`未知的服务商：${choice}（可选 deepseek、openrouter、custom）`);
  }
  if (!target.apiKey)
    throw new Error(
      choice === "custom"
        ? "没有配置 REVISIONFLOW_API_KEY。"
        : `没有配置环境变量 ${PROVIDERS[choice as keyof typeof PROVIDERS].envKey}。也可以改用 revisionflow_prepare + revisionflow_verify，由当前 Agent 自己分析，不需要额外的 Key。`,
    );
  if (!target.model) throw new Error("没有指定模型名称。");
  return runAnalysis({ ...target, project, sources, openRouter: choice === "openrouter" });
}

export type ExportFormat = "markdown" | "csv" | "json";

export function render(
  format: ExportFormat,
  project: ProjectContext,
  report: AnalysisResult,
  model: string,
) {
  if (format === "csv") return revisionPlanCsv(report);
  if (format === "json") return JSON.stringify(report, null, 2);
  return fullReportMarkdown(project, report, model);
}

export async function writeOutput(path: string, content: string) {
  const full = resolve(path);
  await mkdir(dirname(full), { recursive: true });
  await writeFile(full, content, "utf8");
  return full;
}

export function verificationSummary(v: ReturnType<typeof verifyReport>) {
  const s = v.stats;
  const lines = [
    `证据核验：${s.verified_items}/${s.items} 项任务的证据已在原文中逐字找到（引用 ${s.verified_quotes}/${s.quotes} 条通过）。`,
  ];
  if (v.issues.length)
    lines.push(
      "问题：",
      ...v.issues
        .slice(0, 20)
        .map((i) => `- [${i.level === "error" ? "错误" : "提醒"}] ${i.target}：${i.message}`),
    );
  return lines.join("\n");
}
