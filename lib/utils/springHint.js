//#region src/utils/springHint.ts
const hints = /* @__PURE__ */ new WeakMap();
function setSpringHint(event, value) {
	hints.set(event, value);
}
function takeSpringHint(event) {
	if (!event) return;
	const hint = hints.get(event);
	hints.delete(event);
	return hint;
}

//#endregion
export { setSpringHint, takeSpringHint };