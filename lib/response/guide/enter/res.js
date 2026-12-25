import { showOnboardingRecovery } from "../../onboarding/context.js";
import { selects } from "../../config.js";
import { runRobotBusiness } from "../../robotBusiness.js";
import { onResponse, useEvent } from "alemonjs";

//#region src/response/guide/enter/res.ts
var res_default = onResponse(selects, async (event) => {
	const [, parentNext] = useEvent();
	try {
		await runRobotBusiness(event, "guide.enter", {}, () => ({}), parentNext);
	} catch {
		await showOnboardingRecovery(event, /* @__PURE__ */ new Error("暂时无法确认引气结果，请核对境界和起步资源。"));
	}
});

//#endregion
export { res_default as default };