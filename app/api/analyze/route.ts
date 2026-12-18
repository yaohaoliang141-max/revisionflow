import { NextRequest, NextResponse } from "next/server";
import { analysisRequestSchema } from "@/lib/schema";
import { MAX_TOTAL_CHARS, totalFeedbackCharacters } from "@/lib/validation";
import { runAnalysis } from "@/lib/analyze";
import { customProviderFromEnv, PROVIDERS } from "@/lib/providers";
import { rateLimit } from "@/lib/rate-limit";
import type { FeedbackSource, ProjectContext } from "@/lib/types";

/** 请求体上限：8 万字反馈 + 项目信息，留足余量。 */
const MAX_BODY_BYTES = 1024 * 1024;
const RATE_LIMIT = Number(process.env.REVISIONFLOW_RATE_LIMIT_PER_MIN) || 10;

const json = (data: unknown, status = 200, headers: Record<string, string> = {}) =>
  NextResponse.json(data, { status, headers: { "Cache-Control": "no-store", ...headers } });
const fail = (code: string, message: string, status: number, headers?: Record<string, string>) =>
  json({ success: false, error: { code, message } }, status, headers);

function clientIp(request: NextRequest) {
  return (
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    request.headers.get("x-real-ip") ||
    "local"
  );
}

export async function POST(request: NextRequest) {
  const limited = rateLimit(clientIp(request), RATE_LIMIT, 60_000);
  if (!limited.allowed)
    return fail("RATE_LIMITED", `请求过于频繁，请 ${limited.retryAfterSec} 秒后再试。`, 429, {
      "Retry-After": String(limited.retryAfterSec),
    });

  const declared = Number(request.headers.get("content-length") || 0);
  if (declared > MAX_BODY_BYTES) return fail("INPUT_TOO_LARGE", "请求内容过大。", 413);

  let body: unknown;
  try {
    const raw = await request.text();
    if (Buffer.byteLength(raw) > MAX_BODY_BYTES)
      return fail("INPUT_TOO_LARGE", "请求内容过大。", 413);
    body = JSON.parse(raw);
  } catch {
    return fail("INVALID_INPUT", "分析请求格式无效。", 400);
  }

  const parsed = analysisRequestSchema.safeParse(body);
  if (!parsed.success)
    return fail("INVALID_INPUT", "请填写项目名称、模型，并至少提供一条非空反馈。", 400);

  const sources = parsed.data.sources as FeedbackSource[];
  if (totalFeedbackCharacters(sources) > MAX_TOTAL_CHARS)
    return fail(
      "INPUT_TOO_LARGE",
      `反馈总字数超过 ${MAX_TOTAL_CHARS.toLocaleString()} 字上限，请删减后再分析。`,
      400,
    );

  const requestKey = request.headers.get("x-api-key")?.trim() || "";
  let target: {
    baseUrl: string;
    mode: "json_schema" | "json_object";
    maxOutputTokens: number;
    apiKey: string;
  };
  const provider = parsed.data.provider;

  if (provider === "custom") {
    const custom = customProviderFromEnv(process.env);
    if (!custom)
      return fail("INVALID_INPUT", "服务器没有配置自定义模型接口（REVISIONFLOW_BASE_URL）。", 400);
    target = { ...custom, apiKey: requestKey || custom.apiKey };
  } else {
    const preset = PROVIDERS[provider];
    target = {
      baseUrl: preset.baseUrl,
      mode: preset.mode,
      maxOutputTokens: preset.maxOutputTokens,
      apiKey: requestKey,
    };
  }
  if (!target.apiKey) return fail("INVALID_INPUT", "请先填写 API Key 再分析。", 400);

  const outcome = await runAnalysis({
    ...target,
    model: parsed.data.model,
    project: parsed.data.project as ProjectContext,
    sources,
    openRouter: provider === "openrouter",
    signal: request.signal,
  });

  if (!outcome.ok) return json({ success: false, error: outcome.error }, outcome.status);
  return json({
    success: true,
    data: outcome.data,
    verification: outcome.verification,
    usage: outcome.usage,
    model: outcome.model,
    repaired: outcome.repaired,
  });
}

/** 前端用来判断是否显示"自定义接口"选项。只暴露是否开启和模型名，不暴露地址和密钥。 */
export async function GET() {
  const custom = customProviderFromEnv(process.env);
  return json({
    custom: custom ? { model: custom.model, hasServerKey: Boolean(custom.apiKey) } : null,
  });
}
