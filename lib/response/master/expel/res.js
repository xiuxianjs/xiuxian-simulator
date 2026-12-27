import { selects } from "../../config.js";
import { departure } from "../departureView.js";
import { onResponse } from "alemonjs";

//#region src/response/master/expel/res.ts
var res_default = onResponse(selects, (e) => departure(e, true));

//#endregion
export { res_default as default };