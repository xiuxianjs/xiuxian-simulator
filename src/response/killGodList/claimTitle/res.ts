import { sendMiddlewareReply } from '@src/response/middlewareReply';
import { titleRecoveryTips } from '@src/response/titleRecovery';
import { adviceRenderer } from '@src/response/feedbackRenderer';
import { useMessage } from '@src/utils/useMessage';
/**
 * 领取杀神称号
 * 指令：/领取杀神称号
 *
 * 条件：杀神榜上榜人数 ≥ 10，且自身是榜一
 */

import { runRobotBusiness } from '@src/response/robotBusiness';
import { parseRobotKillGodTitleClaim } from '@src/api/bot/shaqi-queries';
import { selects } from '@src/response/config';
import { buildBubble, type BubbleSection } from '@src/response/presentation';
import { onResponse, useEvent } from 'alemonjs';

const back = [
  { label: '杀神榜', command: '/杀神榜' },
  { label: '我的称号', command: '/我的称号' }
];

function adviceSections(tips: ReturnType<typeof titleRecoveryTips>): BubbleSection[] {
  return tips.map(tip => ({
    lines: [tip.description],
    actions: [{ label: tip.label, command: tip.command }]
  }));
}

export default onResponse(selects, async e => {
  const [message] = useMessage();
  const bid = e?.UserId;
  const isPrivate = e.isPrivate ?? false;

  const [, next] = useEvent();
  const sendFailure = async (text: string) => {
    await message.send(
      buildBubble({
        isPrivate,
        bid,
        title: '领取杀神称号',
        status: 'fail',
        sections: [{ lines: [text] }, ...adviceSections(titleRecoveryTips('pvp.kill-god-title-claim', text))],
        footer: back
      })
    );
  };
  let result;

  try {
    result = await runRobotBusiness(
      e,
      'pvp.kill-god-title-claim',
      {},
      value => {
        parseRobotKillGodTitleClaim(value);

        return (value as { title?: string }).title;
      },
      next,
      adviceRenderer(async reply => {
        await sendMiddlewareReply(e, {
          ...reply,
          title: '领取杀神称号',
          buttons: [...back, ...reply.buttons]
        });
      })
    );
  } catch {
    await sendFailure('领取失败，请稍后再试。');

    return;
  }
  if (result.handled) {
    return;
  }

  void message.send(
    buildBubble({
      isPrivate,
      bid,
      title: '领取杀神称号',
      status: 'done',
      sections: [{ lines: [result.data ? `已获得称号「${result.data}」` : '已获得杀神榜称号'] }],
      footer: back
    })
  );
});
