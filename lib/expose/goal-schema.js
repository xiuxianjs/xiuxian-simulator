import { boolean, list, object, text } from "./schema.js";

//#region src/expose/goal-schema.ts
const taskList = list(object({
	id: text,
	label: text,
	detail: text,
	met: boolean,
	needs: list(text),
	watch: list(text),
	next: text
}));

//#endregion
export { taskList };