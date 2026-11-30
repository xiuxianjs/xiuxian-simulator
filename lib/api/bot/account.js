import { requestBackend, writeContext } from "./client.js";
import { requireAccountResponse, validPasswordResult, validProfile, validRoleSwitch } from "./account-validation.js";

//#region src/api/bot/account.ts
async function switchBackendRole(bid, targetPlayerId, request) {
	const data = await requestBackend(bid, "post_auth_roles_switch", {
		body: { targetPlayerId },
		...writeContext(request)
	});
	requireAccountResponse(validRoleSwitch(data), request);
	return data;
}
async function getBackendSecurityProfile(bid, request) {
	const data = await requestBackend(bid, "get_auth_profile", { requestId: request?.requestId });
	requireAccountResponse(validProfile(data), request);
	return data;
}
async function setBackendPassword(bid, uid, password, request) {
	return parseBackendPasswordResult(await requestBackend(bid, "put_players_id_auth_password", {
		path: { id: uid },
		body: { password },
		...writeContext(request)
	}), request);
}
function parseBackendPasswordResult(value, request) {
	requireAccountResponse(validPasswordResult(value), request);
	return value;
}
async function issueBackendLoginWindow(bid, uid, request) {
	return parseBackendLoginWindow(await requestBackend(bid, "post_players_id_auth_temporary_password", {
		path: { id: uid },
		requestId: request.requestId
	}), uid, request);
}
function parseBackendLoginWindow(value, uid, request, standalone = false) {
	const data = value;
	requireAccountResponse(data !== null && typeof data === "object" && data.playerId === uid && typeof data.temporaryPassword === "string" && (standalone ? /^[A-Za-z0-9_-]{22}$/ : /^\d{8}$/).test(data.temporaryPassword) && Number.isInteger(data.expiresIn) && data.expiresIn > 0 && typeof data.expiresAt === "string" && Number.isFinite(Date.parse(data.expiresAt)), request);
	return data;
}

//#endregion
export { getBackendSecurityProfile, issueBackendLoginWindow, parseBackendLoginWindow, parseBackendPasswordResult, setBackendPassword, switchBackendRole };