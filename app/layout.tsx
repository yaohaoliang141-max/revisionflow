import type { Metadata } from "next";
import "./globals.css";
export const metadata: Metadata = {
  title: "RevisionFlow",
  description: "把零散的客户反馈整理成可追溯的修改计划。",
};
export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="zh-CN">
      <body>{children}</body>
    </html>
  );
}
