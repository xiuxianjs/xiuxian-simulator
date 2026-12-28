type Action = { label: string; command: string };
type SpringMenu = {
  back: string;
  lines: string[];
  welcome?: Action;
  header?: Action[];
  fair?: Action[];
  homeLinks?: Action[];
  buttons: Action[];
};

// Only the server decides which activities and reward actions are available.
const homeEntries = new Map([
  ['/新春 开街礼', '领取灵晶、藏宝图和丹药'],
  ['/新春 开街寻宝', '做日常集年货'],
  ['/新春 吉签', '看今日宜做的两件事'],
  ['/新春 灯火礼', '查看三地亮灯进度和奖励'],
  ['/新春 九灯', '补点往周的灯，查看周礼'],
  ['/新春 福利', '查看达标奖励，挑选心仪好礼'],
  ['/新春 节俗', '查看待办，补办节俗'],
  ['/新春 图鉴', '按周回顾每日故事'],
  ['/新春 年街', '看全服灯火与年街见闻'],
  ['/新春 年报', '回顾一年的修仙足迹'],
  ['/新春 年画', '制作个人新春年画'],
  ['/新春 年货', '查看半月年货和补齐价格'],
  ['/我的优惠券', '私聊查询可用券']
]);

const hints = new Map([
  ['锦鲤', '查看已收集的锦鲤卡'],
  ['鲤卡', '查看卡面与祝福'],
  ['收竿礼', '领取垂钓奖励'],
  ['补笺', '收取渡口来信'],
  ['传笺', '向本群送出祝福'],
  ['接笺', '收下道友的祝福'],
  ['留灯', '点亮本周的灯，领取周礼'],
  ['回执', '查看本周点灯和领奖记录'],
  ['传火', '邀请群友一起添灯'],
  ['接力', '查看年街邀约和接力记录'],
  ['接火', '为同伴的灯添火'],
  ['添火', '为选中的地点添火'],
  ['灯谱', '回顾全服亮灯记录'],
  ['存谱', '生成灯谱图片'],
  ['同门', '查看同门年货进度'],
  ['装点', '挑选花灯样式'],
  ['领年货', '领取集齐年货的奖励'],
  ['领灯火礼', '领取亮灯达标奖励'],
  ['灯谜', '猜元宵灯谜'],
  ['落款', '为年画署名'],
  ['存图', '生成可保存的年画'],
  ['邀约', '查看群内接力玩法'],
  ['署名邀约', '预览署名邀约'],
  ['发帖', '发出本次邀约'],
  ['撤帖', '撤回本次邀约'],
  ['接帖', '参与本群邀约'],
  ['署名接帖', '署名参与本群邀约'],
  ['承接', '接下本次邀约'],
  ['再猜', '再答一次灯谜'],
  ['选礼', '查看可选奖励'],
  ['预览', '查看选定奖励的详情'],
  ['确认', '领取已选奖励'],
  ['补齐', '查看还差多少和所需花费'],
  ['购买', '按上方报价购买'],
  ['提醒', '开启年货提醒'],
  ['取消提醒', '停止年货提醒'],
  ['排演', '重温当日节俗'],
  ['参与', '完成这项节俗']
]);

const destinations = new Map([
  ['/背包', '查看到账物品'],
  ['/我的装备', '查看身上装备'],
  ['/宗门活动', '查看宗门玩法'],
  ['/宗门活动 押镖', '前往宗门押镖'],
  ['/炼丹', '前往丹房炼丹'],
  ['/妖塔', '前往镇妖塔挑战'],
  ['/我的奇遇', '查看今日奇遇'],
  ['/我的灵宠', '查看和照料灵宠'],
  ['/我的锻造', '前往锻造台'],
  ['/商店', '查看商店商品'],
  ['/垂钓 鱼谱', '查看鱼种收集进度'],
  ['/我的活动', '查看其他活动'],
  ['/新人狂欢', '查看新人任务和奖励'],
  ['/回归活动', '查看回归资格和奖励'],
  ['/礼包码 X2027', '使用元旦礼包码'],
  ['/我的邮件', '查收奖励邮件'],
  ['/上古遗珍', '免费或用藏宝图探索'],
  ['/秘境列表', '进入秘境，完成一次历练'],
  ['/我的灵田', '收获成熟作物'],
  ['/垂钓', '收竿后结算进度'],
  ['/签到', '签到领取每日奖励'],
  ['/背包 礼盒', '查看已获得的礼盒'],
  ['/半月活动 任务', '查看本期任务']
]);

// Activity days are one-based, starting on 2026-12-27 in the server calendar.
function festivalDate(day: string) {
  return new Date(Date.UTC(2026, 11, 26 + Number(day))).toISOString().slice(5, 10).replace('-', '.');
}

function introduction({ label, command }: Action, home: boolean) {
  if (command.startsWith('/新春 年货 ')) { return label.startsWith('取消') ? '移出本次选择' : '加入本次选择'; }
  if (command === '/新春 开街礼' && label.includes('已领')) { return '查看见面礼领取记录'; }
  if (command === '/新春 吉签' && label.includes('抽')) { return '抽取今日吉签，查看宜做事项'; }
  if (command.startsWith('/新春 参与 1 ')) { return '在此处挂灯，三地任选一处'; }
  if (command === '/新春 参与 2 1') { return '拆信收集锦鲤卡'; }
  if (command === '/新春 参与 42 1') { return '领取新春礼盒'; }
  if (/^\/新春 (邀约|旧事) [1-9]\d?$/u.test(command)) {
    const [, mode, day] = command.split(' ');

    if (mode === '邀约') { return festivalDate(day) + ' · 查看接力详情'; }
    if (label.endsWith('·待办')) { return festivalDate(day) + ' · 前往补办'; }
    if (label.endsWith('·已办')) { return festivalDate(day) + ' · 回看节俗'; }
  }
  if (command.startsWith('/新春 旧事 ')) { return label === '今日节俗' ? '参与今天的节俗' : '查看当日故事和进度'; }
  if (command.startsWith('/新春 灯谜 ')) { return '选择这个谜底'; }
  if (command.startsWith('/半月活动 商店')) { return '查看半月商店商品'; }
  const [, feature, target] = command.split(' ');

  if (feature === '留灯' && !home) { return '补点第' + target + '周的灯'; }
  if (feature === '回执' && !home) { return '查看第' + target + '周记录'; }
  if (feature === '图鉴' && target) { return '查看第' + target + '周的故事'; }

  return homeEntries.get(command) ?? destinations.get(command) ?? hints.get(feature) ?? '前往对应玩法';
}

export function springMenu(panel: SpringMenu) {
  const home = panel.back === '/我的活动';
  const seen = new Set([panel.back, '/新春']);
  const lines = [...panel.lines];
  const rows: { action: Action; introduction: string; heading?: string }[] = [];
  const links = panel.homeLinks ?? [];
  const entries = [
    ...(panel.welcome ? [panel.welcome] : []),
    ...(panel.header ?? []),
    ...(panel.fair ?? []),
    ...panel.buttons,
    ...(home ? links : [])
  ];

  if (!home) {
    for (const link of links) { seen.add(link.command); }
  }

  for (const action of entries) {
    const { command, label } = action;

    if (seen.has(command) || (!home && homeEntries.has(command))) {
      continue;
    }
    seen.add(command);
    let prefix = '';

    if (command.startsWith('/新春 选礼 ')) { prefix = label + '：'; }
    if (command.startsWith('/新春 留灯 ') && label.startsWith('补')) { prefix = label.slice(1) + '加赠：'; }
    if (/^\/新春 旧事 [1-9]\d?$/u.test(command)) { prefix = festivalDate(command.split(' ')[2]) + '：'; }
    const status = prefix ? lines.findIndex(line => line.startsWith(prefix)) : -1;
    let detail = '';

    if (status >= 0) {
      const line = lines.splice(status, 1)[0];

      detail = line.slice(prefix.length);
      if (prefix.endsWith('加赠：')) { detail = '加赠' + detail; }
      if (command.startsWith('/新春 旧事 ')) { detail = line; }
    }
    rows.push({ action, introduction: detail || introduction(action, home) });
  }
  if (home) {
    // Keep daily choices in server order, including newly added seasonal actions.
    const groups = [
      { title: '日常与节俗', keys: ['吉签', '开街寻宝', '节俗', '灯谜'] },
      { title: '点灯祈福', keys: ['留灯', '回执', '九灯', '灯火礼', '灯谱'] },
      { title: '年街互动', keys: ['年街', '接力', '同门'] },
      { title: '福利与年货', keys: ['开街礼', '参与 42 1', '旧事 42', '福利', '年货', '/我的优惠券'] },
      { title: '收藏与回顾', keys: ['锦鲤', '图鉴', '年报', '年画', '存图'] }
    ];
    const grouped = groups.map((): typeof rows => []);

    for (const row of rows) {
      const key = row.action.command.replace(/^\/新春 /u, '').replace(/^(留灯|回执) \d+$/u, '$1');
      const group = row.action.label === '今日节俗' ? 0 : groups.findIndex(item => item.keys.includes(key));

      grouped[Math.max(0, group)].push(row);
    }

    rows.length = 0;
    grouped.forEach((items, index) => {
      if (!items.length) { return; }
      items[0].heading = groups[index].title;
      rows.push(...items);
    });
  }

  return { lines, rows };
}
