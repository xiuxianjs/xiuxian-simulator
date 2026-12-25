import { newcomerArrivalAction } from '@src/constants/newcomerGuide';
import { buildBubble } from '@src/response/presentation';

const stages = ['凡人', '炼气', '筑基', '金丹', '元婴', '化神', '洞虚', '合体', '大乘', '仙', '金仙', '道祖'];
const stagesPerPage = 4;

export const helpDirectory = { label: '境界指引', command: '/修仙帮助 境界指引' };
export const backToHelp = { label: '返回帮助首页', command: '/修仙帮助' };
export const backToProfile = { label: '返回我的资料', command: '/我的资料' };

export function realmHelpDirectory(context: { bid?: string; isPrivate: boolean }, requestedPage: number, currentRealm?: string) {
  const total = Math.ceil(stages.length / stagesPerPage);
  const current = Math.min(total, Math.max(1, requestedPage));
  const currentStage = currentRealm && helpRealmStage(currentRealm);

  return buildBubble({
    ...context,
    title: '修仙帮助 · 境界指引',
    sections: stages.slice((current - 1) * stagesPerPage, current * stagesPerPage).map(stage => ({
      title: stage,
      lines: stage === currentStage ? [`当前境界：${currentRealm}`] : [],
      actions: [{ label: '查看指引', command: '/修仙帮助 ' + stage }]
    })),
    nav: { current, total, command: `${helpDirectory.command} {page}` },
    footer: [backToHelp]
  });
}

export function helpRealmName(value: string): string | undefined {
  const name = value
    .replace(/^「|」$/gu, '')
    .trim()
    .replace(/^练气/u, '炼气');

  return /^(?:凡人|炼气(?:(?:[一二三四五六七八九]|十[一二]?)层)?|(?:筑基|金丹|元婴|化神|洞虚|合体|大乘)(?:期|初期|中期|后期|圆满)?|仙|地仙|天仙|真仙|金仙|大罗金仙|道祖)$/u.test(
    name
  )
    ? name
    : undefined;
}

export function helpRealmStage(name: string): string {
  if (name === '大罗金仙') {
    return '金仙';
  }

  return stages.find(stage => name.startsWith(stage)) ?? '仙';
}

type RealmGuide = {
  step: string;
  topic?: string;
  entry: { label: string; command: string };
};

const mortalGuide = {
  step: '跟随新手引导完成引气入体，进入炼气一层后开始修行。',
  entry: { label: '继续引导', command: '/继续引导' }
};

const refiningGuide: Record<number, RealmGuide> = {
  1: {
    step: '从闭关、主线、签到和商店开始。推进主线后可查看章节奖励。',
    topic: '主线接下来打哪关',
    entry: { label: '查看主线', command: '/查看主线' }
  },
  2: {
    step: '先查看可挑战的秘境与凶兽，再检查装备和功法。秘境各有精力和次数要求。',
    topic: '今天还能打哪些秘境',
    entry: { label: '查看秘境', command: '/查看秘境' }
  },
  3: {
    step: '可以结为道侣、双修、拜师和组队。拜师时先找境界高于自己的道友。',
    topic: '师门今天还能做什么',
    entry: { label: '我的师门', command: '/我的师门' }
  },
  4: {
    step: '开放切磋、打劫、悬赏、追杀和商运。参与前可查看候选道友、元力和次数。',
    topic: '今天还能比试吗',
    entry: { label: '查看比试对象', command: '/比试' }
  },
  5: {
    step: '打开通天塔，核对开放状态、次数和消耗。获得声望后可到声望商店兑换。',
    topic: '通天塔和声望怎么用',
    entry: { label: '查看通天塔', command: '/查看通天塔' }
  },
  6: {
    step: '先查看宗门列表并申请加入。入宗后可查看宗门日常、挖矿、主线、战备和灵脉攻防战。',
    topic: '宗门今天还能做什么',
    entry: { label: '查看宗门列表', command: '/宗门列表' }
  },
  7: {
    step: '可以查看登天梯并发起挑战。打开榜单查看当前排名、可选对手和剩余次数。',
    topic: '我能挑战登天梯吗',
    entry: { label: '查看登天梯', command: '/登天梯' }
  }
};

function realmGuide(stage: string, realm: string, layer: number): RealmGuide {
  switch (stage) {
    case '凡人':
      return mortalGuide;
    case '炼气':
      return layer > 7 ? { ...refiningGuide[7], step: '可以继续主线、宗门和登天梯。下一次玩法开放按天书预告查看。' } : refiningGuide[layer || 1];
    case '筑基':
      if (realm.endsWith('后期') || realm.endsWith('圆满')) {
        return {
          step: '可以挑战镇妖塔并兑换积分。达到渡劫条件后，可查看渡劫准备和劫云。',
          topic: '妖塔接下来打哪层',
          entry: { label: '镇妖塔', command: '/妖塔' }
        };
      }
      if (realm.endsWith('中期')) {
        return {
          step: '可以去交易所选购，也可以打开灵药师或炼丹师。按种植与炼制所需材料安排灵田。',
          topic: '这炉丹还缺什么',
          entry: { label: '查看灵田', command: '/我的灵田' }
        };
      }

      return {
        step: '打开经络核对真气和剩余次数。可以培养灵根、炼化本命物、保存战斗模板或收徒。',
        topic: '今天还能冲几次脉',
        entry: { label: '查看经络', command: '/经络' }
      };
    case '金丹':
      if (realm.endsWith('后期') || realm.endsWith('圆满')) {
        return {
          step: '可以入门锻造。查看已开放图纸、制作条件与可接委托。',
          topic: '装备缺了怎么锻造',
          entry: { label: '查看锻造', command: '/我的锻造' }
        };
      }
      if (realm.endsWith('中期')) {
        return {
          step: '可以开塘垂钓，并协作照料道侣或好友的灵田。',
          topic: '我现在能开塘吗',
          entry: { label: '查看垂钓', command: '/垂钓' }
        };
      }

      return {
        step: '查看本命物升级、升品和洗涤条件，也可以收录宝物与称号。满足师门条件后可出师。',
        topic: '本命物怎么提升',
        entry: { label: '我的本命物', command: '/我的本命物' }
      };
    default: {
      const tier = stages.indexOf(stage);
      const artifact = tier >= 8 ? ' 如果已炼化本命物，先看仙器升品所缺材料。' : tier >= 6 ? ' 如果背包已有灵宝，先比较当前本命物和灵宝，再决定是否切换。' : '';

      return {
        step: '打开元婴神魂，先看温养与补给条件，再决定是否推进道途。' + artifact,
        topic: '神魂和道途怎么提升',
        entry: artifact ? { label: '我的本命物', command: '/我的本命物' } : { label: '元婴神魂', command: '/元婴神魂' }
      };
    }
  }
}

export function realmHelpBubble(
  context: { bid?: string; isPrivate: boolean },
  realm: string,
  next?: { text: string; action: { label: string; command: string } },
  farm?: { mature: number; abnormal: number; empty?: number },
  farmNeedsGuide = !next
) {
  const stage = helpRealmStage(realm);
  const directoryPage = Math.floor(stages.indexOf(stage) / stagesPerPage) + 1;
  const layer = ['一', '二', '三', '四', '五', '六', '七', '八', '九', '十', '十一', '十二'].indexOf(realm.slice(2, -1)) + 1;
  const guide = realmGuide(stage, realm, layer);
  const lines = ['建议：' + guide.step];
  const actions = [stage === '凡人' && next ? newcomerArrivalAction : guide.entry];

  if (realm === '筑基中期') {
    if (farm?.mature) {
      lines.push('灵田：先收成熟作物，再按当前缺少的材料选种。');
    } else if (farm?.abnormal) {
      lines.push('灵田：先处理异常地块。');
    } else if (farm?.empty) {
      lines.push(`灵田：还有 ${farm.empty} 块空地，先查看可播种子。`);
      actions.push({ label: '查看可播种子', command: '/播种' });
    } else if (!farm && farmNeedsGuide) {
      lines.push('灵田：首次打开灵药师会开启灵田。选空地播种，成熟后收获。');
      actions.push({ label: '查看灵药师', command: '/灵药师' });
    }
  }

  return buildBubble({
    ...context,
    title: '修仙帮助 · ' + realm,
    bar: false,
    sections: [
      ...(next && stage !== '凡人' ? [{ title: '当前下一步', lines: ['建议：' + next.text], actions: [next.action] }] : []),
      { title: next ? '本境界怎么玩' : '境界预览', lines, actions: actions.filter(action => stage === '凡人' || action.command !== next?.action.command) }
    ],
    footer: [
      [
        ...(guide.topic ? [{ label: guide.topic, command: '/修仙帮助 ' + guide.topic }] : []),
        ...(stage !== '凡人' ? [{ label: '我离突破还有多远', command: '/修仙帮助 我离突破还有多远' }] : []),
        ...(next && stage !== '凡人' ? [{ label: '怎么获取资源', command: '/修仙帮助 怎么获取资源' }] : []),
        ...(next && stage !== '凡人' && (stage !== '炼气' || layer >= 2) ? [{ label: '怎么提升战力', command: '/修仙帮助 怎么提升战力' }] : [])
      ],
      [
        { label: '查看天书', command: stage === '凡人' ? '/天书' : '/天书 ' + (layer > 0 && layer <= 9 ? realm : stage) },
        { label: '返回境界指引', command: `${helpDirectory.command} ${directoryPage}` },
        backToHelp
      ]
    ]
  });
}
