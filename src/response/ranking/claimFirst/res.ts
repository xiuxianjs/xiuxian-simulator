import { useMessage } from '@src/utils/useMessage';
/**
 * 领取通天塔首通排名奖励
 * 指令格式: /领取首通奖励 {排名} 或 /领取首通奖励 全部
 */
import { runRobotBusiness } from '@src/response/robotBusiness';
import { rankingClaimArgument, parseRobotFirstClaim } from '@src/api/bot/ranking-robot-query';
import { selects } from '@src/response/config';
import { FormatGui } from '@src/utils/messageHelper';
import { Format, onResponse, useEvent } from 'alemonjs';
import { buildBubble } from '@src/response/presentation/bubble';

const response = onResponse(selects, async e => {
  const [message] = useMessage();
  const [, next] = useEvent();
  const bid = e?.UserId;
  const isPrivate = e.isPrivate ?? false;

  try {
    const loaded = await runRobotBusiness(
      e,
      'ranking.claim-first',
      { claimArg: rankingClaimArgument(e.MessageText || '', false) },
      parseRobotFirstClaim,
      next,
      async reply => {
        const md = Format.createMarkdown().addText('❌ 领取失败').addNewline().addNewline().addText(reply.text);

        await message.send(FormatGui({ isPrivate, bid, title: '', content: md, footer: [{ label: '返回奖励页', command: '/首通排名奖励' }] }));
      }
    );

    if (loaded.handled) {
      return;
    }
    const result = loaded.data;

    if (result.code === 'PARAM_ERROR') {
      await message.send(
        buildBubble({
          isPrivate,
          bid,
          title: '首通奖励',
          sections: [{ lines: ['参数错误，请返回奖励页查看当前可领档位。'] }],
          footer: [{ label: '返回奖励页', command: '/首通排名奖励' }]
        })
      );

      return;
    }

    if (result.code === 'BATCH_SUCCESS') {
      await message.send(
        buildBubble({
          isPrivate,
          bid,
          title: '',
          sections: [{ lines: ['✅ 批量领取成功', `已领取 ${result.data.claimedCount} 个奖励：`, result.data.rewardTexts.join('、')] }],
          footer: [
            { label: '继续查看', command: '/首通排名奖励' },
            { label: '通天塔', command: '/通天塔' }
          ]
        })
      );

      return;
    }

    await message.send(
      buildBubble({
        isPrivate,
        bid,
        title: '',
        sections: [{ lines: ['✅ 领取成功', `第 ${result.data.ranking} 名奖励已领取：`, result.data.rewardTexts.join('、')] }],
        footer: [
          { label: '继续领取', command: '/首通排名奖励' },
          { label: '通天塔', command: '/通天塔' }
        ]
      })
    );
  } catch {
    await message.send(
      buildBubble({
        isPrivate,
        bid,
        title: '首通奖励',
        sections: [{ lines: ['领取结果待核对，请先查看奖励页的领取状态。'] }],
        footer: [{ label: '查看奖励', command: '/首通排名奖励' }]
      })
    );
  }
});

export default response;
