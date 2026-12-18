import { test, expect } from "@playwright/test";
test("示例项目和示例报告可以正常交互", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByText("RevisionFlow", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "载入示例项目" }).click();
  await expect(page.locator("input").first()).toHaveValue("春季新品发布视频");
  await page.getByRole("button", { name: "查看示例报告" }).click();
  await expect(page.getByText(/证据核验：5 \/ 5/)).toBeVisible();
  for (const tab of ["修改计划", "重复意见", "矛盾意见", "待澄清问题", "摘要", "客户回复"]) {
    await page.getByRole("tab", { name: tab }).click();
    await expect(page.getByRole("tab", { name: tab })).toHaveAttribute("aria-selected", "true");
  }
  await page.getByRole("tab", { name: "修改计划" }).click();
  await page.getByLabel("R001 状态").selectOption("blocked");
  await page.getByRole("tab", { name: "摘要" }).click();
  await expect(page.locator(".metric", { hasText: "受阻" }).locator("b")).toHaveText("2");
  await expect(page.getByRole("button", { name: /导出 CSV/ })).toBeVisible();
});

test("模型服务商默认是 DeepSeek，切换后模型名随之改变", async ({ page }) => {
  await page.goto("/");
  const select = page.getByLabel("模型服务商");
  await expect(select).toHaveValue("deepseek");
  await expect(page.getByLabel("模型名称")).toHaveValue("deepseek-chat");
  await select.selectOption("openrouter");
  await expect(page.getByLabel("模型名称")).toHaveValue("openai/gpt-4o-2024-08-06");
});
