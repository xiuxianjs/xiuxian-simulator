import { useMessage } from '@src/utils/useMessage';
import { runRobotBusiness } from '@src/response/robotBusiness';
import { parseRobotCompetitionTeamAction } from '@src/api/bot/competition-team-robot-query';
import { selects } from '@src/response/config';
import { FormatGui } from '@src/utils/messageHelper';
import { Format, onResponse, useEvent } from 'alemonjs';

export default onResponse(selects, async e => {
  const [message] = useMessage();
  const bid = e?.UserId;
  const isPrivate = e.isPrivate ?? false;
  const [, next] = useEvent();
  const send = async (text: string, success = false) => {
    const status = success
      ? '报名成功'
      : text.includes('已报名')
        ? '已报名'
        : /报名阶段|宗门等级|未加入宗门|宗门不存在|没有可用/.test(text)
          ? '条件未达成'
          : '结果待核对';
    const md = Format.createMarkdown();

    md.addText('状态：' + status)
      .addNewline()
      .addText(text);
    if (status === '结果待核对') {
      md.addNewline().addText('请查看宗门大比核对报名状态，避免重复提交。');
    }
    md.addNewline();
    await message.send(
      FormatGui({
        isPrivate,
        bid,
        title: '宗门大比 - 报名',

        content: md,
        footer: [[{ label: '查看大比', command: '/宗门大比' }], [{ label: '返回宗门', command: '/我的宗门' }]]
      })
    );
  };
  const loaded = await runRobotBusiness(
    e,
    'competition.apply',
    {},
    value => parseRobotCompetitionTeamAction(value),
    next,
    async reply => {
      await send(reply.text);
    }
  ).catch(async error => {
    await send(error instanceof Error ? error.message : '报名失败');

    return { handled: true as const };
  });

  if (loaded.handled) {
    return;
  }
  await send(loaded.data.message, true);
});
