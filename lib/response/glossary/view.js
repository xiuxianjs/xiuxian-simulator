//#region src/response/glossary/view.ts
const glossarySearch = {
	label: "搜索词条",
	command: "/词典 ",
	autoEnter: false
};
const glossaryCategory = {
	label: "分类目录",
	command: "/词典分类"
};
const glossaryBack = {
	label: "返回词典",
	command: "/词典"
};
const glossaryEdit = [{
	label: "申请编辑",
	command: "/申请词典编辑权限"
}, {
	label: "录入词典",
	command: "/录入词典"
}];
function glossaryEntry(entry) {
	const preview = [...entry.content];
	return {
		title: entry.keyword,
		lines: [`分类：${entry.category}`, `释义：${preview.slice(0, 30).join("")}${preview.length > 30 ? "..." : ""}`],
		actions: [{
			label: "查看词条",
			command: `/词典 ${entry.keyword}`,
			autoEnter: false
		}]
	};
}

//#endregion
export { glossaryBack, glossaryCategory, glossaryEdit, glossaryEntry, glossarySearch };