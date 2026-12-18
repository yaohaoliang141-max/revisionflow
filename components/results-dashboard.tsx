"use client";

import { useMemo, useState } from "react";
import { Download, FileJson, FileSpreadsheet, Mail, Plus, Search } from "lucide-react";
import type {
  AnalysisResult,
  FeedbackSource,
  Priority,
  ProjectContext,
  Status,
  Usage,
} from "@/lib/types";
import {
  evidenceLabel,
  fullReportMarkdown,
  PRIORITY_LABEL,
  revisionPlanCsv,
  STATUS_LABEL,
  URGENCY_LABEL,
} from "@/lib/exports";
import { computeSummaryCounts, UNASSIGNED, type VerificationReport } from "@/lib/verify";
import { SourceViewer } from "./source-viewer";

export type Verification = Omit<VerificationReport, "result">;

const tabs = ["修改计划", "重复意见", "矛盾意见", "待澄清问题", "摘要", "客户回复"] as const;
type Tab = (typeof tabs)[number];

function download(text: string, name: string, type: string) {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  URL.revokeObjectURL(url);
}

async function copyText(text: string) {
  await navigator.clipboard?.writeText(text);
}

export function ResultsDashboard({
  initial,
  verification,
  project,
  sources,
  model,
  usage,
}: {
  initial: AnalysisResult;
  verification?: Verification;
  project: ProjectContext;
  sources: FeedbackSource[];
  model: string;
  usage?: Usage;
}) {
  const [result, setResult] = useState(initial);
  const [tab, setTab] = useState<Tab>("修改计划");
  const [search, setSearch] = useState("");
  const [priorityFilter, setPriorityFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [selectedSource, setSelectedSource] = useState<string>();
  const [confirmation, setConfirmation] = useState("");
  const teamNames = project.team.map((member) => member.name.trim()).filter(Boolean);

  const filteredItems = useMemo(
    () =>
      result.revision_items.filter(
        (item) =>
          (!search || Object.values(item).join(" ").toLowerCase().includes(search.toLowerCase())) &&
          (!priorityFilter || item.priority === priorityFilter) &&
          (!statusFilter || item.status === statusFilter),
      ),
    [result, search, priorityFilter, statusFilter],
  );
  const activeSource = sources.find((source) => source.id === selectedSource);
  const counts = computeSummaryCounts(result);

  function updateItem(id: string, change: Partial<AnalysisResult["revision_items"][number]>) {
    setResult((current) => ({
      ...current,
      revision_items: current.revision_items.map((item) =>
        item.id === id ? { ...item, ...change } : item,
      ),
    }));
  }

  async function copyWithConfirmation(text: string, message: string) {
    await copyText(text);
    setConfirmation(message);
  }

  function exportWithConfirmation(text: string, name: string, type: string) {
    download(text, name, type);
    setConfirmation(`已下载 ${name}。`);
  }

  return (
    <section className="panel report-enter" aria-label="修改计划报告">
      <div className="panel-head">
        <div>
          <span className="step">第 3 步</span>
          <h2>修改计划报告</h2>
        </div>
        <span className="muted">{result.meta.project_name}</span>
      </div>
      <div className="content">
        <p className="confirmation" role="status" aria-live="polite">
          {confirmation}
        </p>
        {usage && (
          <div className="note usage">
            模型：{model} · 输入 {usage.prompt_tokens ?? "—"} · 输出{" "}
            {usage.completion_tokens ?? "—"} · 合计 {usage.total_tokens ?? "—"} tokens
            {usage.cost !== undefined ? ` · 费用 $${usage.cost}` : ""}
          </div>
        )}
        {verification && (
          <div
            className={`verify-banner ${verification.stats.unverified_items ? "warn" : "ok"}`}
            role="status"
          >
            <b>
              证据核验：{verification.stats.verified_items} / {verification.stats.items}{" "}
              项任务的证据已在原文中逐字找到
            </b>
            {verification.stats.unverified_items > 0 && (
              <span>
                {" "}
                · {verification.stats.unverified_items}{" "}
                项未核验，已转为"待澄清"，请点开来源人工确认。
              </span>
            )}
          </div>
        )}
        {result.meta.warnings.length > 0 && (
          <ul className="warnings">
            {result.meta.warnings.map((w) => (
              <li key={w}>{w}</li>
            ))}
          </ul>
        )}
        <div className="export-row">
          <button
            className="btn small"
            onClick={() =>
              exportWithConfirmation(
                revisionPlanCsv(result),
                "修改计划.csv",
                "text/csv;charset=utf-8",
              )
            }
          >
            <FileSpreadsheet size={14} /> 导出 CSV
          </button>
          <button
            className="btn small"
            onClick={() =>
              exportWithConfirmation(
                fullReportMarkdown(project, result, model),
                "修改计划报告.md",
                "text/markdown",
              )
            }
          >
            <Download size={14} /> 导出 Markdown
          </button>
          <button
            className="btn small"
            onClick={() =>
              exportWithConfirmation(
                JSON.stringify(result, null, 2),
                "修改计划.json",
                "application/json",
              )
            }
          >
            <FileJson size={14} /> 导出 JSON
          </button>
          <button
            className="btn small"
            onClick={() =>
              void copyWithConfirmation(result.revision_summary.executive_summary, "已复制摘要。")
            }
          >
            复制摘要
          </button>
        </div>
        <div className="tabs" role="tablist">
          {tabs.map((tabName) => (
            <button
              role="tab"
              aria-selected={tab === tabName}
              className={`tab ${tab === tabName ? "active" : ""}`}
              key={tabName}
              onClick={() => setTab(tabName)}
            >
              {tabName}
            </button>
          ))}
        </div>
        <div className="tab-panel">
          {tab === "修改计划" && (
            <>
              <div className="toolbar">
                <div className="search-field">
                  <Search size={14} aria-hidden="true" />
                  <input
                    className="input"
                    aria-label="搜索修改任务"
                    placeholder="搜索"
                    value={search}
                    onChange={(event) => setSearch(event.target.value)}
                  />
                </div>
                <select
                  aria-label="按优先级筛选"
                  value={priorityFilter}
                  onChange={(event) => setPriorityFilter(event.target.value)}
                >
                  <option value="">全部优先级</option>
                  {(["high", "medium", "low"] as const).map((p) => (
                    <option key={p} value={p}>
                      {PRIORITY_LABEL[p]}
                    </option>
                  ))}
                </select>
                <select
                  aria-label="按状态筛选"
                  value={statusFilter}
                  onChange={(event) => setStatusFilter(event.target.value)}
                >
                  <option value="">全部状态</option>
                  {(["confirmed", "needs_clarification", "blocked"] as const).map((x) => (
                    <option key={x} value={x}>
                      {STATUS_LABEL[x]}
                    </option>
                  ))}
                </select>
                <button
                  className="btn small"
                  onClick={() =>
                    setResult((current) => ({
                      ...current,
                      revision_items: [
                        ...current.revision_items,
                        {
                          id: `R${String(
                            Math.max(
                              0,
                              ...current.revision_items.map((x) => Number(x.id.slice(1)) || 0),
                            ) + 1,
                          ).padStart(3, "0")}`,
                          asset: null,
                          location: null,
                          requested_change: "新的手动任务",
                          rationale: null,
                          priority: "medium",
                          owner: UNASSIGNED,
                          status: "confirmed",
                          source_refs: [],
                          evidence_quotes: [],
                          confidence: 1,
                        },
                      ],
                    }))
                  }
                >
                  <Plus size={14} /> 添加任务
                </button>
              </div>
              <div className="table-wrap">
                <table className="table">
                  <caption className="sr-only">修改计划</caption>
                  <thead>
                    <tr>
                      <th>编号</th>
                      <th>素材 / 位置</th>
                      <th>修改内容</th>
                      <th>优先级</th>
                      <th>负责人</th>
                      <th>状态</th>
                      <th>来源</th>
                      <th>证据</th>
                      <th>置信度</th>
                      <th>操作</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredItems.map((item) => (
                      <tr key={item.id}>
                        <td>{item.id}</td>
                        <td>
                          <input
                            className="input"
                            aria-label={`${item.id} 素材`}
                            placeholder="素材"
                            value={item.asset ?? ""}
                            onChange={(event) =>
                              updateItem(item.id, { asset: event.target.value || null })
                            }
                          />
                          <input
                            className="input"
                            aria-label={`${item.id} 位置`}
                            placeholder="位置"
                            value={item.location ?? ""}
                            onChange={(event) =>
                              updateItem(item.id, { location: event.target.value || null })
                            }
                          />
                        </td>
                        <td className="change">
                          <textarea
                            aria-label={`${item.id} 修改内容`}
                            value={item.requested_change}
                            onChange={(event) =>
                              updateItem(item.id, { requested_change: event.target.value })
                            }
                          />
                        </td>
                        <td>
                          <select
                            aria-label={`${item.id} 优先级`}
                            value={item.priority}
                            onChange={(event) =>
                              updateItem(item.id, { priority: event.target.value as Priority })
                            }
                          >
                            {(["high", "medium", "low"] as const).map((p) => (
                              <option key={p} value={p}>
                                {PRIORITY_LABEL[p]}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td>
                          <select
                            aria-label={`${item.id} 负责人`}
                            value={teamNames.includes(item.owner) ? item.owner : UNASSIGNED}
                            onChange={(event) => updateItem(item.id, { owner: event.target.value })}
                          >
                            <option>{UNASSIGNED}</option>
                            {teamNames.map((name) => (
                              <option key={name}>{name}</option>
                            ))}
                          </select>
                        </td>
                        <td>
                          <select
                            aria-label={`${item.id} 状态`}
                            value={item.status}
                            onChange={(event) =>
                              updateItem(item.id, { status: event.target.value as Status })
                            }
                          >
                            {(["confirmed", "needs_clarification", "blocked"] as const).map((x) => (
                              <option key={x} value={x}>
                                {STATUS_LABEL[x]}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td>
                          {item.source_refs.length
                            ? item.source_refs.map((id) => (
                                <button
                                  className="source-link"
                                  key={id}
                                  onClick={() => setSelectedSource(id)}
                                >
                                  {id}{" "}
                                </button>
                              ))
                            : "—"}
                        </td>
                        <td>
                          <span
                            className={`badge ${item.evidence_verified === false ? "badge-bad" : item.evidence_verified ? "badge-ok" : ""}`}
                            title={
                              item.evidence_verified === false
                                ? "证据无法在原文中找到，请点开来源人工核对"
                                : undefined
                            }
                          >
                            {evidenceLabel(item.evidence_verified)}
                          </span>
                        </td>
                        <td>{Math.round(item.confidence * 100)}%</td>
                        <td>
                          <button
                            className="btn small danger"
                            onClick={() =>
                              setResult((current) => ({
                                ...current,
                                revision_items: current.revision_items.filter(
                                  (entry) => entry.id !== item.id,
                                ),
                              }))
                            }
                          >
                            删除
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
          {tab === "重复意见" &&
            (result.duplicate_groups.length === 0 ? (
              <p className="muted">没有发现重复意见。</p>
            ) : (
              <div className="cards">
                {result.duplicate_groups.map((group) => (
                  <article className="card" key={group.id}>
                    <span className="eyebrow">{group.id}</span>
                    <h3>{group.summary}</h3>
                    <p>{group.explanation}</p>
                    <p>
                      {group.source_refs.map((id) => (
                        <button
                          className="source-link"
                          key={id}
                          onClick={() => setSelectedSource(id)}
                        >
                          {id}{" "}
                        </button>
                      ))}
                    </p>
                  </article>
                ))}
              </div>
            ))}
          {tab === "矛盾意见" &&
            (result.contradictions.length === 0 ? (
              <p className="muted">没有发现矛盾意见。</p>
            ) : (
              <div className="cards">
                {result.contradictions.map((contradiction) => (
                  <article className="card" key={contradiction.id}>
                    <span className="eyebrow">{contradiction.id} · 矛盾</span>
                    <h3>{contradiction.topic}</h3>
                    {contradiction.statements.map((statement, index) => (
                      <p key={index}>
                        <button
                          className="source-link"
                          onClick={() => setSelectedSource(statement.source_ref)}
                        >
                          {statement.source_ref}
                        </button>{" "}
                        — {statement.statement}
                      </p>
                    ))}
                    <p>
                      <b>原因：</b> {contradiction.why_conflicting}
                    </p>
                    <p>
                      <b>建议处理：</b>
                      {contradiction.suggested_resolution ?? "暂无建议。"}
                    </p>
                  </article>
                ))}
              </div>
            ))}
          {tab === "待澄清问题" && (
            <div className="cards">
              {(["before_work", "before_delivery", "optional"] as const).map((urgency) => (
                <div key={urgency}>
                  <h3 className="urgency-heading">{URGENCY_LABEL[urgency]}</h3>
                  {result.clarification_questions
                    .filter((question) => question.urgency === urgency)
                    .map((question) => (
                      <article className="card" key={question.id}>
                        <b>{question.id}</b>
                        <p>{question.question}</p>
                        <p>
                          {question.related_source_refs.map((id) => (
                            <button
                              className="source-link"
                              key={id}
                              onClick={() => setSelectedSource(id)}
                            >
                              {id}{" "}
                            </button>
                          ))}{" "}
                          {question.related_revision_ids.join(", ")}
                        </p>
                        <button
                          className="btn small"
                          onClick={() =>
                            void copyWithConfirmation(question.question, "已复制问题。")
                          }
                        >
                          复制问题
                        </button>
                      </article>
                    ))}
                </div>
              ))}
            </div>
          )}
          {tab === "摘要" && (
            <>
              <div className="meta-grid">
                {[
                  [counts.total, "任务总数"],
                  [counts.confirmed, "已确认"],
                  [counts.needs_clarification, "待澄清"],
                  [counts.blocked, "受阻"],
                  [counts.contradictions, "矛盾"],
                ].map(([value, label]) => (
                  <div className="metric" key={String(label)}>
                    <b>{value}</b>
                    <span>{label}</span>
                  </div>
                ))}
              </div>
              <article className="card">
                <h3>摘要</h3>
                <p>{result.revision_summary.executive_summary}</p>
                <h3>建议下一步</h3>
                <ul>
                  {result.revision_summary.next_actions.map((action) => (
                    <li key={action}>{action}</li>
                  ))}
                </ul>
              </article>
            </>
          )}
          {tab === "客户回复" && (
            <article className="card">
              <label className="field">
                <span>邮件主题</span>
                <input
                  className="input"
                  value={result.client_reply.subject}
                  onChange={(event) =>
                    setResult((current) => ({
                      ...current,
                      client_reply: { ...current.client_reply, subject: event.target.value },
                    }))
                  }
                />
              </label>
              <label className="field">
                <span>邮件正文</span>
                <textarea
                  className="email-body"
                  value={result.client_reply.body}
                  onChange={(event) =>
                    setResult((current) => ({
                      ...current,
                      client_reply: { ...current.client_reply, body: event.target.value },
                    }))
                  }
                />
              </label>
              <button
                className="btn small"
                onClick={() =>
                  void copyWithConfirmation(result.client_reply.subject, "已复制邮件主题。")
                }
              >
                复制主题
              </button>{" "}
              <button
                className="btn small"
                onClick={() =>
                  void copyWithConfirmation(
                    `${result.client_reply.subject}\n\n${result.client_reply.body}`,
                    "已复制整封邮件。",
                  )
                }
              >
                <Mail size={14} /> 复制整封邮件
              </button>
            </article>
          )}
        </div>
      </div>
      {activeSource && (
        <SourceViewer
          source={activeSource}
          items={result.revision_items}
          onClose={() => setSelectedSource(undefined)}
        />
      )}
    </section>
  );
}
