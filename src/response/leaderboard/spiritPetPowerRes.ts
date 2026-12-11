import { runRobotBusiness } from '@src/response/robotBusiness';
import { number, record, text } from '@src/api/schemas/ranking-values';
import { selects } from '@src/response/config';
import { listBubble } from '@src/response/presentation/index';
import { useMessage } from '@src/utils/useMessage';
import { onResponse, useEvent } from 'alemonjs';

const title = '灵宠战力榜';
const command = '/灵宠战力榜';
const formatPower = new Intl.NumberFormat('zh-CN');

function parseSpiritPetPowerRanking(data: unknown) {
  const payload = record(data);

  if (!Array.isArray(payload.items)) {
    throw new Error('灵宠战力榜缺少榜单条目');
  }

  return {
    page: number(payload.page),
    totalPages: number(payload.totalPages),
    total: number(payload.total),
    items: payload.items.map(entry => {
      const row = record(entry);

      return {
        rank: number(row.rank),
        species: text(row.species),
        realm: text(row.realm),
        owner: text(row.owner),
        power: number(row.power)
      };
    })
  };
}

export default onResponse(selects, async e => {
  const [, next] = useEvent();
  const input = e.MessageText?.trim().match(/^[!！/#＃]?\s*灵宠战力榜(?:\s*(\d+))?$/u);

  if (!input) {
    next();

    return;
  }

  const [message] = useMessage();
  const frame = {
    title,
    bid: e.UserId,
    isPrivate: e.isPrivate ?? false,
    footer: [{ label: '返回排行榜', command: '/排行榜' }]
  };
  const page = Number(input[1] ?? 1);

  if (!Number.isSafeInteger(page) || page < 1) {
    await message.send(listBubble({ ...frame, items: [{ lines: ['用法：/灵宠战力榜 [页码]'] }] }));

    return;
  }

  try {
    const response = await runRobotBusiness(e, 'leaderboard.spirit-pet-power', { page }, parseSpiritPetPowerRanking, next);

    if (response.handled) {
      return;
    }

    const { items, page: current, totalPages, total } = response.data;

    await message.send(
      listBubble({
        ...frame,
        items:
          items.length > 0
            ? items.map(row => ({
                title: row.species,
                id: row.rank,
                lines: [`战力：${formatPower.format(row.power)} · 境界：${row.realm}`, `主人：${row.owner || '道友'}`]
              }))
            : [{ lines: ['状态：当前暂无上榜灵宠'] }],
        nav: totalPages > 1 ? { current, total: totalPages, count: total, command: `${command} {page}` } : undefined
      })
    );
  } catch {
    await message.send(listBubble({ ...frame, items: [{ lines: ['状态：灵宠战力榜暂不可用，请稍后再试'] }] }));
  }
});
