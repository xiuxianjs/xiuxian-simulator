import { selects } from "../../config.js";
import { graduation } from "../graduationView.js";
import { onResponse } from "alemonjs";

//#region src/response/master/graduateApply/res.ts
var res_default = onResponse(selects, (e) => graduation(e, "apply"));

//#endregion
export { res_default as default };