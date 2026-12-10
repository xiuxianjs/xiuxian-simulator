import { isRecord } from "../core/helpers.js";
import { BackendAPIError } from "./client.js";

//#region src/api/bot/account-validation.ts
function requireAccountResponse(valid, request) {
	if (!valid) throw new BackendAPIError("账号接口返回不完整，请更新服务端后重试", "SDK_INVALID_RESPONSE", void 0, request?.requestId);
}
function validProfile(data) {
	return isRecord(data) && Number.isInteger(data.playerId) && Number(data.playerId) > 0 && typeof data.name === "string" && typeof data.hasPassword === "boolean";
}
function validPasswordResult(data) {
	return isRecord(data) && data.updated === true && Number.isInteger(data.playerId) && Number(data.playerId) > 0 && typeof data.bid === "string" && data.bid.length > 0 && Number.isInteger(data.minLength) && Number(data.minLength) > 0;
}
function validRoleSwitch(data) {
	return isRecord(data) && Number.isInteger(data.fromUid) && Number(data.fromUid) > 0 && typeof data.fromName === "string" && Number.isInteger(data.toUid) && Number(data.toUid) > 0 && typeof data.toName === "string" && typeof data.cacheCleared === "boolean";
}

//#endregion
export { requireAccountResponse, validPasswordResult, validProfile, validRoleSwitch };