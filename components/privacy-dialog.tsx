"use client";
import { X } from "lucide-react";
export function PrivacyDialog({ onClose }: { onClose: () => void }) {
  return (
    <div
      className="dialog-back"
      role="dialog"
      aria-modal="true"
      aria-labelledby="privacy-title"
      onMouseDown={onClose}
    >
      <section className="dialog" onMouseDown={(e) => e.stopPropagation()}>
        <button
          className="btn small"
          style={{ float: "right" }}
          aria-label="关闭隐私说明"
          onClick={onClose}
        >
          <X size={14} />
        </button>
        <h2 id="privacy-title">隐私与数据处理</h2>
        <ul>
          <li>RevisionFlow 不创建用户账号。</li>
          <li>RevisionFlow 不把项目保存到数据库。</li>
          <li>RevisionFlow 不保存 API Key。</li>
          <li>上传的文件在浏览器本地解析。</li>
          <li>
            点击分析时，提取出的项目内容会发送给你选择的模型服务商（DeepSeek、OpenRouter
            或部署者配置的内网模型）。
          </li>
          <li>
            在了解所选服务商的数据政策之前，请不要提交机密信息。对保密要求高的团队，建议部署者配置内网或本地模型。
          </li>
          <li>刷新页面会清除当前的 API Key 和未导出的项目。</li>
        </ul>
      </section>
    </div>
  );
}
