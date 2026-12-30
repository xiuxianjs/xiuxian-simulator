import { useMessage } from '@src/utils/useMessage';
import { runRobotBusiness } from '@src/response/robotBusiness';
import { parseRobotCompetitionReward } from '@src/api/bot/competition-reward-robot-query';
import { selects } from '@src/response/config';
import { section } from '@src/response/presentation/sections';
import { FormatGui } from '@src/utils/messageHelper';
import { Format, onResponse, useEvent } from 'alemonjs';

export default onResponse(selects, async e => {
  const [message] = useMessage();
  const bid = e?.UserId;
  const isPrivate = e.isPrivate ?? false;

  const [, next] = useEvent();
  const records = /领取宗门大比奖励\s+记录$/.test(e.MessageText.trim());
  const send = async (content: ReturnType<typeof Format.createMarkdown>) => {
    await message.send(
      FormatGui({
        isPrivate,
        bid,
        title: records ? '宗门大比 · 奖励记录' : '宗门大比 · 领取奖励',
        content,
        footer: [[{ label: records ? '刷新记录' : '查看奖励记录', command: '/领取宗门大比奖励 记录' }], [{ label: '返回大比', command: '/宗门大比' }]]
      })
    );
  };
  const failure = async (text: string) => {
    const status = records
      ? '加载失败'
      : text.includes('已领取')
        ? '已领取'
        : text.includes('没有可领取')
          ? '暂无可领'
          : text.includes('金额无效')
            ? '暂不可领取'
            : '结果待核对';
    const md = Format.createMarkdown()
      .addText('状态：' + status)
      .addNewline()
      .addText(text);

    if (status === '结果待核对') {
      md.addNewline().addText('请查看奖励记录核对到账情况，避免重复提交。');
    }
    await send(md);
  };

  try {
    const loaded = await runRobotBusiness(e, 'competition.reward-claim', records ? { records: true } : {}, parseRobotCompetitionReward, next, reply => failure(reply.text)
    );

    if (loaded.handled) {
      return;
    }
    const result = loaded.data;

    if (records !== (result.outcome === 'records')) {
      return failure('奖励回执不完整');
    }
    const md = Format.createMarkdown();

    if (result.outcome === 'claimed') {
      md.addText('状态：领取成功 · 已到账').addNewline().addText(result.message).addNewline();
      md.addText('灵晶余额：' + result.receipt.afterAmount).addNewline();
    } else if (!result.rewards.length) {
      md.addText('暂无奖励记录').addNewline();
    }
    md.addText('领取条件：已结算且未领取的个人奖励，各届一次领齐。').addNewline();
    for (const reward of result.rewards) {
      md.addBlockquote(
        section({
          title: reward.season + '届',
          lines: [reward.rank ? '宗门排名：第' + reward.rank + '名' : '暂无排名记录', '灵晶 ×' + reward.amount, reward.claimed ? '已领取' : '待领取']
        })
      );
    }
    await send(md);
  } catch (error) {
    await failure(error instanceof Error ? error.message : '奖励结果待核对');
  }
});
