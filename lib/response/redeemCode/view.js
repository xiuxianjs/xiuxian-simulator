//#region src/response/redeemCode/view.ts
const giftEntry = {
	label: "返回兑换码",
	command: "/兑换码"
};
const giftMail = {
	label: "查看邮件",
	command: "/我的邮件"
};
const giftBack = {
	label: "返回福利",
	command: "/更多 福利"
};
const giftInput = {
	label: "输入礼包码",
	command: "/礼包码 ",
	autoEnter: false
};
const giftRequirements = [
	"要求：输入发布方提供的真实兑换码，须在有效期和领取名额内使用。",
	"发放：兑换成功后奖励发送到邮件，需要领取附件。",
	"说明：个人专属码请在私聊输入。"
];
const refusalStatus = {
	礼包码不能为空: "请输入礼包码",
	礼包码不存在或已失效: "礼包码无效或已失效",
	礼包码不存在: "礼包码无效",
	礼包码无效: "礼包码无效",
	礼包码已过期: "礼包码已过期",
	礼包码尚未开始兑换: "活动尚未开始兑换",
	礼包码不在有效期内: "礼包码不在有效期内",
	礼包码已达到个人领取上限: "已达个人兑换上限",
	礼包码已领取: "礼包码已兑换",
	奖励已领取: "礼包码已兑换",
	礼包码已领完: "礼包名额已领完",
	礼包码已被使用或正在处理中: "兑换结果待核对",
	"礼包领取正在处理中，请稍后重试": "兑换结果待核对",
	运营服务未初始化: "兑换结果待核对",
	礼包码兑换记录无法核对: "兑换结果待核对",
	"游戏服务暂时不可用，请稍后重试。": "兑换结果待核对"
};
function giftRefusal(reason) {
	const [first, ...rest] = reason.split("\n");
	return {
		status: refusalStatus[first] ?? "兑换结果待核对",
		text: Object.hasOwn(refusalStatus, first) ? [first, ...rest.filter((line) => line === "" || line === "重复提醒")].join("\n") : "礼包码兑换结果待核对，请查看邮件。"
	};
}

//#endregion
export { giftBack, giftEntry, giftInput, giftMail, giftRefusal, giftRequirements };