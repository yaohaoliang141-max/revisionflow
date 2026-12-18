/**
 * 模型服务商配置。所有服务商都走 OpenAI 兼容的 /chat/completions 接口。
 * - json_schema：服务端强制按 JSON Schema 输出（OpenRouter 上的 GPT-4o 等）。
 * - json_object：只保证输出是合法 JSON（DeepSeek），结构靠提示词 + Zod 校验 + 一次自动修复兜底。
 */
export type StructuredMode = "json_schema" | "json_object";

export interface ProviderPreset {
  id: ProviderId;
  label: string;
  baseUrl: string;
  defaultModel: string;
  mode: StructuredMode;
  maxOutputTokens: number;
  keyHint: string;
  envKey: string;
}

export type ProviderId = "deepseek" | "openrouter";

export const PROVIDERS: Record<ProviderId, ProviderPreset> = {
  deepseek: {
    id: "deepseek",
    label: "DeepSeek（深度求索）",
    baseUrl: "https://api.deepseek.com",
    defaultModel: "deepseek-chat",
    mode: "json_object",
    maxOutputTokens: 8192,
    keyHint: "sk-…",
    envKey: "DEEPSEEK_API_KEY",
  },
  openrouter: {
    id: "openrouter",
    label: "OpenRouter（GPT、Claude、Gemini 等）",
    baseUrl: "https://openrouter.ai/api/v1",
    defaultModel: "openai/gpt-4o-2024-08-06",
    mode: "json_schema",
    maxOutputTokens: 16000,
    keyHint: "sk-or-…",
    envKey: "OPENROUTER_API_KEY",
  },
};

export const DEFAULT_PROVIDER: ProviderId = "deepseek";

export const isProviderId = (value: unknown): value is ProviderId =>
  typeof value === "string" && value in PROVIDERS;

/**
 * 自定义接口地址（如本地 Ollama、vLLM、公司内网模型）只在设置了环境变量时开放，
 * 避免公开部署后被当成任意地址的转发器（SSRF）。
 */
export function customProviderFromEnv(env: Record<string, string | undefined>) {
  const baseUrl = env.REVISIONFLOW_BASE_URL?.trim();
  if (!baseUrl) return undefined;
  return {
    baseUrl: baseUrl.replace(/\/+$/, ""),
    model: env.REVISIONFLOW_MODEL?.trim() || "",
    mode: (env.REVISIONFLOW_MODE === "json_schema"
      ? "json_schema"
      : "json_object") as StructuredMode,
    maxOutputTokens: Number(env.REVISIONFLOW_MAX_TOKENS) || 8192,
    apiKey: env.REVISIONFLOW_API_KEY?.trim() || "",
  };
}
