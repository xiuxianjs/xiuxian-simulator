# 新手引导入口复核（A 组）

本轮属于 A 组复核类结论：`onboarding/res.ts` 为引导分流入口，渲染委托统一 onboarding 渲染器（主展示已用 `presentation.section`），记录为「复核合格（委托统一渲染器）」，未改代码。

## 复核依据

- `src/response/onboarding/res.ts` 只做：`!` 前缀放行、`/继续引导|退出引导` 与引导按钮版本判定、目录页码校验与失效恢复、`onboarding.view/action/exit` 请求转发与异常恢复；文件内不构造 Markdown/气泡内容。
- 展示由 `onboarding/context.ts` 的 `showOnboarding` / `showOnboardingRecovery` / `sendOnboardingFollowup` 负责：主事实行与引导动作使用 `presentation.section`（`context.ts:245` 等），引导文字经 `guideText` 审核，按钮有 `autoEnter:false` 手动预填语义与 `kk` 键盘回退文字版；`followup.ts` 同样把结算回执包入 `section`。
- 指令/权限门槛、引导版本校验、Context 生命周期与之前「onboarding」批次保持一致。

## 验证

- `node tools/run-framework-tests.mjs --filter=onboarding --offline` → **63/66**，3 个既有失败（`onboarding-milestones.test.ts`、`角色已建档但引导待补时发送恢复按钮`、`real scope isolates users…`）与改动前基线（b7c71c03）完全相同，非本批复核范围引入；无源码改动。
- 本批仅更新台账与记录。

## 提交

- 台账更新提交记录在 main（本轮提交）。
