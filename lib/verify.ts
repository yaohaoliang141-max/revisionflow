import type { AnalysisResult, FeedbackSource, RevisionItem, TeamMember } from "./types";

export const UNASSIGNED = "未分配";

/** 归一化：去掉空白和常见标点差异，大小写不敏感，用于判断引用是否真的出现在原文中。 */
export function normalizeForMatch(text: string) {
  return text
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[\s\u3000]+/g, "")
    .replace(/[“”"「」『』‘’'`]/g, "")
    .replace(/[，,]/g, ",")
    .replace(/[。.]/g, ".")
    .replace(/[：:]/g, ":")
    .replace(/[；;]/g, ";")
    .replace(/[！!]/g, "!")
    .replace(/[？?]/g, "?")
    .replace(/[（(]/g, "(")
    .replace(/[）)]/g, ")")
    .replace(/[…]+|\.{3,}/g, "");
}

export function quoteAppearsIn(quote: string, sourceText: string) {
  const q = normalizeForMatch(quote);
  if (!q) return false;
  return normalizeForMatch(sourceText).includes(q);
}

export interface SummaryCounts {
  total: number;
  confirmed: number;
  needs_clarification: number;
  blocked: number;
  contradictions: number;
}

/** 统计数字一律由任务列表实时计算，不采信模型自报。 */
export function computeSummaryCounts(result: AnalysisResult): SummaryCounts {
  const items = result.revision_items;
  return {
    total: items.length,
    confirmed: items.filter((x) => x.status === "confirmed").length,
    needs_clarification: items.filter((x) => x.status === "needs_clarification").length,
    blocked: items.filter((x) => x.status === "blocked").length,
    contradictions: result.contradictions.length,
  };
}

export function withComputedCounts(result: AnalysisResult): AnalysisResult {
  const c = computeSummaryCounts(result);
  return {
    ...result,
    revision_summary: {
      ...result.revision_summary,
      confirmed_count: c.confirmed,
      needs_clarification_count: c.needs_clarification,
      blocked_count: c.blocked,
      contradiction_count: c.contradictions,
    },
  };
}

export interface VerificationIssue {
  level: "error" | "warning";
  target: string;
  message: string;
}

export interface VerificationReport {
  result: AnalysisResult;
  issues: VerificationIssue[];
  stats: {
    items: number;
    verified_items: number;
    unverified_items: number;
    quotes: number;
    verified_quotes: number;
  };
}

/**
 * 服务端核验模型输出：
 * - 引用的反馈编号必须存在；
 * - 每条证据原文必须真的出现在对应反馈里；
 * - 负责人必须在团队名单里；
 * - 统计数字重新计算。
 * 核验不通过的任务不会被删除，而是标记为"未核验"、置信度封顶、状态改为待澄清，交给人判断。
 */
export function verifyReport(
  input: AnalysisResult,
  sources: Pick<FeedbackSource, "id" | "text">[],
  team: Pick<TeamMember, "name">[] = [],
): VerificationReport {
  const byId = new Map(sources.map((s) => [s.id, s.text]));
  const teamNames = new Set(team.map((m) => m.name.trim()).filter(Boolean));
  const issues: VerificationIssue[] = [];
  let quotes = 0;
  let verifiedQuotes = 0;

  const knownRefs = (refs: string[], target: string) => {
    const kept = refs.filter((r) => byId.has(r));
    const dropped = refs.filter((r) => !byId.has(r));
    if (dropped.length)
      issues.push({
        level: "warning",
        target,
        message: `引用了不存在的反馈编号 ${dropped.join("、")}，已移除。`,
      });
    return kept;
  };

  const items: RevisionItem[] = input.revision_items.map((item) => {
    const source_refs = knownRefs(item.source_refs, item.id);
    const evidence_quotes = item.evidence_quotes.map((q) => {
      quotes += 1;
      const text = byId.get(q.source_ref);
      const verified = text !== undefined && quoteAppearsIn(q.quote, text);
      if (verified) verifiedQuotes += 1;
      else
        issues.push({
          level: "error",
          target: item.id,
          message:
            text === undefined
              ? `证据引用的反馈 ${q.source_ref} 不存在。`
              : `证据"${q.quote.slice(0, 40)}"在 ${q.source_ref} 原文中找不到。`,
        });
      return { ...q, verified };
    });
    const evidence_verified = evidence_quotes.length > 0 && evidence_quotes.some((q) => q.verified);

    let owner = item.owner?.trim() || UNASSIGNED;
    if (owner !== UNASSIGNED && !teamNames.has(owner)) {
      issues.push({
        level: "warning",
        target: item.id,
        message: `负责人"${owner}"不在团队名单中，已改为${UNASSIGNED}。`,
      });
      owner = UNASSIGNED;
    }

    const next: RevisionItem = { ...item, source_refs, evidence_quotes, evidence_verified, owner };
    if (!evidence_verified) {
      next.confidence = Math.min(item.confidence, 0.3);
      if (next.status === "confirmed") next.status = "needs_clarification";
    }
    return next;
  });

  const result: AnalysisResult = withComputedCounts({
    ...input,
    revision_items: items,
    duplicate_groups: input.duplicate_groups.map((g) => ({
      ...g,
      source_refs: knownRefs(g.source_refs, g.id),
    })),
    contradictions: input.contradictions.map((c) => {
      const statements = c.statements.filter((s) => byId.has(s.source_ref));
      if (statements.length !== c.statements.length)
        issues.push({
          level: "warning",
          target: c.id,
          message: "矛盾陈述引用了不存在的反馈，已移除。",
        });
      return { ...c, statements };
    }),
    clarification_questions: input.clarification_questions.map((q) => ({
      ...q,
      related_source_refs: knownRefs(q.related_source_refs, q.id),
    })),
  });

  const unverified = items.filter((i) => !i.evidence_verified).length;
  if (unverified)
    result.meta = {
      ...result.meta,
      warnings: [
        ...result.meta.warnings,
        `${unverified} 条修改任务的证据无法在原文中找到，已标记为"未核验"并转为待澄清，请人工确认。`,
      ],
    };
  result.meta = { ...result.meta, source_count: sources.length };

  return {
    result,
    issues,
    stats: {
      items: items.length,
      verified_items: items.length - unverified,
      unverified_items: unverified,
      quotes,
      verified_quotes: verifiedQuotes,
    },
  };
}
