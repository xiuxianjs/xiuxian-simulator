import { buildBubble } from "../../../presentation/bubble.js";
import "../../../presentation/index.js";
import { useMessage as useMessage$1 } from "../../../../utils/useMessage.js";
import { selects } from "../../../config.js";
import { runRobotBusiness } from "../../../robotBusiness.js";
import { onResponse, useEvent } from "alemonjs";

//#region src/response/message/config/hideProfile/res.ts
var res_default = onResponse(selects, async (e) => {
	const [message] = useMessage$1();
	const bid = e?.UserId;
	const [, next] = useEvent();
	const isPrivate = e.isPrivate ?? false;
	const enabled = (e.MessageText ?? "").match(/^(!|！|\/|#|＃)?配置信息隐藏\s+(开启|关闭)$/)?.[2] === "开启";
	const loaded = await runRobotBusiness(e, "settings.hide-profile", { value: enabled }, (value) => {
		if (!value || typeof value !== "object" || !("hideProfile" in value) || typeof value.hideProfile !== "boolean") throw new Error("设置响应不完整");
		return value;
	}, next);
	if (loaded.handled) return;
	message.send(buildBubble({
		isPrivate,
		bid,
		title: "个人信息隐藏",
		status: "done",
		sections: [{ lines: [`个人信息隐藏已${loaded.data.hideProfile ? "开启" : "关闭"}`, loaded.data.hideProfile ? "其他玩家查看你的信息时将只能看到基本信息。" : "其他玩家可以查看你的详细属性信息。"] }]
	}));
});

//#endregion
export { res_default as default };