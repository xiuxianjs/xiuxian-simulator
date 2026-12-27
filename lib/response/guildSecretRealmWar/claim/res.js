import { parseBackendSecretRealmClaim } from "../../../api/bot/guild-secret-realm-war.js";
import { selects } from "../../config.js";
import { guild, home, runWar } from "../warView.js";
import { onResponse } from "alemonjs";

//#region src/response/guildSecretRealmWar/claim/res.ts
var res_default = onResponse(selects, (e) => {
	if (!/^[!！/#＃]?(?:灵脉攻防战|秘境攻防)领取奖励\s*$/.test((e.MessageText ?? "").trim())) return;
	return runWar(e, "secret-realm.claim", {}, parseBackendSecretRealmClaim, (data) => ({
		sections: [{ lines: [
			"领取成功：灵晶" + data.spiritCrystal + " ｜ 贡献" + data.contribution + " ｜ 宗门声望" + data.reputation,
			"结算占领：" + data.ownedRealms + "座灵脉",
			...data.reputationAlreadyClaimed ? ["本期宗门声望已由其他成员领取。"] : []
		] }],
		footer: [home, guild]
	}));
});

//#endregion
export { res_default as default };