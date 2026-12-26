import type { BubbleAction, BubbleSection } from '@src/response/presentation';
import type { Reply } from './contract';

type Button = NonNullable<Reply['Buttons']>[number];

// One clear destination per fact. If the fact is hidden in group chat, keep
// the original action row. Do not bind numbered targets by their list order.
const facts: Record<string, Record<string, string>> = {
  镇宗神兽: { memories: '神兽', feed: '成长', care: '照料', evolve: '全宗', beastStats: '定位', journey: '巡游' },
  供养神兽: { give: '灵粮' },
  成长记忆: { journey: '性格' },
  神兽进化: { beastBook: '血脉' },
  神兽游历: { routes: '待续', travellers: '同行' },
  宗门动态: { union: '同心', mandate: '宗门', rivals: '宿敌', answerRing: '请战' },
  宗门同心: { festival: '灯会' },
  宗门经营: { supplyList: '商店' },
  宗门踢馆: { peers: '次数', breaks: '综合' },
  宗门押镖: { draw: '领车', road: '在途', shareCar: '求援' },
  押镖战报: { matchups: '本宗', pursuit: '追讨' },
  天下擂台: { arenaPairs: '本宗' },
  同门救援: { requests: '规则' },
  我的山门: { guardList: '守馆' },
  宗门战利品: { claimLoot: '待领取', upgradeGear: '升级自动抵扣', supply: '本周', cargoPick: '选择' }
};

function matches(title: string, line: string, b: Button) {
  const field = facts[title]?.[b.Action];

  if (field && line.startsWith(field + '：')) {
    return true;
  }
  switch (b.Action) {
    case 'guard':
      return b.Target > 0 && /^(第\d+关|弟子)：#/u.test(line) && Number(line.match(/#(\d+)/u)?.[1]) === b.Target;
    case 'rescue':
      return line.startsWith('求援：') && Number(line.match(/#(\d+)/u)?.[1]) === b.Target;
    case 'call':
      return line.startsWith('请求：队长 #' + b.Target + ' ');
    case 'gate':
      return /^(目标|山门)：/u.test(line) && Number(line.match(/#(\d+)/u)?.[1]) === b.Target;
    case 'spar':
      return title === '神兽对决' && line.startsWith('对手：') && line.slice(3).split(' · ')[0] === b.Label;
    case 'rivals':
      return ['押镖对阵', '擂台对阵'].includes(title) && line.startsWith('对手：') && '查看' + line.slice(3).split(' · ')[0] === b.Label;
    case 'beastBook':
      return title === '血脉图鉴' && line.startsWith(b.Label + ' · ');
    case 'vote':
      return title === '神兽进化' && line.startsWith(b.Label.slice(1) + ' · ');
    default:
      return false;
  }
}

export function placeFactActions(title: string, sections: BubbleSection[], sources: Map<BubbleAction, Button>) {
  const lines = sections.flatMap(section => section.lines.map((line, index) => ({ section, line, index })));

  for (const row of sections) {
    row.actions = row.actions?.filter(action => {
      const button = sources.get(action);

      if (!button) {
        return true;
      }
      const candidates = lines.filter(({ line }) => typeof line === 'string' && matches(title, line, button));

      if (!candidates.length && title === '镇宗神兽' && button.Action === 'care') {
        candidates.push(...lines.filter(({ line }) => typeof line === 'string' && line.startsWith('今日：免费照料')));
      }
      if (candidates.length !== 1) {
        return true;
      }
      const { section, index } = candidates[0];

      section.lineActions ??= section.lines.map(() => []);
      if (section.lineActions[index].length) {
        return true;
      }
      section.tightLineAction = true;
      section.lineActions[index].push(action);

      return false;
    });
  }

  return sections.filter(section => section.lines.length || section.actions?.length);
}
