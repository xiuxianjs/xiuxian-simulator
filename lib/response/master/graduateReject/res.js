import { selects } from "../../config.js";
import { graduation } from "../graduationView.js";
import { onResponse } from "alemonjs";

//#region src/response/master/graduateReject/res.ts
var res_default = onResponse(selects, (e) => graduation(e, "reject"));

//#endregion
export { res_default as default };