import { describe, expect, it, vi } from "vitest";
import { runAnalysis, stripCodeFence } from "@/lib/analyze";
import { sampleProject, sampleResult, sampleSources } from "@/lib/sample-data";
import { rateLimit, resetRateLimit } from "@/lib/rate-limit";

const reply = (content: unknown, finish_reason = "stop", status = 200) =>
  new Response(
    JSON.stringify({
      model: "test-model",
      usage: { prompt_tokens: 10, completion_tokens: 20, total_tokens: 30 },
      choices: [{ finish_reason, message: { content } }],
    }),
    { status },
  );

const base = {
  baseUrl: "https://example.test/v1",
  apiKey: "test-key",
  model: "test-model",
  maxOutputTokens: 1000,
  project: sampleProject,
  sources: sampleSources,
};

describe("runAnalysis", () => {
  it("DeepSeek 模式发送 json_object 并在提示词中附带结构说明", async () => {
    const fetchImpl = vi.fn().mockResolvedValue(reply(JSON.stringify(sampleResult)));
    const out = await runAnalysis({ ...base, mode: "json_object", fetchImpl });
    expect(out.ok).toBe(true);
    const sent = JSON.parse(fetchImpl.mock.calls[0][1].body);
    expect(sent.response_format).toEqual({ type: "json_object" });
    expect(sent.messages[1].content).toContain("请输出一个 JSON 对象");
    expect(sent.provider).toBeUndefined();
    expect(fetchImpl.mock.calls[0][0]).toBe("https://example.test/v1/chat/completions");
  });

  it("输出被截断时明确报告 OUTPUT_TRUNCATED", async () => {
    const fetchImpl = vi.fn().mockResolvedValue(reply('{"meta":', "length"));
    const out = await runAnalysis({ ...base, mode: "json_schema", fetchImpl });
    expect(out.ok).toBe(false);
    if (!out.ok) expect(out.error.code).toBe("OUTPUT_TRUNCATED");
  });

  it("结构不完整时自动修复一次，并合计两次的用量", async () => {
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(reply(JSON.stringify({ meta: {} })))
      .mockResolvedValueOnce(reply("```json\n" + JSON.stringify(sampleResult) + "\n```"));
    const out = await runAnalysis({ ...base, mode: "json_object", fetchImpl });
    expect(fetchImpl).toHaveBeenCalledTimes(2);
    expect(out.ok).toBe(true);
    if (out.ok) {
      expect(out.repaired).toBe(true);
      expect(out.usage.total_tokens).toBe(60);
    }
  });

  it("结果经过证据核验", async () => {
    const tampered = {
      ...sampleResult,
      revision_items: [
        {
          ...sampleResult.revision_items[0],
          evidence_quotes: [{ source_ref: "F001", quote: "编造的话" }],
        },
      ],
    };
    const fetchImpl = vi.fn().mockResolvedValue(reply(JSON.stringify(tampered)));
    const out = await runAnalysis({ ...base, mode: "json_schema", fetchImpl });
    expect(out.ok).toBe(true);
    if (out.ok) {
      expect(out.data.revision_items[0].evidence_verified).toBe(false);
      expect(out.verification.stats.unverified_items).toBe(1);
    }
  });

  it("把服务商的 401 翻译成中文的 Key 错误", async () => {
    const fetchImpl = vi.fn().mockResolvedValue(new Response("{}", { status: 401 }));
    const out = await runAnalysis({ ...base, mode: "json_schema", fetchImpl });
    expect(out.ok).toBe(false);
    if (!out.ok) {
      expect(out.error.code).toBe("INVALID_API_KEY");
      expect(out.status).toBe(401);
    }
  });

  it("去掉 Markdown 代码块包裹", () => {
    expect(stripCodeFence('```json\n{"a":1}\n```')).toBe('{"a":1}');
  });
});

describe("rateLimit", () => {
  it("超过窗口内次数后拒绝", () => {
    resetRateLimit();
    expect(rateLimit("ip", 2, 1000, 0).allowed).toBe(true);
    expect(rateLimit("ip", 2, 1000, 1).allowed).toBe(true);
    expect(rateLimit("ip", 2, 1000, 2).allowed).toBe(false);
    expect(rateLimit("ip", 2, 1000, 1500).allowed).toBe(true);
  });
});
