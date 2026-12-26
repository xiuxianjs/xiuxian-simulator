// Keep repeated reference information on its owning page. Never condense previews or receipts.
const elsewhere: Record<string, RegExp> = {
  宗门动态: /^(同门|守山|擂主)：/u,
  宗门经营: /^(达标|动员)：/u,
  宗门交锋: /^今日：踢馆余/u,
  宗门踢馆: /^(同门|守山)：/u,
  天下镖行: /^本宗：.*今日.*胜/u,
  成长记忆: /^见闻：/u
};

const order: Record<string, string[]> = {
  宗门动态: ['宗门', '次数', '求援', '请战', '投票', '待领取', '同心', '山门', '宿敌'],
  宗门踢馆: ['次数', '山门'],
  我的山门: ['守馆'],
  宗门押镖: ['剩余', '领车', '镖车', '货物', '在途', '镖旗', '求援'],
  押镖战报: ['本周', '追讨', '本宗'],
  镇宗神兽: ['神兽', '成长', '照料', '今日', '定位', '巡游'],
  神兽游历: ['神兽', '待续', '同行', '偏好', '时长']
};

const shortRules = new Map([
  ['动员：请周初入宗的弟子补足 3 天、2 类，免费照料也算一类', '动员：免费照料也算一类'],
  ['周奖：挑战 1000 灵晶，通关升至 2500，达标后按周最高档结算', '周奖：挑战 1000 灵晶，通关 2500，达标取周最高'],
  ['计分：每天可挑战 3 宗，全宗每天前两个不同正式对手各计 1 胜', '计分：每日可挑战 3 宗，全宗前 2 个不同正式对手各计 1 胜'],
  ['目标：连闯三关，过关保留剩余生命', '目标：连闯三关，保留余血'],
  ['综合：每位弟子本周首次正式通关加 1 分', '综合：每人每周首次正式通关 +1 分'],
  ['规则：优先入选，空位按战力补齐，出战从弱到强', '规则：优先入选，按战力补位，由弱到强出战'],
  ['操作：点选弟子优先入选，最多 3 人，新选排最前', '操作：最多优先 3 人，新选排最前'],
  ['领车：免费，品质当日保留，发车才扣次数', '领车：免费，当日保留品质，发车扣次']
]);

export function compactLines(title: string, lines: string[]) {
  const fields = order[title];
  const omit = elsewhere[title];

  if (!fields && !omit) {
    return lines;
  }
  const result = lines
    .filter(line => !omit?.test(line))
    .map(line => {
      if (title === '宗门动态' && /^(押镖|擂台)：未上榜 · 0 分 · /u.test(line)) {
        return line.replace('未上榜 · 0 分 · ', '未上榜 · ');
      }

      return shortRules.get(line) ?? line;
    });
  const priority = (line: string) => {
    const field = line.split('：', 1)[0];
    const index = fields?.indexOf(field) ?? -1;

    if (index >= 0) {
      return index;
    }
    if (title === '宗门踢馆' && /^(计分|目标：连闯|周奖|奖励|综合)/u.test(line)) {
      return 101;
    }
    if (title === '宗门动态' && /^(周奖|达标|动员)：/u.test(line)) {
      return 101;
    }

    return 100;
  };

  return fields ? result.sort((a, b) => priority(a) - priority(b)) : result;
}
