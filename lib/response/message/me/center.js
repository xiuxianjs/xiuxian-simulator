import { selects } from "../../config.js";
import { showPlayerHome } from "./res.js";
import { onResponse } from "alemonjs";

//#region src/response/message/me/center.ts
var center_default = onResponse(selects, (e) => showPlayerHome(e, "center"));

//#endregion
export { center_default as default };