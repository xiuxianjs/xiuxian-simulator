import { selects } from "../../config.js";
import { showPlayerHome } from "./res.js";
import { onResponse } from "alemonjs";

//#region src/response/message/me/assets.ts
var assets_default = onResponse(selects, (e) => showPlayerHome(e, "assets"));

//#endregion
export { assets_default as default };