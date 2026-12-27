import { parseFateCommand } from './fateCommand';
import { recordBackendStatus } from '../api/bot/backend-availability';
import { internalCommandText } from './commandPrefix';
import { getQQBotAppIds } from './qqBotIdentity';
import { isPublicNavigation } from './publicNavigation';
import { Format, logger, type DataEnums, type OutgoingMessage } from 'alemonjs';
import { getBackendConfig } from '../api/bot/config';
import { getBackendPresentationAccess, parseBackendTianshuContent, type TianshuContent } from '../api/bot/tianshu-content';
import { presentationAccessFor } from '../api/bot/presentation-access-state';

type Policy = { commands: [string, string][]; zero: Set<string> };
type CommandFilter = ((command: string) => boolean) & { known?: (command: string) => boolean };
type Runtime = { policy?: Policy; pending?: Promise<void> };
// Configuration, not player data. Separate app instances cannot share a backend's policy.
const runtimes = new Map<string, Runtime>();
let activated = false;
const runtimeKey = () => {
  const config = getBackendConfig();

  return { config, key: JSON.stringify([config.url, config.apiBase, config.robotAuthToken]) };
};
const canonical = (value: string) => internalCommandText(value.replace(/^notAutoConfirmation:/, ''))
    .trim()
    .replace(/^\//, '')
    .trim()
    .replace(/\s+/g, ' ');

function policyFrom(content: TianshuContent): Policy {
  if (content.gateVersion !== 1 || !content.commandFeatures || !content.featureCatalog) {
    throw new Error('服务端缺少完整的气泡功能规则');
  }
  const features = new Map(content.featureCatalog.flatMap(group => group.features.map(feature => [feature.id, feature] as const)));
  const commands = Object.entries(content.commandFeatures);

  if (!commands.length || commands.some(([, feature]) => !features.has(feature))) {
    throw new Error('气泡指令规则引用了未知功能');
  }

  // Older catalogues only register ordinary use. Inherit its access rules for
  // the equivalent quick actions until the server advertises them explicitly.
  for (const [alias, ordinary] of [
    ['引气入体', '继续引导'],
    ['一键服用 培元丹', '服用'],
    ['一键服用 陪元丹', '服用'],
    ['一键服用 确认', '确认培元丹'],
    ['一键服用 取消', '取消培元丹'],
    ['确认修为溢出', '我'],
    ['今日不再提醒修为溢出', '我'],
    ['配置修为溢出确认', '我的设置']
  ]) {
    const feature = content.commandFeatures[ordinary];

    if (!content.commandFeatures[alias] && feature) {
      commands.push([alias, feature]);
    }
  }

  return {
    commands: commands.sort(([a], [b]) => b.length - a.length || a.localeCompare(b)),
    zero: new Set([...features].filter(([, feature]) => feature.realmReached).map(([id]) => id))
  };
}

/** Activate before loading: a failed startup must not expose a broad menu. */
export async function startFeatureVisibility(): Promise<void> {
  activated = true;
  const { config, key } = runtimeKey();

  if ((config.channelMode || process.env.login === 'qq-bot') && !getQQBotAppIds().length) {
    return;
  }
  const runtime = runtimes.get(key) ?? {};

  runtimes.set(key, runtime);
  if (runtime.policy) {
    return;
  }
  runtime.pending ??= (async () => {
    if (!config.url || !config.robotAuthToken) {
      throw new Error('后端 API 未配置');
    }
    const response = await fetch(`${config.url}${config.apiBase}/v1/content/tianshu`, {
      headers: { Authorization: `Bearer ${config.robotAuthToken}` },
      signal: AbortSignal.timeout(config.timeoutMs)
    }).catch(error => {
      config.onUnavailable?.();
      throw error;
    });

    if (!response.ok) {
      const data = config.onUnavailable && response.status === 404 ? await response.json().catch(() => undefined) : undefined;

      recordBackendStatus(config, response.status, typeof data?.error?.code === 'string');
      throw new Error(`功能规则读取失败 (${response.status})`);
    }
    const envelope = (await response.json().catch(error => {
      config.onUnavailable?.();
      throw error;
    })) as { data?: unknown };

    runtime.policy = policyFrom(parseBackendTianshuContent(envelope.data));
  })();
  const pending = runtime.pending;

  try {
    await pending;
  } finally {
    if (runtime.pending === pending) {
      runtime.pending = undefined;
    }
  }
}

function featureFor(command: string, policy: Policy): string | undefined {
  const text = canonical(command);
  const fishInventory = ['储物袋 渔获', '物品详情 渔获', '锁定 渔获', '解锁 渔获', '出售 渔获'].find(alias => text === alias || text.startsWith(alias + ' '));

  if (fishInventory) {
    // A startup catalogue from before the new alias still has the fishing gate.
    return policy.commands.find(([alias]) => alias === fishInventory)?.[1] ?? policy.commands.find(([alias]) => alias === '垂钓 渔获' || alias === '垂钓')?.[1];
  }

  const feature = policy.commands.find(([alias]) => text === alias || text.startsWith(alias + ' '))?.[1];

  // 改命共用指令，凭据第三段才是玩法类型，与服务端的分流规则一致。
  if (!feature && text.startsWith('改命 ')) {
    const args = parseFateCommand('/' + text);

    if (args) {
      const root = args.category === '灵根' || args.reference?.split('_')[2] === 'fr';

      return featureFor(root ? '灵根' : '天赋', policy);
    }
  }

  // 个人中心是资料第二页，兼容仅登记了资料入口的天书目录。
  if (!feature && (text === '个人中心' || text === '全部资产')) {
    return featureFor('我的资料', policy);
  }

  if (!feature && text === '回归活动') {
    return policy.commands.find(([alias]) => alias === '回归奖励')?.[1];
  }

  if (!feature && /^时空活动(?: |$)/.test(text)) {
    const legacyFeature = policy.commands.find(([alias]) => alias === '位面活动')?.[1];

    if (legacyFeature) {
      return legacyFeature;
    }
  }

  // These activity pages can use the hub's feature when the catalogue has no dedicated entry.
  const activityCommands =
    /^(新春|半月活动|商运|万宝楼商运|我的状态|打劫队|立即抢商队|组队抢商队|查看劫货进度|查看商运战报|预览商运斗法|确认商运斗法|确认商运出战|加入商运护卫|确认商运护卫|退出商运护卫|递补商运主守|商运结案|确认商运结案|加入商运临时队|退出商运临时队|商运归还分成|确认商运分成)(?: |$)/;

  if (!feature && (/^(时空活动|位面活动)(?: |$)/.test(text) || activityCommands.test(text))) {
    return policy.commands.find(([alias]) => alias === '我的活动')?.[1];
  }

  return feature;
}

export async function presentationCommandFilter(event?: object & { UserId?: string }): Promise<CommandFilter> {
  const { key } = runtimeKey();
  const runtime = runtimes.get(key) ?? {};

  // Standalone renderers/tests may be used without the game application lifecycle.
  if (!activated) {
    return () => true;
  }
  runtimes.set(key, runtime);
  if (!runtime.policy) {
    try {
      await startFeatureVisibility();
    } catch {
      /* Unknown rules stay hidden; next message may retry. */
    }
  }
  const policy = runtimes.get(runtimeKey().key)?.policy;

  if (!policy) {
    return () => false;
  }
  let reached: Record<string, boolean> = Object.fromEntries([...policy.zero].map(id => [id, true]));

  if (event?.UserId) {
    try {
      reached = await presentationAccessFor(event, () => getBackendPresentationAccess(event.UserId!));
    } catch {
      logger.warn('气泡功能状态暂不可用，仅显示已确认的零门槛入口');
    }
  }

  return Object.assign(
    (command: string) => {
      const feature = featureFor(command, policy);

      return feature !== undefined && reached[feature] === true;
    },
    { known: (command: string) => featureFor(command, policy) !== undefined }
  );
}

/** Clone the message tree: quote snapshots, retries and shared templates stay intact. */
function filterFeatureText(text: string, allowed: CommandFilter): string {
  return text
    .split('\n')
    .filter(line => {
      const commands = [...line.matchAll(/(?=(?:^|[\s·：:（(【[])([/!！#＃](?![/\s\d])[^/!！#＃\n\]】）)]*))/g)].map(match => match[1]);

      // Record IDs (#42), player text and URLs are data, not navigation entries.
      return commands.every(command => (allowed.known && !allowed.known(command) ? true : allowed(command)));
    })
    .join('\n');
}

export function filterFeatureFormat(format: Format, allowed: CommandFilter | undefined, wholeMenu = true): Format {
  const walk = (nodes: unknown[], menu: boolean): unknown[] => nodes.flatMap(raw => {
      if (!raw || typeof raw !== 'object') {
        return [raw];
      }
      const node = raw as { type: string; value?: unknown; options?: { type?: string; data?: string } };

      const filter = menu || isPublicNavigation(node);

      // Empty commands are invalid even when the server owns visibility.
      if (node.type === 'MD.button' || node.type === 'Button') {
        if (node.options?.type === 'link') {
          return [raw];
        }
        if (typeof node.options?.data !== 'string' || !node.options.data.trim() || (filter && allowed && !allowed(node.options.data))) {
          return [];
        }
      }
      if (Array.isArray(node.value)) {
        const value = walk(node.value, filter);

        if (!value.length) {
          return [];
        }
        // A navigation row starts with its entry button. Hide its description too;
        // owned-object quotes start with their data and remain readable.
        if (
          filter &&
          node.type === 'MD.blockquote' &&
          (node.value[0] as { type?: string })?.type === 'MD.button' &&
          !value.some(child => (child as { type?: string })?.type === 'MD.button')
        ) {
          return [];
        }

        return [{ ...node, value }];
      }
      if (filter && allowed && typeof node.value === 'string' && ['Text', 'MD.text', 'MD.content', 'MD.blockquote', 'MarkdownOriginal'].includes(node.type)) {
        const value = filterFeatureText(node.value, allowed);

        return value || node.value === '' ? [{ ...node, value }] : [];
      }

      return [raw];
    });
  const result = Format.create();

  result.value.push(...(walk(format.value, wholeMenu) as DataEnums[]));

  return result;
}

export function filterOutgoingFeatures(content: OutgoingMessage, allowed: CommandFilter): OutgoingMessage {
  const keyboard = content.keyboard;
  const rows = keyboard?.rows?.map(row => row.filter(button => button.action.type === 'link' || allowed(button.action.data))).filter(row => row.length > 0);

  return {
    ...content,
    ...(content.text !== undefined ? { text: filterFeatureText(content.text, allowed) } : {}),
    ...(content.markdown?.content !== undefined ? { markdown: { ...content.markdown, content: filterFeatureText(content.markdown.content, allowed) } } : {}),
    // Opaque platform templates have no inspectable commands; do not expose them.
    ...(keyboard ? { keyboard: rows?.length ? { rows } : undefined } : {})
  };
}
