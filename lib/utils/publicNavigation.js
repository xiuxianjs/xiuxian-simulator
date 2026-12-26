//#region src/utils/publicNavigation.ts
const navigation = /* @__PURE__ */ new WeakSet();
function markPublicNavigation(node) {
	navigation.add(node);
}
function isPublicNavigation(node) {
	return navigation.has(node);
}
function hasPublicNavigation(nodes) {
	return nodes.some((node) => isPublicNavigation(node) || node.type === "BT.group" && node.value.some(isPublicNavigation));
}

//#endregion
export { hasPublicNavigation, isPublicNavigation, markPublicNavigation };