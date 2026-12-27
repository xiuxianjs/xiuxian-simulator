import { selects } from "../../config.js";
import { departure } from "../departureView.js";
import { onResponse } from "alemonjs";

//#region src/response/master/rebel/res.ts
var res_default = onResponse(selects, (e) => departure(e, false));

//#endregion
export { res_default as default };