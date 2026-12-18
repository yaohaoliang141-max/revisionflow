"use client";

import { useEffect, useRef, useState } from "react";
import { FileText, Plus, RotateCcw, Users } from "lucide-react";
import { AppHeader } from "@/components/app-header";
import { FeedbackSourceCard } from "@/components/feedback-source-card";
import { FileUpload } from "@/components/file-upload";
import { PrivacyDialog } from "@/components/privacy-dialog";
import { ResultsDashboard, type Verification } from "@/components/results-dashboard";
import { sampleProject, sampleResult, sampleSources } from "@/lib/sample-data";
import { DEFAULT_PROVIDER, PROVIDERS, type ProviderId } from "@/lib/providers";
import { verifyReport } from "@/lib/verify";
import {
  PROJECT_TYPES,
  type AnalysisResult,
  type FeedbackSource,
  type ProjectContext,
  type Usage,
} from "@/lib/types";
import {
  appendFeedbackSources,
  canAnalyse,
  MAX_TOTAL_CHARS,
  nextFeedbackId,
  removeFeedbackSource,
  totalFeedbackCharacters,
} from "@/lib/validation";

type ProviderChoice = ProviderId | "custom";
type CustomInfo = { model: string; hasServerKey: boolean } | null;

const blankProject: ProjectContext = {
  name: "",
  type: "视频制作",
  description: "",
  currentVersion: "",
  team: [],
};
const blankSource = (id: string): FeedbackSource => ({
  id,
  name: "",
  channel: "邮件",
  author: "",
  authorRole: "",
  date: "",
  text: "",
});

export default function Home() {
  const [project, setProject] = useState<ProjectContext>(blankProject);
  const [sources, setSources] = useState<FeedbackSource[]>([blankSource("F001")]);
  const [provider, setProvider] = useState<ProviderChoice>(DEFAULT_PROVIDER);
  const [custom, setCustom] = useState<CustomInfo>(null);
  const [apiKey, setApiKey] = useState("");
  const [model, setModel] = useState(PROVIDERS[DEFAULT_PROVIDER].defaultModel);
  const [result, setResult] = useState<AnalysisResult>();
  const [verification, setVerification] = useState<Verification>();
  const [usage, setUsage] = useState<Usage>();
  const [resultModel, setResultModel] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [privacy, setPrivacy] = useState(false);
  const abortRef = useRef<AbortController>(null);

  useEffect(() => {
    fetch("/api/analyze")
      .then((r) => r.json())
      .then((d) => setCustom(d.custom ?? null))
      .catch(() => setCustom(null));
  }, []);

  const keyOptional = provider === "custom" && Boolean(custom?.hasServerKey);
  const totalCharacters = totalFeedbackCharacters(sources);
  const canRunAnalysis = canAnalyse(project, sources, keyOptional ? "server" : apiKey, model);

  function switchProvider(next: ProviderChoice) {
    setProvider(next);
    setModel(next === "custom" ? (custom?.model ?? "") : PROVIDERS[next].defaultModel);
    setError("");
  }

  function updateTeam(index: number, key: "name" | "role", value: string) {
    setProject((current) => ({
      ...current,
      team: current.team.map((person, personIndex) =>
        personIndex === index ? { ...person, [key]: value } : person,
      ),
    }));
  }

  function loadSample() {
    setProject(sampleProject);
    setSources(sampleSources);
    setResult(undefined);
    setError("");
  }

  async function analyse() {
    if (!canRunAnalysis) return;
    const controller = new AbortController();
    abortRef.current = controller;
    setLoading(true);
    setError("");

    try {
      const response = await fetch("/api/analyze", {
        method: "POST",
        signal: controller.signal,
        headers: { "Content-Type": "application/json", "x-api-key": apiKey },
        body: JSON.stringify({
          project,
          sources: sources.filter((source) => source.text.trim()),
          model,
          provider,
        }),
      });
      const payload = await response.json();
      if (!payload.success) {
        setError(payload.error?.message || "分析未能完成。");
        return;
      }
      setResult(payload.data);
      setVerification(payload.verification);
      setUsage(payload.usage);
      setResultModel(payload.model);
    } catch (err) {
      setError(
        err instanceof Error && err.name === "AbortError"
          ? "已取消本次分析。"
          : "无法连接分析服务，请检查网络后重试。",
      );
    } finally {
      setLoading(false);
      abortRef.current = null;
    }
  }

  const keyLabel =
    provider === "custom" ? "API Key" : `${PROVIDERS[provider].label.split("（")[0]} API Key`;

  return (
    <main className="shell">
      <AppHeader onPrivacy={() => setPrivacy(true)} />
      <section className="hero">
        <div className="eyebrow">客户反馈 → 修改计划</div>
        <h1>把零散的客户反馈，整理成一份清楚的修改计划。</h1>
        <p>合并重复意见、找出矛盾、列出待确认事项。每条任务都附原文证据，并经过逐字核验。</p>
      </section>

      <div className="layout">
        <section className="panel">
          <div className="panel-head">
            <div>
              <span className="step">第 1 步</span>
              <h2>项目背景</h2>
            </div>
            <button className="btn small" onClick={loadSample}>
              载入示例项目
            </button>
          </div>
          <div className="section">
            <div className="grid">
              <label className="field">
                项目名称 *
                <input
                  className="input"
                  value={project.name}
                  onChange={(event) => setProject({ ...project, name: event.target.value })}
                  placeholder="例如：春季新品发布视频"
                />
              </label>
              <label className="field">
                项目类型
                <select
                  value={project.type}
                  onChange={(event) =>
                    setProject({ ...project, type: event.target.value as ProjectContext["type"] })
                  }
                >
                  {PROJECT_TYPES.map((type) => (
                    <option key={type}>{type}</option>
                  ))}
                </select>
              </label>
            </div>
            <label className="field">
              项目说明
              <textarea
                value={project.description}
                onChange={(event) => setProject({ ...project, description: event.target.value })}
                placeholder="简要说明项目内容、交付物、当前版本和主要目标。"
              />
            </label>
            <label className="field">
              当前版本
              <input
                className="input"
                value={project.currentVersion}
                onChange={(event) => setProject({ ...project, currentVersion: event.target.value })}
                placeholder="例如：粗剪第 4 版"
              />
            </label>
            <h3>
              <Users size={15} aria-hidden="true" /> 团队成员
            </h3>
            <p className="help">负责人只能从这里的名单中选择；不填团队时，负责人一律为"未分配"。</p>
            {project.team.map((person, index) => (
              <div className="team-row" key={person.id}>
                <input
                  className="input"
                  aria-label={`成员 ${index + 1} 姓名`}
                  placeholder="姓名"
                  value={person.name}
                  onChange={(event) => updateTeam(index, "name", event.target.value)}
                />
                <input
                  className="input"
                  aria-label={`成员 ${index + 1} 角色`}
                  placeholder="角色"
                  value={person.role}
                  onChange={(event) => updateTeam(index, "role", event.target.value)}
                />
                <button
                  className="btn small danger"
                  onClick={() =>
                    setProject((current) => ({
                      ...current,
                      team: current.team.filter((_, personIndex) => personIndex !== index),
                    }))
                  }
                >
                  移除
                </button>
              </div>
            ))}
            <button
              className="btn small"
              onClick={() =>
                setProject((current) => ({
                  ...current,
                  team: [...current.team, { id: crypto.randomUUID(), name: "", role: "" }],
                }))
              }
            >
              <Plus size={14} /> 添加成员
            </button>
          </div>

          <div className="panel-head">
            <div>
              <span className="step">第 2 步</span>
              <h2>客户反馈</h2>
            </div>
            <button
              className="btn small danger"
              onClick={() => {
                setSources([blankSource("F001")]);
                setError("");
              }}
            >
              <RotateCcw size={14} /> 清空全部反馈
            </button>
          </div>
          <div className="section">
            <FileUpload
              count={sources.length}
              onAdd={(files) => {
                setSources((current) => appendFeedbackSources(current, files));
                setError("");
              }}
              onError={setError}
            />
            <p className="note">
              导入的内容可以继续编辑。当前共 {totalCharacters.toLocaleString()} /{" "}
              {MAX_TOTAL_CHARS.toLocaleString()} 字。
            </p>
            {sources.map((source, index) => (
              <FeedbackSourceCard
                key={source.id}
                source={source}
                first={index === 0}
                last={index === sources.length - 1}
                onChange={(value) =>
                  setSources((current) =>
                    current.map((item, itemIndex) => (itemIndex === index ? value : item)),
                  )
                }
                onRemove={() => setSources((current) => removeFeedbackSource(current, source.id))}
                onMove={(direction) =>
                  setSources((current) => {
                    const next = [...current];
                    [next[index], next[index + direction]] = [next[index + direction], next[index]];
                    return next;
                  })
                }
              />
            ))}
            <button
              className="btn small"
              onClick={() =>
                setSources((current) => [...current, blankSource(nextFeedbackId(current))])
              }
            >
              <Plus size={14} /> 添加一条反馈
            </button>
          </div>

          <div className="section">
            <span className="step">模型设置</span>
            <h3>选择分析用的模型</h3>
            <label className="field">
              模型服务商
              <select
                aria-label="模型服务商"
                value={provider}
                onChange={(event) => switchProvider(event.target.value as ProviderChoice)}
              >
                {Object.values(PROVIDERS).map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.label}
                  </option>
                ))}
                {custom && <option value="custom">自定义接口（服务器已配置）</option>}
              </select>
            </label>
            <label className="field">
              {keyLabel}
              {keyOptional ? "（可留空，使用服务器配置的 Key）" : ""}
              <input
                className="input"
                type="password"
                autoComplete="off"
                value={apiKey}
                onChange={(event) => setApiKey(event.target.value)}
                placeholder={provider === "custom" ? "" : PROVIDERS[provider].keyHint}
              />
            </label>
            <label className="field">
              模型名称
              <input
                className="input"
                value={model}
                onChange={(event) => setModel(event.target.value)}
              />
            </label>
            <p className="help">
              Key 只用于本次分析，不会写入数据库、文件、Cookie 或浏览器存储，刷新页面即清除。
            </p>
            <p className="note">
              {provider === "deepseek"
                ? "DeepSeek 使用 JSON 输出模式，结构由程序校验；不合格时会自动让模型修正一次。"
                : provider === "openrouter"
                  ? "OpenRouter 默认使用支持严格结构化输出的 GPT-4o，也可以填写其他兼容模型。"
                  : "自定义接口由部署者配置，适合公司内网模型或本地模型。"}
              分析时，反馈内容会发送给所选的模型服务商，数据政策以服务商说明为准。
            </p>
            {error && (
              <p className="error" role="alert">
                {error}
              </p>
            )}
          </div>
          <div className="actionbar">
            <span className="note">
              {totalCharacters > MAX_TOTAL_CHARS
                ? `请把反馈删减到 ${MAX_TOTAL_CHARS.toLocaleString()} 字以内。`
                : "带 * 的项目和 API Key 为必填。"}
            </span>
            {loading ? (
              <button className="btn danger" onClick={() => abortRef.current?.abort()}>
                取消分析
              </button>
            ) : (
              <button
                className="btn primary"
                disabled={!canRunAnalysis}
                onClick={() => void analyse()}
              >
                开始分析
              </button>
            )}
          </div>
        </section>

        {loading ? (
          <section className="panel loading" aria-live="polite">
            <div className="spinner" />
            <b>正在分析反馈</b>
            <p className="muted">正在生成可追溯的修改计划，通常需要 20 到 60 秒。</p>
          </section>
        ) : result ? (
          <ResultsDashboard
            key={resultModel + result.meta.project_name + result.revision_items.length}
            initial={result}
            verification={verification}
            project={project}
            sources={sources}
            model={resultModel || model}
            usage={usage}
          />
        ) : (
          <section className="panel report-empty">
            <FileText size={34} />
            <h2>修改计划会显示在这里</h2>
            <p>添加反馈并填写 API Key 即可开始分析；也可以先用内置示例看看完整效果。</p>
            <button
              className="btn primary"
              onClick={() => {
                loadSample();
                const checked = verifyReport(sampleResult, sampleSources, sampleProject.team);
                setResult(checked.result);
                setVerification({ issues: checked.issues, stats: checked.stats });
                setUsage(undefined);
                setResultModel("内置示例");
              }}
            >
              查看示例报告
            </button>
          </section>
        )}
      </div>
      {privacy && <PrivacyDialog onClose={() => setPrivacy(false)} />}
    </main>
  );
}
