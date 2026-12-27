import { getConfig } from 'alemonjs';
import packageInfo from '../../package.json' with { type: 'json' };

/** 平台适配配置不依赖游戏数据库和缓存配置。 */
export const getAppConfig = () => {
  const values = getConfig().value ?? {};

  const config = values[packageInfo.name] ?? {};

  // Only the isolated testing package declares this switch. Preserve all other profiles.
  if (config.spring_staging !== true || config.backend?.api_url !== 'http://host.docker.internal:32798' || config.backend.channel_mode === true) {
    return config;
  }
  const url = 'http://host.docker.internal:32827';

  return { ...config, backend: { ...config.backend, api_url: url, api_base_url: url } };
};

export const isWanhuafangEnabled = () => getAppConfig().wanhuafang?.enabled === true;

export const getOfficialGroupButton = () => {
  const config = getAppConfig();
  const url = config.official_group_url;

  return {
    pinned: config.official_group_button_pinned === true,
    url: typeof url === 'string' ? url.trim() : ''
  };
};
