import { useMessage } from '@src/utils/useMessage';
import { runRobotBusiness } from '@src/response/robotBusiness';
import { parseBackendGuildCompetitionKnockoutCandidates } from '@src/api/bot/competition-knockout-candidates-query';
import { selects } from '@src/response/config';
import { FormatGui } from '@src/utils/messageHelper';
import { section } from '@src/response/presentation/sections';
import { Format, onResponse, useEvent } from 'alemonjs';
export default onResponse(selects, async e => {
  const [message] = useMessage();
  const bid = e?.UserId;
  const isPrivate = e.isPrivate ?? false;

  const [, next] = useEvent();
  const footer = [[{ label: '刷新列表', command: '/可挑战宗门列表' }], [{ label: '返回大比', command: '/宗门大比' }]];
  const sendFailure = async (text: string) => {
    const status = /未报名|未加入|淘汰赛阶段|没有可用/.test(text) ? '条件未达成' : '加载失败';

    await message.send(
      FormatGui({
        isPrivate,
        bid,
        title: '可挑战宗门',
        content: Format.createMarkdown()
          .addText('状态：' + status)
          .addNewline()
          .addText(text),
        footer
      })
    );
  };
  const loaded = await runRobotBusiness(e, 'competition.candidates', {}, parseBackendGuildCompetitionKnockoutCandidates, next, async reply => {
    await sendFailure(reply.text);
  }).catch(async error => {
    await sendFailure(error instanceof Error ? error.message : '获取挑战列表失败');

    return { handled: true as const };
  });

  if (loaded.handled) {
    return;
  }
  const { score, remaining, candidates } = loaded.data;
  const md = Format.createMarkdown();

  md.addText(`积分：${score} · 剩余挑战次数：${remaining}`).addNewline();
  if (remaining === 0) {
    md.addText('本期挑战次数已用完').addNewline();
  }
  if (!candidates.length) {
    md.addText('暂无可挑战宗门');
  }
  for (const item of candidates) {
    const members = item.slots.map((slot, index) => (slot ? `${index + 1}.${slot.name} #${slot.userId}` : `${index + 1}.空`));
    const lineup = item.slots.some(Boolean) ? members : ['暂无参赛成员'];

    md.addBlockquote(
      section({
        title: item.guildName,
        id: item.guildId,
        lines: ['对手积分：' + item.score, '出战阵容', ...lineup],
        actions: remaining > 0 ? [{ label: '挑战', command: `/挑战宗门 ${item.guildId}` }] : []
      })
    );
  }
  await message.send(FormatGui({ isPrivate, bid, title: '宗门大比 · 参与挑战', content: md, footer }));
});
