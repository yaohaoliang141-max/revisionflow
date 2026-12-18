import type { AnalysisResult, Priority, ProjectContext, Status, Urgency } from "./types";
import { computeSummaryCounts } from "./verify";

export const PRIORITY_LABEL: Record<Priority, string> = { high: "高", medium: "中", low: "低" };
export const STATUS_LABEL: Record<Status, string> = {
  confirmed: "已确认",
  needs_clarification: "待澄清",
  blocked: "受阻",
};
export const URGENCY_LABEL: Record<Urgency, string> = {
  before_work: "开工前确认",
  before_delivery: "交付前确认",
  optional: "可选",
};

export const evidenceLabel = (verified: boolean | undefined) =>
  verified === undefined ? "手动添加" : verified ? "已核验" : "未核验";

/**
 * CSV 单元格转义。以 = + - @ 或制表符、回车开头的内容会被 Excel/WPS 当作公式执行（CSV 注入），
 * 前面加单引号让它按文本显示。
 */
export function csvCell(value: string | number | null | undefined) {
  let text = String(value ?? "");
  if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return `"${text.replaceAll('"', '""')}"`;
}

/** Markdown 表格单元格转义：竖线会切断列，换行会切断行。 */
export function mdCell(value: string | number | null | undefined) {
  return String(value ?? "—")
    .replace(/\\/g, "\\\\")
    .replace(/\|/g, "\\|")
    .replace(/\r?\n/g, "<br>");
}

export function revisionPlanCsv(result: AnalysisResult) {
  const header = [
    "编号",
    "素材",
    "位置",
    "修改内容",
    "优先级",
    "负责人",
    "状态",
    "来源反馈",
    "证据核验",
    "置信度",
  ];
  const rows = result.revision_items.map((x) => [
    x.id,
    x.asset,
    x.location,
    x.requested_change,
    PRIORITY_LABEL[x.priority],
    x.owner,
    STATUS_LABEL[x.status],
    x.source_refs.join("、"),
    evidenceLabel(x.evidence_verified),
    `${Math.round(x.confidence * 100)}%`,
  ]);
  // 带 BOM，Excel 打开中文不乱码。
  return "\uFEFF" + [header, ...rows].map((r) => r.map(csvCell).join(",")).join("\r\n");
}

export function fullReportMarkdown(
  project: ProjectContext,
  result: AnalysisResult,
  model: string,
  generatedAt = new Date(),
) {
  const counts = computeSummaryCounts(result);
  const lines = [
    `# 修改计划报告：${project.name}`,
    "",
    "## 项目信息",
    `- **项目：** ${project.name}`,
    `- **类型：** ${project.type}`,
    `- **版本：** ${project.currentVersion || "未提供"}`,
    `- **统计：** 共 ${counts.total} 项，已确认 ${counts.confirmed}，待澄清 ${counts.needs_clarification}，受阻 ${counts.blocked}，矛盾 ${counts.contradictions}`,
    "",
  ];
  if (result.meta.warnings.length)
    lines.push("> **注意**", ...result.meta.warnings.map((w) => `> - ${w}`), "");
  lines.push(
    "## 修改计划",
    "",
    "| 编号 | 素材 | 位置 | 修改内容 | 优先级 | 负责人 | 状态 | 来源 | 证据 | 置信度 |",
    "|---|---|---|---|---|---|---|---|---|---|",
  );
  result.revision_items.forEach((x) =>
    lines.push(
      `| ${[
        x.id,
        x.asset ?? "—",
        x.location ?? "—",
        x.requested_change,
        PRIORITY_LABEL[x.priority],
        x.owner,
        STATUS_LABEL[x.status],
        x.source_refs.join("、") || "—",
        evidenceLabel(x.evidence_verified),
        `${Math.round(x.confidence * 100)}%`,
      ]
        .map(mdCell)
        .join(" | ")} |`,
    ),
  );
  lines.push(
    "",
    "## 重复意见",
    ...(result.duplicate_groups.length
      ? result.duplicate_groups.map(
          (x) => `- **${x.id}：** ${x.summary}（${x.source_refs.join("、")}）— ${x.explanation}`,
        )
      : ["- 无"]),
    "",
    "## 矛盾意见",
    ...(result.contradictions.length
      ? result.contradictions.map(
          (x) =>
            `- **${x.topic}：** ${x.why_conflicting}${x.suggested_resolution ? ` 建议：${x.suggested_resolution}` : ""}`,
        )
      : ["- 无"]),
    "",
    "## 待澄清问题",
    ...(result.clarification_questions.length
      ? result.clarification_questions.map((x) => `- 【${URGENCY_LABEL[x.urgency]}】${x.question}`)
      : ["- 无"]),
    "",
    "## 摘要",
    result.revision_summary.executive_summary,
    "",
    "### 下一步",
    ...result.revision_summary.next_actions.map((x) => `- ${x}`),
    "",
    "## 客户回复邮件",
    `**主题：** ${result.client_reply.subject}`,
    "",
    result.client_reply.body,
    "",
    `生成模型：${model}`,
    `生成时间：${generatedAt.toISOString()}`,
  );
  return lines.join("\n");
}
