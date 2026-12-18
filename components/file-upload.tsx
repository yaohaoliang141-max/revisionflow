"use client";

import { Upload } from "lucide-react";
import { useState } from "react";
import { parseFeedbackFile } from "@/lib/file-parsers";
import { MAX_FILE_BYTES, MAX_FILES } from "@/lib/validation";
import type { FeedbackSource } from "@/lib/types";

export function FileUpload({
  count,
  onAdd,
  onError,
}: {
  count: number;
  onAdd: (files: Omit<FeedbackSource, "id">[]) => void;
  onError: (message: string) => void;
}) {
  const [isDragging, setIsDragging] = useState(false);
  const [uploadMessage, setUploadMessage] = useState("");

  async function handleFiles(fileList: FileList | null) {
    if (!fileList) return;

    const files = Array.from(fileList);
    if (count + files.length > MAX_FILES) {
      onError(`最多只能有 ${MAX_FILES} 条反馈来源。`);
      return;
    }

    try {
      const parsedFiles = await Promise.all(
        files.map(async (file) => {
          if (file.size > MAX_FILE_BYTES) {
            throw new Error(`${file.name} 超过 5 MB 的单文件上限。`);
          }

          return {
            name: file.name,
            channel: "文档" as const,
            author: "",
            authorRole: "",
            date: "",
            text: await parseFeedbackFile(file),
          };
        }),
      );

      onAdd(parsedFiles);
      setUploadMessage(`已添加 ${parsedFiles.length} 个文件，可以继续编辑。`);
    } catch (error) {
      onError(error instanceof Error ? error.message : "有文件无法解析。");
    }
  }

  return (
    <div
      className={`drop ${isDragging ? "dragging" : ""}`}
      onDragOver={(event) => {
        event.preventDefault();
        setIsDragging(true);
      }}
      onDragLeave={() => setIsDragging(false)}
      onDrop={(event) => {
        event.preventDefault();
        setIsDragging(false);
        void handleFiles(event.dataTransfer.files);
      }}
    >
      <Upload size={19} aria-hidden="true" />
      <strong>把反馈文件拖到这里</strong>
      <div className="note">支持 TXT、MD、CSV、DOCX · 单个不超过 5 MB · 最多 10 个</div>
      <label className="btn small">
        <input
          type="file"
          multiple
          accept=".txt,.md,.csv,.docx"
          onChange={(event) => void handleFiles(event.target.files)}
        />
        选择文件
      </label>
      <p className="confirmation" role="status" aria-live="polite">
        {uploadMessage}
      </p>
    </div>
  );
}
