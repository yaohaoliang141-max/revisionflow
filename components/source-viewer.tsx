"use client";
import { X } from "lucide-react";
import type { FeedbackSource, RevisionItem } from "@/lib/types";
export function SourceViewer({
  source,
  items,
  onClose,
}: {
  source: FeedbackSource;
  items: RevisionItem[];
  onClose: () => void;
}) {
  const quotes = items.flatMap((i) =>
    i.evidence_quotes.filter((q) => q.source_ref === source.id).map((q) => ({ ...q, item: i.id })),
  );
  return (
    <div className="sideback" onMouseDown={onClose}>
      <aside
        className="side"
        role="dialog"
        aria-modal="true"
        aria-label={`来源 ${source.id}`}
        onMouseDown={(e) => e.stopPropagation()}
      >
        <button className="btn small" style={{ float: "right" }} onClick={onClose}>
          <X size={14} /> 关闭
        </button>
        <span className="eyebrow">来源 {source.id}</span>
        <h2 style={{ marginTop: 7 }}>{source.name}</h2>
        <p className="muted">
          {source.channel} · {source.author || "提出人未知"}{" "}
          {source.authorRole && `(${source.authorRole})`} {source.date && `· ${source.date}`}
        </p>
        <h3>反馈原文</h3>
        <p style={{ whiteSpace: "pre-wrap", lineHeight: 1.6 }}>{source.text}</p>
        <h3>报告中引用的证据</h3>
        {quotes.length ? (
          quotes.map((q, i) => (
            <p className={`quote ${q.verified === false ? "unverified" : ""}`} key={i}>
              {q.quote}
              <br />
              <span className="muted">
                {q.item} ·{" "}
                {q.verified === false ? "⚠ 原文中找不到这句话" : q.verified ? "已核验" : "未核验"}
              </span>
            </p>
          ))
        ) : (
          <p className="muted">报告中没有任务引用这条反馈。</p>
        )}
      </aside>
    </div>
  );
}
