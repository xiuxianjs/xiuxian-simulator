//#region src/response/detailOrigin.ts
function originSuffix(page) {
	return Number.isSafeInteger(page) && page > 1 ? ` p${page}` : "";
}
function detailOrigin(text = "") {
	const match = /\s+p([1-9]\d*)\s*$/u.exec(text);
	const page = Number(match?.[1]);
	return {
		input: match ? text.slice(0, match.index) : text,
		suffix: originSuffix(page),
		back: (command) => originSuffix(page) ? `${command} ${page}` : command
	};
}

//#endregion
export { detailOrigin, originSuffix };