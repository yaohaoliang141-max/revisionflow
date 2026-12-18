export const PROJECT_TYPES = [
  "视频制作",
  "平面设计",
  "UI/UX 设计",
  "网站开发",
  "软件开发",
  "新媒体运营",
  "摄影",
  "建筑设计",
  "室内设计",
  "其他",
] as const;
export type ProjectType = (typeof PROJECT_TYPES)[number];
export const CHANNELS = [
  "邮件",
  "会议纪要",
  "微信",
  "飞书",
  "钉钉",
  "企业微信",
  "电话沟通",
  "审片平台批注",
  "文档",
  "其他",
] as const;
export type Channel = (typeof CHANNELS)[number];
export interface TeamMember {
  id: string;
  name: string;
  role: string;
}
export interface ProjectContext {
  name: string;
  type: ProjectType;
  description: string;
  currentVersion: string;
  team: TeamMember[];
}
export interface FeedbackSource {
  id: string;
  name: string;
  channel: Channel;
  author: string;
  authorRole: string;
  date: string;
  text: string;
}
export type Priority = "high" | "medium" | "low";
export type Status = "confirmed" | "needs_clarification" | "blocked";
export type Urgency = "before_work" | "before_delivery" | "optional";
export interface EvidenceQuote {
  source_ref: string;
  quote: string;
  /** 由服务端核验后写入：引用是否真的出现在原文中。模型不会输出此字段。 */
  verified?: boolean;
}
export interface RevisionItem {
  id: string;
  asset: string | null;
  location: string | null;
  requested_change: string;
  rationale: string | null;
  priority: Priority;
  owner: string;
  status: Status;
  source_refs: string[];
  evidence_quotes: EvidenceQuote[];
  confidence: number;
  /** 由服务端核验后写入：至少一条证据能在原文中找到。手动添加的任务为 undefined。 */
  evidence_verified?: boolean;
}
export interface AnalysisResult {
  meta: {
    project_name: string;
    current_version: string | null;
    source_count: number;
    warnings: string[];
  };
  revision_items: RevisionItem[];
  duplicate_groups: { id: string; summary: string; source_refs: string[]; explanation: string }[];
  contradictions: {
    id: string;
    topic: string;
    statements: { source_ref: string; statement: string }[];
    why_conflicting: string;
    suggested_resolution: string | null;
  }[];
  clarification_questions: {
    id: string;
    question: string;
    related_source_refs: string[];
    related_revision_ids: string[];
    urgency: Urgency;
  }[];
  revision_summary: {
    executive_summary: string;
    confirmed_count: number;
    needs_clarification_count: number;
    blocked_count: number;
    contradiction_count: number;
    next_actions: string[];
  };
  client_reply: { subject: string; body: string };
}
export interface Usage {
  prompt_tokens?: number;
  completion_tokens?: number;
  total_tokens?: number;
  cost?: number;
}
