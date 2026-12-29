import { onResponse, useEvent } from 'alemonjs';
import { number, record } from '@src/api/schemas/ranking-values';
import { selects } from '@src/response/config';
import { detailBubble } from '@src/response/presentation';
import { runRobotBusiness } from '@src/response/robotBusiness';
import { useMessage } from '@src/utils/useMessage';

export const spiritPetProfessionButton = { label: '灵宠师', command: '/灵宠师' };
export const spiritPetExpansionButton = { label: '扩建灵宠山', command: '/扩建灵宠山' };

export function parseProfessionProgress(input: unknown) {
  const data = record(input);

  return {
    experience: number(data.experience),
    maxExperience: number(data.maxExperience),
    nextRankExperience: typeof data.nextRankExperience === 'number' ? data.nextRankExperience : 0,
    capacity: number(data.capacity),
    nextExpansion: data.nextExpansion === undefined ? undefined : record(data.nextExpansion)
  };
}

export function parseSpiritPetProfession(input: unknown) {
  const data = record(input);

  return {
    ...parseProfessionProgress(data),
    rank: number(data.rank),
    daily: number(data.dailyExperience),
    earnedToday: data.earnedToday === true,
    pastureOpen: data.pastureOpen === true
  };
}

export default onResponse(selects, async event => {
  const [, next] = useEvent();
  const [message] = useMessage();
  const result = await runRobotBusiness(event, 'spirit-pet.profession', {}, parseSpiritPetProfession, next);

  if (result.handled) {
    return;
  }
  const data = result.data;
  const expansion = data.nextExpansion;
  const lines = [
    `等级：${['', '一阶', '二阶', '三阶'][data.rank] ?? data.rank}`,
    `职业经验：${data.experience}/${data.nextRankExperience || data.maxExperience}`
  ];

  if (data.pastureOpen) {
    const today = data.experience >= data.maxExperience ? '已满阶' : data.earnedToday ? '今日已获得' : `今日首次有效培养可得 ${data.daily} 点`;

    lines.push(`今日经验：${today}`, `灵宠山：${data.capacity} 个饲养位`);
    if (expansion) {
      lines.push(`扩建：${data.capacity} 位 → ${number(expansion.capacity)} 位`);
      if (expansion.unlocked === true) {
        lines.push(`费用：${number(expansion.spiritStones)} 灵石`);
      } else {
        lines.push(`经验：需要 ${number(expansion.requiredExperience)}，现有 ${data.experience}，还差 ${number(expansion.missingExperience)}`);
      }
    } else {
      lines.push('扩建：灵宠山已达最高等级');
    }
  } else {
    lines.push('灵宠山：筑基初期开放，开放后首次有效培养可获得当日经验');
  }

  await message.send(detailBubble({
    isPrivate: event.isPrivate ?? false, bar: false, bid: event.UserId,
    title: '灵宠师',
    groups: [{ lines, actions: expansion?.unlocked === true ? [spiritPetExpansionButton] : [] }],
    footer: [
      data.pastureOpen ? { label: '前往灵宠山', command: '/灵宠山' } : { label: '查看境界', command: '/我的境界' },
      { label: '返回洞府', command: '/我的洞府' }
    ]
  }));
});
