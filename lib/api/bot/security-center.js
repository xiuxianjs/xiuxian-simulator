//#region src/api/bot/security-center.ts
/** Pure projection of the security-center display fields. */
function parseRobotSecurityCenter(value, uid) {
	const row = value;
	if (row?.playerId !== uid || !Number.isInteger(uid) || uid <= 0 || typeof row.name !== "string" || typeof row.hasPassword !== "boolean") throw new Error("安全中心响应不完整");
	return {
		name: row.name,
		id: uid,
		hasPassword: row.hasPassword
	};
}

//#endregion
export { parseRobotSecurityCenter };