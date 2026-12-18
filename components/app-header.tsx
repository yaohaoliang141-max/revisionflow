"use client";
import { Github, LockKeyhole } from "lucide-react";

export function AppHeader({ onPrivacy }: { onPrivacy: () => void }) {
  return (
    <header className="header">
      <div className="header-left">
        <div className="brand">
          Revision<span>Flow</span>
        </div>
        <span className="tagline">客户反馈 → 可追溯的修改计划</span>
      </div>
      <div className="header-actions">
        <button className="btn small" onClick={onPrivacy}>
          <LockKeyhole size={14} /> 隐私说明
        </button>
        <a
          className="btn small"
          href="https://github.com/yaohaoliang141-max/revisionflow"
          target="_blank"
          rel="noreferrer"
        >
          <Github size={14} /> GitHub
        </a>
      </div>
    </header>
  );
}
