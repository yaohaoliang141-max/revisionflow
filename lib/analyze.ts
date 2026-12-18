import { analysisJsonSchema, analysisResultSchema } from "./schema";
import { formatAnalysisInput, JSON_SHAPE_HINT, SYSTEM_PROMPT } from "./prompt";
import type { StructuredMode } from "./providers";
import type { AnalysisResult, FeedbackSource, ProjectContext, Usage } from "./types";
import { verifyReport, type VerificationReport } from "./verify";

export type AnalysisErrorCode =
  | "INVALID_INPUT"
  | "INPUT_TOO_LARGE"
  | "INVALID_API_KEY"
  | "INSUFFICIENT_CREDITS"
  | "RATE_LIMITED"
  | "UNSUPPORTED_MODEL"
  | "PROVIDER_ERROR"
  | "OUTPUT_TRUNCATED"
  | "INVALID_MODEL_RESPONSE"
  | "STRUCTURED_OUTPUT_UNSUPPORTED"
  | "NETWORK_ERROR";

export interface AnalysisError {
  code: AnalysisErrorCode;
  message: string;
}

export function providerError(status: number): AnalysisError {
  if (status === 401 || status === 403)
    return { code: "INVALID_API_KEY", message: "API Key 被服务商拒绝，请检查是否填写正确。" };
  if (status === 402)
    return { code: "INSUFFICIENT_CREDITS", message: "服务商提示账户余额不足，请充值后再试。" };
  if (status === 429)
    return { code: "RATE_LIMITED", message: "请求过于频繁，已触发服务商限流，请稍后再试。" };
  if (status === 400 || status === 404 || status === 422)
    return {
      code: "UNSUPPORTED_MODEL",
      message: "所选模型不可用，或不支持本次请求的参数。请检查模型名称。",
    };
  return { code: "PROVIDER_ERROR", message: "模型服务商未能完成分析，请确认模型后重试。" };
}

export const httpStatusFor = (code: AnalysisErrorCode, upstream?: number) =>
  upstream ??
  (
    {
      INVALID_INPUT: 400,
      INPUT_TOO_LARGE: 413,
      OUTPUT_TRUNCATED: 422,
      INVALID_MODEL_RESPONSE: 422,
      STRUCTURED_OUTPUT_UNSUPPORTED: 422,
      NETWORK_ERROR: 503,
    } as Partial<Record<AnalysisErrorCode, number>>
  )[code] ??
  502;

export interface AnalysisOptions {
  baseUrl: string;
  apiKey: string;
  model: string;
  mode: StructuredMode;
  maxOutputTokens: number;
  project: ProjectContext;
  sources: FeedbackSource[];
  /** OpenRouter 专用：要求路由到支持全部参数的服务商。 */
  openRouter?: boolean;
  fetchImpl?: typeof fetch;
  signal?: AbortSignal;
}

export type AnalysisOutcome =
  | {
      ok: true;
      data: AnalysisResult;
      verification: Omit<VerificationReport, "result">;
      usage: Usage;
      model: string;
      repaired: boolean;
    }
  | { ok: false; error: AnalysisError; status: number };

type Message = { role: "system" | "user" | "assistant"; content: string };

function sumUsage(a: Usage, b: Usage): Usage {
  const add = (x?: number, y?: number) =>
    x === undefined && y === undefined ? undefined : (x ?? 0) + (y ?? 0);
  return {
    prompt_tokens: add(a.prompt_tokens, b.prompt_tokens),
    completion_tokens: add(a.completion_tokens, b.completion_tokens),
    total_tokens: add(a.total_tokens, b.total_tokens),
    cost: add(a.cost, b.cost),
  };
}

/** 调用模型、校验结构、核验证据。网页接口和 MCP 工具共用这一份逻辑。 */
export async function runAnalysis(opts: AnalysisOptions): Promise<AnalysisOutcome> {
  const doFetch = opts.fetchImpl ?? fetch;
  const url = `${opts.baseUrl.replace(/\/+$/, "")}/chat/completions`;
  const userContent = formatAnalysisInput(opts.project, opts.sources);
  const messages: Message[] = [
    { role: "system", content: SYSTEM_PROMPT },
    {
      role: "user",
      content: opts.mode === "json_object" ? `${userContent}\n\n${JSON_SHAPE_HINT}` : userContent,
    },
  ];

  let usage: Usage = {};
  let model = opts.model;

  type CallResult =
    | { kind: "failed"; error: AnalysisError; status: number }
    | { kind: "ok"; content: unknown; finishReason?: string };

  async function call(msgs: Message[]): Promise<CallResult> {
    const body: Record<string, unknown> = {
      model: opts.model,
      temperature: 0.1,
      max_tokens: opts.maxOutputTokens,
      messages: msgs,
      response_format:
        opts.mode === "json_schema"
          ? { type: "json_schema", json_schema: analysisJsonSchema }
          : { type: "json_object" },
    };
    if (opts.openRouter) body.provider = { require_parameters: true };
    const upstream = await doFetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${opts.apiKey}` },
      body: JSON.stringify(body),
      cache: "no-store",
      signal: opts.signal,
    });
    if (!upstream.ok)
      return { kind: "failed", error: providerError(upstream.status), status: upstream.status };
    const response = await upstream.json();
    usage = sumUsage(usage, response?.usage ?? {});
    model = response?.model ?? model;
    const choice = response?.choices?.[0];
    return {
      kind: "ok",
      content: choice?.message?.content as unknown,
      finishReason: choice?.finish_reason as string | undefined,
    };
  }

  try {
    const first = await call(messages);
    if (first.kind === "failed") return { ok: false, error: first.error, status: first.status };
    if (first.finishReason === "length")
      return {
        ok: false,
        status: 422,
        error: {
          code: "OUTPUT_TRUNCATED",
          message: `模型输出超过上限（${opts.maxOutputTokens} tokens）被截断。请减少或拆分反馈后分批分析。`,
        },
      };
    if (typeof first.content !== "string" || !first.content.trim())
      return {
        ok: false,
        status: 422,
        error: { code: "INVALID_MODEL_RESPONSE", message: "模型返回了空内容，请换一个模型再试。" },
      };

    let parsed = parseAndValidate(first.content);
    let repaired = false;

    // json_object 模式下结构不受服务端约束，给模型一次自我修复的机会。
    if (!parsed.ok && opts.mode === "json_object") {
      const second = await call([
        ...messages,
        { role: "assistant", content: first.content },
        {
          role: "user",
          content: `上面的 JSON 不符合要求：${parsed.reason}。请修正后重新输出完整的 JSON 对象，不要输出其他文字。`,
        },
      ]);
      if (second.kind === "failed")
        return { ok: false, error: second.error, status: second.status };
      if (typeof second.content === "string" && second.finishReason !== "length") {
        parsed = parseAndValidate(second.content);
        repaired = parsed.ok;
      }
    }

    if (!parsed.ok)
      return {
        ok: false,
        status: 422,
        error: {
          code:
            parsed.stage === "json" ? "INVALID_MODEL_RESPONSE" : "STRUCTURED_OUTPUT_UNSUPPORTED",
          message:
            parsed.stage === "json"
              ? "模型返回的不是合法 JSON，请换一个支持结构化输出的模型。"
              : `模型返回的结构不完整（${parsed.reason}），请重试或换一个模型。`,
        },
      };

    const { result, issues, stats } = verifyReport(parsed.data, opts.sources, opts.project.team);
    return { ok: true, data: result, verification: { issues, stats }, usage, model, repaired };
  } catch (error) {
    if (error instanceof Error && error.name === "AbortError")
      return { ok: false, status: 499, error: { code: "NETWORK_ERROR", message: "分析已取消。" } };
    return {
      ok: false,
      status: 503,
      error: { code: "NETWORK_ERROR", message: "无法连接模型服务商，请检查网络后重试。" },
    };
  }
}

function parseAndValidate(
  content: string,
): { ok: true; data: AnalysisResult } | { ok: false; stage: "json" | "schema"; reason: string } {
  let data: unknown;
  try {
    data = JSON.parse(stripCodeFence(content));
  } catch {
    return { ok: false, stage: "json", reason: "不是合法的 JSON" };
  }
  const verified = analysisResultSchema.safeParse(data);
  if (!verified.success) {
    const first = verified.error.issues
      .slice(0, 3)
      .map((i) => `${i.path.join(".") || "根对象"}：${i.message}`)
      .join("；");
    return { ok: false, stage: "schema", reason: first };
  }
  return { ok: true, data: verified.data as AnalysisResult };
}

export function stripCodeFence(text: string) {
  const t = text.trim();
  const m = t.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  return m ? m[1] : t;
}
