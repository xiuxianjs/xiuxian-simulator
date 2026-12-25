import { useEvent } from 'alemonjs';
import { isPrivateEvent } from '@src/utils/privateEvent';
import type { GameEvent } from '@src/types/event';
import { runRobotBusiness } from '@src/response/robotBusiness';
import { bubbleIssues, buildBubble, type BubbleInput, type BubbleAction, type BubbleSection } from '@src/response/presentation';
import { useMessage } from '@src/utils/useMessage';

const actionsByName = new Map(
  Object.entries({
    宗门经营: 'mandate',
    到货商品: 'supplyList',
    指定到货: 'setSupply',
    撤销指定: 'clearSupply',
    发起求援: 'shareCar',
    押镖战报: 'escortLog',
    发起请战: 'inviteRing',
    接手攻擂: 'answerRing',
    抵扣说明: 'oreHelp',
    宗门动态: 'dashboard',
    擂台对阵: 'arenaPairs',
    破阵榜: 'breaks',
    宗门协助: 'requests',
    协助详情: 'call',
    撤回请求: 'cancelCall',
    请求护送: 'askEscort',
    请求拦截: 'askRaid',
    复仇追镖: 'pursuit',
    押镖对阵: 'matchups',
    宗门纪念册: 'historyBook',
    战旗纹样: 'weave',
    赠礼印记: 'signature',
    游历图志: 'routes',
    宗门同心: 'union',
    宗门周报: 'recap',
    同心庆典: 'festival',
    战报主题: 'theme',
    旗鼓相当: 'peers',
    推荐对手: 'peers',
    补录残篇: 'trace',
    古道碑帖: 'folio',
    佩戴旗饰: 'trim',
    自藏碑文: 'keepStone',
    宗门拓碑: 'publishStone',
    名场面: 'highlights',
    成长记忆: 'memories',
    共同图鉴: 'album',
    成就战旗: 'achievements',
    途中照看: 'joinTrip',
    同行名单: 'travellers',
    战报摘要: 'summary',
    宗门恩怨: 'rivals',
    风云录: 'hall',
    助威: 'cheer',
    战旗收藏: 'flags',
    换旗: 'pattern',
    途中奇遇: 'road',
    同门救援: 'helpList',
    救援: 'rescue',
    神兽游历: 'journey',
    出发游历: 'travel',
    神兽进化: 'evolve',
    发起投票: 'propose',
    进化投票: 'vote',
    公布结果: 'finishVote',
    神兽异色: 'skin',
    展示异色: 'paint',
    踢馆: 'kick',
    挑战山门: 'gate',
    山门布防: 'defend',
    调整布防: 'guard',
    选择弟子: 'guardList',
    天下擂台: 'rings',
    攻擂: 'arena',
    押镖: 'escort',
    领取镖车: 'draw',
    独自出发: 'depart',
    本队护送: 'teamgo',
    天下镖行: 'cars',
    独自拦截: 'rob',
    组队拦截: 'teamrob',
    同意协助: 'agree',
    镇宗神兽: 'beast',
    神兽属性: 'beastStats',
    血脉图鉴: 'beastBook',
    血脉重选: 'rebreed',
    照料: 'care',
    血脉: 'breed',
    选定血脉: 'choose',
    供养: 'feed',
    个人铭牌: 'badges',
    投粮: 'give',
    灵石供养: 'stone',
    灵晶材料: 'crystal',
    材料详情: 'trade',
    神兽对决: 'duel',
    切磋: 'spar',
    战利品: 'rewards',
    镖箱自选: 'cargoPick',
    选择镖旗: 'cargoFlag',
    战利品收藏: 'trophies',
    领取战利品: 'claimLoot',
    攻擂补给: 'supply',
    宗门灵晶: 'weeklyPay',
    佩戴: 'dress',
    我的战绩: 'records',
    战斗回忆: 'replay',
    宗门战报: 'news'
  })
);
const namesByAction = new Map([...actionsByName].map(([name, action]) => [action, name]));

export const weeklyNames = ['踢馆', '押镖', '擂台', '神兽', '综合'];
const links = new Map(
  Object.entries({
    guildShop: '/宗门商店',
    upgradeGear: '/升级装备',
    gear: '/我的装备',
    skills: '/我的功法',
    pets: '/我的灵宠',
    guilds: '/宗门列表',
    guild: '/我的宗门',
    team: '/我的队伍',
    createTeam: '/创建队伍',
    training: '/宗门战备',
    sources: '/我的权益',
    rankings: '/排行榜 宗门榜',
    home: '/宗门活动'
  })
);

weeklyNames.forEach((name, i) => {
  links.set('week' + i, '/排行榜 宗门榜 ' + name);
  links.set('prev' + i, '/排行榜 宗门榜 ' + name + ' 上周');
});
const reference = /^r1_[0-9a-z]+_gr_[0-9a-z]+_[0-9a-f]{24}$/u;

type Reply = {
  List?: string;
  Current: number;
  Pages: number;
  Count: number;
  Title: string;
  Lines: string[] | null;
  Back: string;
  Buttons: { Label: string; Action: string; Target: number }[] | null;
  Ref: string;
};
function parse(raw: unknown): Reply {
  const v = raw as Reply;

  if (
    !v ||
    typeof v.Title !== 'string' ||
    !Array.isArray(v.Lines) ||
    !v.Lines.every(x => typeof x === 'string') ||
    (v.Buttons !== null && !Array.isArray(v.Buttons)) ||
    (v.Ref && !reference.test(v.Ref))
  ) {
    throw Error('宗门活动数据格式异常');
  }

  return v;
}
export function rivalryCommand(a: string, n = 0) {
  if (a === 'applyTeam' && Number.isSafeInteger(n) && n > 0) {
    return '/加入队伍 ' + n;
  }
  const external = links.get(a);

  if (external) {
    return external;
  }
  if (!namesByAction.has(a) || !Number.isSafeInteger(n) || n < 0) {
    throw Error('入口已失效');
  }

  return '/宗门活动 ' + namesByAction.get(a) + (n || a === 'guard' ? ' ' + n : '');
}
// Older servers may still include personal progress on public subpages.
// Keep the current action cost visible even when hiding the remaining balance.
function publicLines(title: string, lines: string[]): string[] {
  const result: string[] = [];

  for (const line of lines) {
    // Older server replies used the same label for personal and guild progress.
    if (line.startsWith('进度：') && ['定向游历', '残篇已录', '同心庆典'].includes(title)) {
      result.push(line);
      continue;
    }
    if (
      (title === '照料完成' && line.startsWith('获得：')) ||
      (title === '宗门押镖' && /^(镖车：.*保底|货物：|奇遇：附带神秘货物)/u.test(line)) ||
      (title === '镖车出发' && /^(品质|预计|货物)：/u.test(line)) ||
      (['神兽进化', '投票成功'].includes(title) && /^(投给|选择)：/u.test(line)) ||
      /^(状态|对阵|单人|请战|对手|争夺)：.*今日(次数|攻擂|拦截)已用完/u.test(line)
    ) {
      continue;
    }
    if (
      /^(待领取|到账|预估|个人|剩余|进度|明细|赐福)：|^今日：(踢馆余|还可攻擂)|^照料：本期|^本周：救援|^护镖：已守住|^奖励：(本周踢馆矿石抵扣|本周攻擂残页|攻擂残页 [0-9])|^次数：(踢馆余|今日|剩余|.*今日剩余)|^本周照料：#/u.test(
        line
      )
    ) {
      continue;
    }
    if (/^(次数|协助)：.*1 次，.*余/u.test(line)) {
      result.push(line.split('，')[0]);
    } else if (/^队员：.*今日可协助/u.test(line)) {
      result.push(line.split(' · ')[0]);
    } else if (/^同心：.* · 今日/u.test(line)) {
      result.push(line.split(' · ')[0]);
    } else {
      result.push(line);
    }
  }

  return result.length ? result : ['说明：私聊机器人查看个人进度'];
}

const privatePages = new Map(
  Object.entries({
    战旗纹样: 'weave',
    赠礼印记: 'signature',
    宗门灵晶: 'weeklyPay',
    战旗收藏: 'flags',
    神兽异色: 'skin',
    我的战绩: 'records',
    最近战斗回忆: 'replay',
    个人铭牌: 'badges',
    同门协助: 'agree',
    供养神兽: 'feed',
    供养材料: 'feed',
    投入灵粮: 'feed',
    宗门战利品: 'rewards',
    领取战利品: 'rewards',
    攻擂补给: 'supply',
    选择补给方式: 'supply',
    战利品收藏: 'trophies',
    镖箱自选: 'cargoPick',
    战利品已入袋: 'rewards',
    补给已入袋: 'rewards'
  })
);

const confirmLabels = new Map(
  Object.entries({
    踢馆预览: '开始踢馆',
    攻擂预览: '开始攻擂',
    神兽切磋: '开始对决',
    镖车出发: '立即发车',
    拦截镖车: '开始拦截',
    同门救援: '出战救援',
    同门协助: '授权出战',
    神兽游历: '出发游历',
    确认血脉: '选定血脉',
    确认血脉重选: '确认重选',
    神兽进化: '开启投票',
    投入灵粮: '确认投入',
    供养材料: '确认购买',
    攻擂补给: '领取补给',
    选择镖旗: '兑换镖旗',
    续写奇遇: '选定结局',
    古道探碑: '收录碑文',
    补录残篇: '确认补录',
    商店定向到货: '指定商品'
  })
);

export function rivalryBubble(v: Reply, isPrivate: boolean, bid: string): BubbleInput {
  const privateAction = privatePages.get(v.Title);

  if (!isPrivate && privateAction) {
    return {
      title: '宗门活动',
      bid,
      isPrivate,
      sections: [{ lines: ['私聊机器人发送：' + rivalryCommand(privateAction)] }],
      footer: [{ label: '返回活动', command: rivalryCommand('home') }]
    };
  }
  const kick = v.Title === '宗门踢馆' && !v.Ref;
  const targets: BubbleAction[] = [];
  const actions: BubbleAction[] = [];
  let defense: BubbleAction | undefined;

  for (const b of v.Buttons ?? []) {
    if (!isPrivate && ((v.Title === '投票成功' && b.Action === 'vote') || (v.Title === '照料完成' && b.Action === 'feed'))) {
      continue;
    }
    const button = { label: b.Action === 'peers' ? '推荐对手' : b.Label, command: rivalryCommand(b.Action, b.Target) };

    if (kick && b.Action === 'defend' && !b.Target) {
      defense = button;
    } else if ((kick && b.Action === 'gate') || (v.Title === '我的山门' && !v.Ref && b.Action === 'guard' && b.Target > 0)) {
      targets.push(button);
    } else {
      actions.push(button);
    }
  }

  if (v.Ref) {
    if (v.Title === '踢馆预览') {
      actions.push({ label: '换个对手', command: rivalryCommand('peers') });
    }
    actions.unshift({ label: confirmLabels.get(v.Title) ?? '确认', command: '/宗门活动 确认 ' + v.Ref });
  }
  const sections: BubbleSection[] = [];
  const lines = isPrivate ? (v.Lines ?? []) : publicLines(v.Title, v.Lines ?? []);
  const pursuit = v.Title === '复仇追镖';
  const prefix = pursuit ? '目标：' : '镖车：';

  if (v.Title === '神兽进化' && !v.Ref && lines.filter(line => line.startsWith('效果：')).length === 2) {
    const first = lines.findIndex(line => line.startsWith('效果：')) - 1;

    sections.push({ lines: lines.slice(0, first) });
    sections.push({ lines: lines.slice(first, first + 2) });
    sections.push({ lines: lines.slice(first + 2), actions: actions.splice(0, 3) });
  } else if (v.Title === '神兽对决' && !v.Ref && lines.some(line => line.startsWith('对手：'))) {
    const first = lines.findIndex(line => line.startsWith('对手：'));

    sections.push({ lines: lines.slice(0, first) });
    for (const line of lines.slice(first)) {
      sections.push({ lines: [line], actions: line.startsWith('对手：') ? actions.splice(0, 1) : [] });
    }
  } else if (targets.length) {
    sections.push({ lines, actions: targets.splice(0, 3) });
    while (targets.length) {
      sections.push({ lines: [], actions: targets.splice(0, 3), plain: true });
    }
  } else if (v.Title === '同门救援' && !v.Ref && lines.some(line => line.startsWith('求援：'))) {
    const first = lines.findIndex(line => line.startsWith('求援：'));

    sections.push({ lines: lines.slice(0, first), actions: actions.splice(0, 1) });
    for (const line of lines.slice(first)) {
      sections.push({ lines: [line], actions: actions.splice(0, 1) });
    }
  } else if ((v.Title === '天下镖行' || pursuit) && lines.some(line => line.startsWith(prefix))) {
    const first = lines.findIndex(line => line.startsWith(prefix));

    sections.push({ lines: lines.slice(0, first) });
    for (let i = first; i < lines.length;) {
      let end = i + 1;

      while (end < lines.length && !lines[end].startsWith(prefix)) {
        end++;
      }
      sections.push({ lines: lines.slice(i, end), actions: actions.splice(0, pursuit ? 3 : 2) });
      i = end;
    }
  } else if (v.Title === '宗门灵晶') {
    const last = lines.findIndex(line => line.startsWith('上周：'));

    const current = last < 0 ? lines : lines.slice(0, last);
    const rules = current.findIndex(line => line.startsWith('护援：'));

    sections.push({ lines: rules < 0 ? current : current.slice(0, rules), actions: actions.splice(0, 3) });
    if (rules >= 0) {
      sections.push({ lines: current.slice(rules) });
    }
    if (last >= 0) {
      sections.push({ lines: lines.slice(last), actions: actions.splice(0, 3) });
    }
  } else if (v.Title === '宗门动态') {
    const firstRank = lines.findIndex(line => line.startsWith('踢馆：'));

    sections.push({
      lines: lines.slice(0, firstRank < 0 ? lines.length : firstRank),
      actions: actions.splice(0, Math.min(3, Math.max(0, actions.length - 5)))
    });
    if (firstRank >= 0) {
      sections.push({ lines: lines.slice(firstRank), actions: actions.splice(0, 3) });
    }
  } else {
    sections.push({ lines, actions: actions.splice(0, 3) });
  }

  while (actions.length) {
    sections.push({ lines: [], actions: actions.splice(0, 3), plain: true });
  }
  const input: BubbleInput = {
    title: v.Title === '旗鼓相当' ? '推荐对手' : v.Title,
    bid,
    isPrivate,
    sections,
    footer: [...(defense ? [defense] : []), { label: v.Back === 'rankings' ? '返回宗门榜' : '返回', command: rivalryCommand(v.Back) }]
  };

  if (isPrivate && v.Title === '宗门灵晶' && !v.Ref && lines.some(line => line.startsWith('到账：'))) {
    input.footer = [
      { label: '上古遗珍', command: '/上古遗珍' },
      { label: '时空商店', command: '/时空活动 商店' },
      { label: '返回', command: rivalryCommand(v.Back) }
    ];
  }
  if (v.List) {
    input.nav = { current: v.Current, total: v.Pages, count: v.Count, command: rivalryCommand(v.List) + ' {page}' };
  }
  if (bubbleIssues(input).length) {
    throw Error('宗门活动气泡格式异常');
  }

  return input;
}
export async function guildActivityAction(e: GameEvent, weekly?: { action: string; page: number }) {
  const [, next] = useEvent();
  const [, op, arg, ...rest] = (e.MessageText ?? '')
    .trim()
    .replace(/^[!！/#＃]/u, '')
    .split(/\s+/u);
  let action = actionsByName.get(op);

  const [message] = useMessage();
  const isPrivate = isPrivateEvent(e);
  const bid = e.UserId ?? '';
  const fail = async () => {
    await message.send(
      buildBubble({
        title: weekly ? '宗门榜' : '宗门活动',
        isPrivate,
        bid,
        sections: [{ lines: ['状态：入口已过期或暂时不可用，请刷新查看战绩'] }],
        footer: weekly ? [{ label: '返回宗门榜', command: '/排行榜 宗门榜' }] : [{ label: '返回活动', command: '/宗门活动' }]
      })
    );
  };
  let target = 0,
    ref = '';

  if (!weekly && rest.length) {
    return fail();
  }
  if (weekly) {
    action = weekly.action;
    target = weekly.page;
  } else if (op === '确认') {
    if (!reference.test(arg ?? '') || [...(e.MessageText ?? '')].length > 80) {
      return fail();
    }
    ref = arg;
    action = '';
  } else {
    if (!action || (arg !== undefined && !/^\d+$/u.test(arg))) {
      return fail();
    }
    target = Number(arg ?? 0);
    if (arg !== undefined && action === 'kick') {
      action = 'gate';
    }
    if (action === 'guard' && arg === undefined) {
      action = 'guardList';
    }
    if (arg !== undefined && action === 'defend') {
      action = 'guard';
    }
  }
  if (!Number.isSafeInteger(target) || target < 0) {
    return fail();
  }
  try {
    const loaded = await runRobotBusiness(e, 'guild.rivalry', { action, target, ref, private: isPrivate }, parse, next, fail);

    if (!loaded.handled) {
      await message.send(buildBubble(rivalryBubble(loaded.data, isPrivate, bid)));
    }
  } catch {
    await fail();
  }
}
