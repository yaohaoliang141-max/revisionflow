#!/usr/bin/env node
/**
 * RevisionFlow 命令行，给不支持 MCP 的 Agent 框架使用。
 *
 *   node dist/revisionflow-cli.mjs prepare --input job.json
 *   node dist/revisionflow-cli.mjs verify  --input job.json --report report.json [--out 报告.md] [--format markdown|csv|json]
 *   node dist/revisionflow-cli.mjs analyze --input job.json [--provider deepseek] [--model deepseek-chat] [--out 报告.md]
 *
 * job.json：{ "project": {...}, "sources": [{ "text": "..." }], "source_files": ["反馈.docx"] }
 */
import { readFile } from "node:fs/promises";
import { parseArgs } from "node:util";
import {
  analysisBrief,
  analyzeWithProvider,
  collectSources,
  normalizeProject,
  projectInput,
  render,
  sourceInput,
  verificationSummary,
  verify,
  writeOutput,
  type ExportFormat,
} from "./core";
import { z } from "zod";

const job = z.object({
  project: projectInput,
  sources: z.array(sourceInput).optional(),
  source_files: z.array(z.string()).optional(),
});

const { positionals, values } = parseArgs({
  allowPositionals: true,
  options: {
    input: { type: "string" },
    report: { type: "string" },
    out: { type: "string" },
    format: { type: "string" },
    provider: { type: "string" },
    model: { type: "string" },
  },
});

const readJson = async (path: string) =>
  JSON.parse((await readFile(path, "utf8")).replace(/^\uFEFF/, "")) as unknown;

async function main() {
  const command = positionals[0];
  if (!command || !["prepare", "verify", "analyze"].includes(command) || !values.input) {
    console.error(
      "用法：revisionflow-cli <prepare|verify|analyze> --input job.json [--report r.json] [--out 文件] [--format markdown|csv|json]",
    );
    process.exit(2);
  }
  const input = job.parse(await readJson(values.input));
  const project = normalizeProject(input.project);
  const sources = await collectSources(input.sources, input.source_files);
  const format = (values.format ?? "markdown") as ExportFormat;

  if (command === "prepare") {
    console.log(analysisBrief(project, sources));
    return;
  }

  if (command === "verify") {
    if (!values.report) throw new Error("verify 需要 --report 报告文件");
    const checked = verify(project, sources, await readJson(values.report));
    console.error(verificationSummary(checked));
    const output = render(format, project, checked.result, "当前 Agent");
    if (values.out) console.error(`已导出：${await writeOutput(values.out, output)}`);
    else console.log(JSON.stringify(checked.result, null, 2));
    process.exit(checked.stats.unverified_items ? 1 : 0);
  }

  const out = await analyzeWithProvider(project, sources, values.provider, values.model);
  if (!out.ok) throw new Error(`${out.error.code}：${out.error.message}`);
  console.error(verificationSummary({ result: out.data, ...out.verification }));
  const output = render(format, project, out.data, out.model);
  if (values.out) console.error(`已导出：${await writeOutput(values.out, output)}`);
  else console.log(JSON.stringify(out.data, null, 2));
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
