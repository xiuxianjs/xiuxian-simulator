import { object } from "./schema.js";
import { ExposeError } from "alemonjs";

//#region src/expose/gameplay-contract.ts
const positiveId = {
	type: "integer",
	minimum: 1,
	maximum: Number.MAX_SAFE_INTEGER
};
const reference = {
	type: "string",
	minLength: 1,
	maxLength: 64
};
const choice = (...values) => ({
	type: "string",
	enum: values
});
const optionalFields = (properties) => object(properties, Object.keys(properties));
const passthrough = (value) => value;
function checkReference(value, ...kinds) {
	const match = /^r1_[a-z0-9]{1,13}_([a-z]+)_[a-z0-9]{1,13}_[a-f0-9]{24}$/.exec(value);
	if (!match || !kinds.includes(match[1])) throw new ExposeError("INVALID_INPUT", "请使用本操作原预览返回的完整确认引用");
}

//#endregion
export { checkReference, choice, optionalFields, passthrough, positiveId, reference };