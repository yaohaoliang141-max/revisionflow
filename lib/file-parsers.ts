import Papa from "papaparse";
export async function parseFeedbackFile(file: File): Promise<string> {
  const ext = file.name.toLowerCase().split(".").pop();
  if (!["txt", "md", "csv", "docx"].includes(ext || ""))
    throw new Error("仅支持 TXT、Markdown、CSV 和 DOCX 文件。");
  if (ext === "docx") {
    const mammoth = await import("mammoth");
    const result = await mammoth.extractRawText({ arrayBuffer: await file.arrayBuffer() });
    return result.value.trim();
  }
  const raw = await file.text();
  if (ext !== "csv") return raw.trim();
  const result = Papa.parse<Record<string, string>>(raw, { header: true, skipEmptyLines: true });
  if (result.errors.length) throw new Error("CSV 文件解析失败，请检查格式。");
  return result.data
    .map(
      (row, i) =>
        `第 ${i + 1} 行：\n${Object.entries(row)
          .filter(([, v]) => v !== undefined && v !== "")
          .map(([k, v]) => `${k}: ${v}`)
          .join("\n")}`,
    )
    .join("\n\n");
}
