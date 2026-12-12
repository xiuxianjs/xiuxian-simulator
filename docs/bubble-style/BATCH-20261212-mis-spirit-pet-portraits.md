# 灵宠形象图接入 MIS

资料页、战宠面板、秘境获得灵宠、秘境灵宠事件、签到和群欢迎沿用原气泡版式。QQ 直接引用服务端返回的 HTTPS 图片，展示尺寸为 192 × 192。当前服未配置相应品种和血脉，或接口不可用时，照常发送文字气泡。

机器人通过带机器人令牌的 GET /api/v1/robot/spirit-pet-portraits 读取本服配置。服务端按已登记品种与血脉读取 MIS 写入的 game_configs 记录。打开下一次气泡时重新读取，群欢迎每批读取一次。

离线验证覆盖图片更换、不同血脉、查询失败和各出图入口。改前改后示意保存在仓库外的 bubble-style-mockups/spirit-pet-mis-portraits-20261212/comparison.png。
