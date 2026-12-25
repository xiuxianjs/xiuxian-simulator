# 私聊登录直达日常助手

私聊 `/登录` 成功气泡由「进入游戏｜日常助手｜进入官网」改为「进入游戏｜助手｜官网」。保留返回安全中心和快捷栏。群聊与失败回执不发登录链接。

日常助手沿用当前服和同一次签发的临时凭据，凭据只放在 URL 片段中。登录页通过 `returnTo=/components/daily-helper` 打开助手。打开不自动执行任务，月卡要求不变。

验收覆盖 login-window、online-server-links 和 login-window-presentation。气泡对照图保存在仓库外的 `~/Documents/bubble-style-mockups/login-helper-short-20261225.png`。
