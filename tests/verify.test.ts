import { describe, expect, it } from "vitest";
import { computeSummaryCounts, quoteAppearsIn, UNASSIGNED, verifyReport } from "@/lib/verify";
import { sampleProject, sampleResult, sampleSources } from "@/lib/sample-data";
import type { AnalysisResult } from "@/lib/types";

const base = sampleResult;

describe("证据核验", () => {
  it("忽略空白、全半角标点与大小写差异", () => {
    expect(quoteAppearsIn("片头标题要再大一点", "客户说：片头标题 要再大一点。")).toBe(true);
    expect(quoteAppearsIn("Make it LARGER", "please make it larger.")).toBe(true);
    expect(quoteAppearsIn("“音乐已确认”", "目前的音乐已确认。")).toBe(true);
  });

  it("示例报告的证据全部能在原文中找到", () => {
    const { stats, issues } = verifyReport(base, sampleSources, sampleProject.team);
    expect(stats.unverified_items).toBe(0);
    expect(issues.filter((i) => i.level === "error")).toEqual([]);
  });

  it("编造的证据会被标记为未核验，状态转为待澄清并压低置信度", () => {
    const fake: AnalysisResult = {
      ...base,
      revision_items: [
        {
          ...base.revision_items[0],
          status: "confirmed",
          confidence: 0.95,
          evidence_quotes: [{ source_ref: "F001", quote: "客户从来没说过这句话" }],
        },
      ],
    };
    const { result, issues } = verifyReport(fake, sampleSources, sampleProject.team);
    const item = result.revision_items[0];
    expect(item.evidence_verified).toBe(false);
    expect(item.evidence_quotes[0].verified).toBe(false);
    expect(item.status).toBe("needs_clarification");
    expect(item.confidence).toBeLessThanOrEqual(0.3);
    expect(issues.some((i) => i.level === "error")).toBe(true);
    expect(result.meta.warnings.at(-1)).toContain("未核验");
  });

  it("移除不存在的反馈编号", () => {
    const bad: AnalysisResult = {
      ...base,
      revision_items: [{ ...base.revision_items[0], source_refs: ["F001", "F999"] }],
    };
    const { result } = verifyReport(bad, sampleSources, sampleProject.team);
    expect(result.revision_items[0].source_refs).toEqual(["F001"]);
  });

  it("不在团队名单里的负责人改为未分配", () => {
    const bad: AnalysisResult = {
      ...base,
      revision_items: [{ ...base.revision_items[0], owner: "路人甲" }],
    };
    const { result } = verifyReport(bad, sampleSources, sampleProject.team);
    expect(result.revision_items[0].owner).toBe(UNASSIGNED);
  });

  it("统计数字按任务列表重新计算，不采信模型自报", () => {
    const lying: AnalysisResult = {
      ...base,
      revision_summary: { ...base.revision_summary, confirmed_count: 99, blocked_count: 42 },
    };
    const { result } = verifyReport(lying, sampleSources, sampleProject.team);
    const counts = computeSummaryCounts(result);
    expect(result.revision_summary.confirmed_count).toBe(counts.confirmed);
    expect(result.revision_summary.blocked_count).toBe(counts.blocked);
    expect(counts.total).toBe(result.revision_items.length);
  });
});
