import { chromium } from "@playwright/test";

const browser = await chromium.launch({
  headless: true,
  ...(process.env.PW_CHANNEL ? { channel: process.env.PW_CHANNEL } : {}),
});
const page = await browser.newPage({
  viewport: { width: 1440, height: 980 },
  deviceScaleFactor: 1,
});

await page.goto("http://127.0.0.1:3000", { waitUntil: "networkidle" });
await page.screenshot({ path: "public/screenshots/workspace.png", fullPage: false });

await page.getByRole("button", { name: "查看示例报告" }).click();
await page.getByRole("tab", { name: "修改计划" }).waitFor();
await page.waitForTimeout(350);
await page.screenshot({ path: "public/screenshots/sample-report.png", fullPage: false });

await browser.close();
