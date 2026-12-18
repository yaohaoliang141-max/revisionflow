import { describe, expect, it, beforeAll, afterAll } from "vitest";
import { execSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { sampleProject, sampleResult, sampleSources } from "@/lib/sample-data";

const project = {
  name: sampleProject.name,
  type: sampleProject.type,
  currentVersion: sampleProject.currentVersion,
  team: sampleProject.team.map(({ name, role }) => ({ name, role })),
};
const textOf = (r: unknown) =>
  (r as { content: { type: string; text: string }[] }).content.map((c) => c.text).join("\n");

describe("MCP 服务（真实 stdio 连接）", () => {
  let client: Client;
  const dir = mkdtempSync(join(tmpdir(), "rf-mcp-"));

  beforeAll(async () => {
    if (!existsSync("dist/revisionflow-mcp.mjs")) execSync("node scripts/build-mcp.mjs");
    client = new Client({ name: "test", version: "1.0.0" });
    await client.connect(
      new StdioClientTransport({
        command: process.execPath,
        args: ["dist/revisionflow-mcp.mjs"],
        env: { PATH: process.env.PATH ?? "" },
      }),
    );
  }, 30000);
  afterAll(async () => {
    await client?.close();
    rmSync(dir, { recursive: true, force: true });
  });

  it("列出四个工具", async () => {
    const { tools } = await client.listTools();
    expect(tools.map((t) => t.name).sort()).toEqual([
      "revisionflow_analyze",
      "revisionflow_export",
      "revisionflow_prepare",
      "revisionflow_verify",
    ]);
  });

  it("prepare 返回规则和已编号的反馈", async () => {
    const r = await client.callTool({
      name: "revisionflow_prepare",
      arguments: { project, sources: sampleSources.map(({ text, name }) => ({ text, name })) },
    });
    const t = textOf(r);
    expect(t).toContain("evidence_quotes");
    expect(t).toContain('"id": "F004"');
  });

  it("verify 抓出编造的证据并导出 Markdown", async () => {
    const tampered = {
      ...sampleResult,
      revision_items: [
        {
          ...sampleResult.revision_items[0],
          evidence_quotes: [{ source_ref: "F001", quote: "客户没说过" }],
        },
        ...sampleResult.revision_items.slice(1),
      ],
    };
    const out = join(dir, "报告.md");
    const r = await client.callTool({
      name: "revisionflow_verify",
      arguments: { project, sources: sampleSources, report: tampered, output_path: out },
    });
    expect(r.isError).toBeFalsy();
    expect(textOf(r)).toContain("4/5 项任务");
    expect(readFileSync(out, "utf8")).toContain("未核验");
  });

  it("没有配置 Key 时 analyze 给出清楚的中文提示", async () => {
    const r = await client.callTool({
      name: "revisionflow_analyze",
      arguments: { project, sources: sampleSources },
    });
    expect(r.isError).toBe(true);
    expect(textOf(r)).toContain("DEEPSEEK_API_KEY");
  });

  it("结构不对的报告被拒绝", async () => {
    const r = await client.callTool({
      name: "revisionflow_verify",
      arguments: { project, sources: sampleSources, report: { meta: {} } },
    });
    expect(r.isError).toBe(true);
    expect(textOf(r)).toContain("报告结构不符合要求");
  });
});
