import { describe, expect, it } from "vitest";
import { csvCell, fullReportMarkdown, mdCell, revisionPlanCsv } from "@/lib/exports";
import { sampleProject, sampleResult } from "@/lib/sample-data";

describe("导出", () => {
  it("CSV 带 BOM 和中文表头", () => {
    const csv = revisionPlanCsv(sampleResult);
    expect(csv.startsWith("\uFEFF")).toBe(true);
    expect(csv).toContain('"来源反馈"');
  });

  it("Markdown 报告包含客户回复", () =>
    expect(fullReportMarkdown(sampleProject, sampleResult, "test")).toContain("## 客户回复邮件"));

  it("导出保留手动编辑过的字段", () => {
    const edited = {
      ...sampleResult,
      revision_items: [
        {
          ...sampleResult.revision_items[0],
          priority: "low" as const,
          status: "blocked" as const,
          owner: "陈杰",
        },
      ],
    };
    expect(revisionPlanCsv(edited)).toContain('"低","陈杰","受阻"');
    expect(fullReportMarkdown(sampleProject, edited, "test")).toContain("| 低 | 陈杰 | 受阻 |");
  });

  it("CSV 防公式注入", () => {
    expect(csvCell('=HYPERLINK("http://x")')).toBe(`"'=HYPERLINK(""http://x"")"`);
    expect(csvCell("+1")).toBe(`"'+1"`);
    expect(csvCell("@SUM(A1)")).toBe(`"'@SUM(A1)"`);
    expect(csvCell("正常内容")).toBe('"正常内容"');
  });

  it("Markdown 单元格转义竖线和换行", () => {
    expect(mdCell("a|b\nc")).toBe("a\\|b<br>c");
    const tricky = {
      ...sampleResult,
      revision_items: [{ ...sampleResult.revision_items[0], requested_change: "左|右\n第二行" }],
    };
    const row = fullReportMarkdown(sampleProject, tricky, "t")
      .split("\n")
      .find((l) => l.startsWith("| R001"))!;
    expect(row.split(/(?<!\\)\|/).length).toBe(12);
  });
});
