import { z } from "zod";
const nullable = <T extends z.ZodTypeAny>(x: T) => z.union([x, z.null()]);
export const feedbackSourceSchema = z.object({
  id: z.string().regex(/^F\d{3}$/),
  name: z.string(),
  channel: z.string(),
  author: z.string(),
  authorRole: z.string(),
  date: z.string(),
  text: z.string().min(1),
});
const item = z.object({
  id: z.string(),
  asset: nullable(z.string()),
  location: nullable(z.string()),
  requested_change: z.string(),
  rationale: nullable(z.string()),
  priority: z.enum(["high", "medium", "low"]),
  owner: z.string(),
  status: z.enum(["confirmed", "needs_clarification", "blocked"]),
  source_refs: z.array(z.string()).min(1),
  evidence_quotes: z
    .array(
      z.object({
        source_ref: z.string(),
        quote: z.string().max(200),
        verified: z.boolean().optional(),
      }),
    )
    .min(1),
  confidence: z.number().min(0).max(1),
  evidence_verified: z.boolean().optional(),
});
export const analysisResultSchema = z.object({
  meta: z.object({
    project_name: z.string(),
    current_version: nullable(z.string()),
    source_count: z.number().int().nonnegative(),
    warnings: z.array(z.string()),
  }),
  revision_items: z.array(item),
  duplicate_groups: z.array(
    z.object({
      id: z.string(),
      summary: z.string(),
      source_refs: z.array(z.string()),
      explanation: z.string(),
    }),
  ),
  contradictions: z.array(
    z.object({
      id: z.string(),
      topic: z.string(),
      statements: z.array(z.object({ source_ref: z.string(), statement: z.string() })),
      why_conflicting: z.string(),
      suggested_resolution: nullable(z.string()),
    }),
  ),
  clarification_questions: z.array(
    z.object({
      id: z.string(),
      question: z.string(),
      related_source_refs: z.array(z.string()),
      related_revision_ids: z.array(z.string()),
      urgency: z.enum(["before_work", "before_delivery", "optional"]),
    }),
  ),
  revision_summary: z.object({
    executive_summary: z.string(),
    confirmed_count: z.number().int().nonnegative(),
    needs_clarification_count: z.number().int().nonnegative(),
    blocked_count: z.number().int().nonnegative(),
    contradiction_count: z.number().int().nonnegative(),
    next_actions: z.array(z.string()),
  }),
  client_reply: z.object({ subject: z.string(), body: z.string() }),
});
export const analysisRequestSchema = z.object({
  project: z.object({
    name: z.string().trim().min(1),
    type: z.string(),
    description: z.string(),
    currentVersion: z.string(),
    team: z.array(z.object({ id: z.string(), name: z.string(), role: z.string() })),
  }),
  sources: z.array(feedbackSourceSchema).min(1).max(50),
  model: z.string().trim().min(1).max(200),
  provider: z.enum(["deepseek", "openrouter", "custom"]).default("deepseek"),
});
export const analysisJsonSchema = {
  name: "revisionflow_analysis",
  strict: true,
  schema: {
    type: "object",
    additionalProperties: false,
    required: [
      "meta",
      "revision_items",
      "duplicate_groups",
      "contradictions",
      "clarification_questions",
      "revision_summary",
      "client_reply",
    ],
    properties: {
      meta: {
        type: "object",
        additionalProperties: false,
        required: ["project_name", "current_version", "source_count", "warnings"],
        properties: {
          project_name: { type: "string" },
          current_version: { type: ["string", "null"] },
          source_count: { type: "integer" },
          warnings: { type: "array", items: { type: "string" } },
        },
      },
      revision_items: {
        type: "array",
        items: {
          type: "object",
          additionalProperties: false,
          required: [
            "id",
            "asset",
            "location",
            "requested_change",
            "rationale",
            "priority",
            "owner",
            "status",
            "source_refs",
            "evidence_quotes",
            "confidence",
          ],
          properties: {
            id: { type: "string" },
            asset: { type: ["string", "null"] },
            location: { type: ["string", "null"] },
            requested_change: { type: "string" },
            rationale: { type: ["string", "null"] },
            priority: { enum: ["high", "medium", "low"] },
            owner: { type: "string" },
            status: { enum: ["confirmed", "needs_clarification", "blocked"] },
            source_refs: { type: "array", items: { type: "string" }, minItems: 1 },
            evidence_quotes: {
              type: "array",
              items: {
                type: "object",
                additionalProperties: false,
                required: ["source_ref", "quote"],
                properties: {
                  source_ref: { type: "string" },
                  quote: { type: "string", maxLength: 200 },
                },
              },
              minItems: 1,
            },
            confidence: { type: "number", minimum: 0, maximum: 1 },
          },
        },
      },
      duplicate_groups: {
        type: "array",
        items: {
          type: "object",
          additionalProperties: false,
          required: ["id", "summary", "source_refs", "explanation"],
          properties: {
            id: { type: "string" },
            summary: { type: "string" },
            source_refs: { type: "array", items: { type: "string" } },
            explanation: { type: "string" },
          },
        },
      },
      contradictions: {
        type: "array",
        items: {
          type: "object",
          additionalProperties: false,
          required: ["id", "topic", "statements", "why_conflicting", "suggested_resolution"],
          properties: {
            id: { type: "string" },
            topic: { type: "string" },
            statements: {
              type: "array",
              items: {
                type: "object",
                additionalProperties: false,
                required: ["source_ref", "statement"],
                properties: { source_ref: { type: "string" }, statement: { type: "string" } },
              },
            },
            why_conflicting: { type: "string" },
            suggested_resolution: { type: ["string", "null"] },
          },
        },
      },
      clarification_questions: {
        type: "array",
        items: {
          type: "object",
          additionalProperties: false,
          required: ["id", "question", "related_source_refs", "related_revision_ids", "urgency"],
          properties: {
            id: { type: "string" },
            question: { type: "string" },
            related_source_refs: { type: "array", items: { type: "string" } },
            related_revision_ids: { type: "array", items: { type: "string" } },
            urgency: { enum: ["before_work", "before_delivery", "optional"] },
          },
        },
      },
      revision_summary: {
        type: "object",
        additionalProperties: false,
        required: [
          "executive_summary",
          "confirmed_count",
          "needs_clarification_count",
          "blocked_count",
          "contradiction_count",
          "next_actions",
        ],
        properties: {
          executive_summary: { type: "string" },
          confirmed_count: { type: "integer" },
          needs_clarification_count: { type: "integer" },
          blocked_count: { type: "integer" },
          contradiction_count: { type: "integer" },
          next_actions: { type: "array", items: { type: "string" } },
        },
      },
      client_reply: {
        type: "object",
        additionalProperties: false,
        required: ["subject", "body"],
        properties: { subject: { type: "string" }, body: { type: "string" } },
      },
    },
  },
} as const;
