import { useMessage } from '@src/utils/useMessage';
/**
 * 煞气查看
 * 指令：/煞气
 *
 * 展示当前煞气值、称号、是否在杀神榜、消除途径
 */

import { runRobotBusiness } from '@src/response/robotBusiness';
import { parseRobotShaQi } from '@src/api/bot/shaqi-queries';
import { selects } from '@src/response/config';
import { buildBubble, type BubbleSection } from '@src/response/presentation';
import { onResponse, useEvent } from 'alemonjs';

export default onResponse(selects, async e => {
  const [message] = useMessage();
  const bid = e?.UserId;
  const isPrivate = e.isPrivate ?? false;

  const [, next] = useEvent();
  const header = [
    { label: '悬赏榜', command: '/悬赏榜' },
    { label: '杀神榜', command: '/杀神榜' }
  ];
  const footer = [
    { label: '记录', command: '/打劫记录' },
    { label: '悬赏', command: '/悬赏' },
    { label: '仇人', command: '/仇人' }
  ];
  const sendFailure = async (text: string) => {
    await message.send(
      buildBubble({
        isPrivate,
        bid,
        title: '煞气',
        status: 'fail',
        sections: [{ lines: [text] }],
        header,
        footer
      })
    );
  };
  let result;

  try {
    result = await runRobotBusiness(e, 'pvp.sha-qi', {}, parseRobotShaQi, next, async reply => {
      await sendFailure(reply.text);
    });
  } catch {
    await sendFailure('获取煞气信息失败');

    return;
  }
  if (result.handled) {
    return;
  }

  const info = result.data;
  const sections: BubbleSection[] = [
    {
      lines: [`煞气：${info.shaQi}${info.onKillGodList ? ' · 已入杀神榜' : ''}`, `每日消散：${info.dailyDecayAmount}`]
    }
  ];

  if (info.shaQi > 0) {
    sections.push({
      lines: [`金盆×1 · 煞气-${info.jinpenReduceAmount}`],
      actions: [{ label: '洗煞', command: '/消耗 金盆 1' }]
    });
  }

  void message.send(
    buildBubble({
      isPrivate,
      bid,
      title: '煞气',
      sections,
      header,
      footer
    })
  );
});
