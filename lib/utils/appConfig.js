import { name } from "../package.js";
import { getConfig } from "alemonjs";

//#region src/utils/appConfig.ts
/** 平台适配配置不依赖游戏数据库和缓存配置。 */
const getAppConfig = () => {
	const config = (getConfig().value ?? {})[name] ?? {};
	if (config.spring_staging !== true || config.backend?.api_url !== "http://host.docker.internal:32798" || config.backend.channel_mode === true) return config;
	const url = "http://host.docker.internal:32827";
	return {
		...config,
		backend: {
			...config.backend,
			api_url: url,
			api_base_url: url
		}
	};
};
const isWanhuafangEnabled = () => getAppConfig().wanhuafang?.enabled === true;
const getOfficialGroupButton = () => {
	const config = getAppConfig();
	const url = config.official_group_url;
	return {
		pinned: config.official_group_button_pinned === true,
		url: typeof url === "string" ? url.trim() : ""
	};
};

//#endregion
export { getAppConfig, getOfficialGroupButton, isWanhuafangEnabled };