import { weeklyNames, type Reply } from './contract';

// Only trim known navigation shortcuts. Targeted actions, including ring zero,
// are gameplay controls and must not be collapsed by label or by action alone.
const shortcuts = new Map<string, string[]>([
  ['宗门动态', ['rankings', 'highlights', 'album', 'news', 'evolve', 'journey', 'cars']],
  ['宗门交锋', ['dashboard', 'union', 'mandate', 'weeklyPay']],
  ['宗门经营', ['skin', 'week4', 'guildShop', 'training']],
  ['宗门同心', ['kick', 'escort', 'beast', 'rings', 'peers', 'rivals', 'album']],
  ['宗门周报', ['rankings']],
  ['宗门名场面', ['hall', 'rivals']],
  ['我的战绩', ['weeklyPay', 'rewards']],
  ['宗门灵晶', ['helpList', 'dashboard', 'records', 'care', 'kick', 'rings', 'escort', 'beast']],
  ['宗门踢馆', ['news']],
  ['守馆已调整', ['guardList', 'guard']],
  ['踢馆战报', ['breaks', 'news', 'training']],
  ['宗门押镖', ['pursuit']],
  ['途中奇遇', ['folio']],
  ['古道探碑', ['folio']],
  ['天下镖行', ['pursuit', 'matchups', 'requests']],
  ['押镖战报', ['records', 'flags']],
  ['押镖对阵', ['cars', 'historyBook']],
  ['宗门协助', ['helpList', 'cars']],
  ['擂台对阵', ['hall']],
  ['天下擂台 · 风云录', ['highlights']],
  ['照料完成', ['feed', 'duel', 'rewards']],
  ['投入灵粮', ['escort']],
  ['神兽属性', ['duel', 'evolve', 'beastBook', 'rebreed']],
  ['血脉图鉴', ['rebreed']],
  ['血脉重选', ['beastBook']],
  ['神兽对决', ['highlights']],
  ['神兽进化', ['care', 'feed', 'beastStats', 'rebreed']],
  ['成长记忆', ['album', 'weeklyPay', 'evolve']],
  ['神兽游历', ['skin', 'folio']],
  ['神兽异色', ['journey']],
  ['最近战斗回忆', ['beastStats', 'highlights']],
  ['宗门共同图鉴', ['memories']],
  ['战旗收藏', ['folio', 'album']],
  ['战利品收藏', ['union', 'flags', 'memories', 'rings', 'beast']],
  ['镖箱自选', ['supply']],
  ['战利品已入袋', ['gear', 'skills']],
  ['补给已入袋', ['skills']],
  ['抵扣说明', ['upgradeGear']]
]);

// The original parents for these pages were alternate shortcuts.
const parents = new Map([
  ['旗鼓相当', 'kick'],
  ['押镖对阵', 'escortLog'],
  ['复仇追镖', 'escortLog'],
  ['战旗收藏', 'album'],
  ['神兽异色', 'memories']
]);

export function rivalryNavigation(page: Reply) {
  const parent = page.Title === '宗门协助' && page.Back === 'escort' ? 'helpList' : parents.get(page.Title);
  const back = parent ?? page.Back;
  const hidden = shortcuts.get(page.Title.replace(/^.+ · (?=宗门周报$|宗门名场面$)/u, ''));
  const period = /^宗门(踢馆|押镖|擂台|神兽|综合)榜 · (本周|上周)$/u.exec(page.Title);
  const seen = new Set([back + ':0']);
  const candidates = [...(page.Buttons ?? [])];

  if (!page.Ref && page.Title === '宗门交锋' && !candidates.some(b => b.Action === 'historyBook')) {
    candidates.push({ Action: 'historyBook', Target: 0, Label: '纪念册' });
  }
  const buttons = candidates.filter(({ Action, Target = 0 }) => {
    const key = Action + ':' + Target;

    if (seen.has(key)) {
      return false;
    }
    seen.add(key);
    if (page.Title === '攻擂预览' && Action === 'inviteRing') {
      return false;
    }
    if (Target > 0) {
      return true;
    }
    if (period) {
      const index = weeklyNames.indexOf(period[1]);

      return Action === (period[2] === '本周' ? 'prev' : 'week') + index;
    }
    if (page.Title === '成长记忆' && Action === 'journey' && page.Lines?.includes('纪念：太古神兽 · 圆满')) {
      return false;
    }
    if (page.Title === '神兽游历' && page.Ref && (Action === 'routes' || Action === 'travellers')) {
      return false;
    }
    if (page.Title === '天下擂台' && back === 'rings' && (Action === 'arenaPairs' || Action === 'weeklyPay')) {
      return false;
    }
    if (back === 'rivals' && (Action === 'cars' || Action === 'duel')) {
      return false;
    }

    return !hidden?.includes(Action);
  });

  return { back, buttons };
}
