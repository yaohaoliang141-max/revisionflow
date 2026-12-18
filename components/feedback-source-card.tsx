"use client";
import { ChevronDown, ChevronUp, Trash2 } from "lucide-react";
import { CHANNELS, type FeedbackSource } from "@/lib/types";
export function FeedbackSourceCard({
  source,
  onChange,
  onRemove,
  onMove,
  first,
  last,
}: {
  source: FeedbackSource;
  onChange: (s: FeedbackSource) => void;
  onRemove: () => void;
  onMove: (d: -1 | 1) => void;
  first: boolean;
  last: boolean;
}) {
  const set = (key: keyof FeedbackSource, value: string) => onChange({ ...source, [key]: value });
  return (
    <article className="source">
      <div className="source-head">
        <span className="source-id">{source.id}</span>
        <div className="source-actions">
          <button
            className="btn small"
            disabled={first}
            aria-label={`上移 ${source.id}`}
            onClick={() => onMove(-1)}
          >
            <ChevronUp size={14} />
          </button>
          <button
            className="btn small"
            disabled={last}
            aria-label={`下移 ${source.id}`}
            onClick={() => onMove(1)}
          >
            <ChevronDown size={14} />
          </button>
          <button className="btn small danger" aria-label={`删除 ${source.id}`} onClick={onRemove}>
            <Trash2 size={14} />
          </button>
        </div>
      </div>
      <div className="grid">
        <div className="field">
          <label htmlFor={`${source.id}-name`}>来源名称</label>
          <input
            id={`${source.id}-name`}
            className="input"
            value={source.name}
            onChange={(e) => set("name", e.target.value)}
            placeholder="例如：设计评审邮件"
          />
        </div>
        <div className="field">
          <label htmlFor={`${source.id}-channel`}>渠道</label>
          <select
            id={`${source.id}-channel`}
            value={source.channel}
            onChange={(e) => set("channel", e.target.value)}
          >
            {CHANNELS.map((x) => (
              <option key={x}>{x}</option>
            ))}
          </select>
        </div>
        <div className="field">
          <label htmlFor={`${source.id}-author`}>提出人</label>
          <input
            id={`${source.id}-author`}
            className="input"
            value={source.author}
            onChange={(e) => set("author", e.target.value)}
          />
        </div>
        <div className="field">
          <label htmlFor={`${source.id}-role`}>提出人角色</label>
          <input
            id={`${source.id}-role`}
            className="input"
            value={source.authorRole}
            onChange={(e) => set("authorRole", e.target.value)}
          />
        </div>
      </div>
      <div className="field">
        <label htmlFor={`${source.id}-date`}>日期</label>
        <input
          id={`${source.id}-date`}
          className="input"
          type="date"
          value={source.date}
          onChange={(e) => set("date", e.target.value)}
        />
      </div>
      <div className="field" style={{ marginBottom: 0 }}>
        <label htmlFor={`${source.id}-text`}>反馈内容</label>
        <textarea
          id={`${source.id}-text`}
          value={source.text}
          onChange={(e) => set("text", e.target.value)}
          placeholder="把客户反馈粘贴到这里…"
        />
      </div>
    </article>
  );
}
