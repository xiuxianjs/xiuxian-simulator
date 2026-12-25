import { useMessage } from '@src/utils/useMessage';
import { runRobotBusiness } from '@src/response/robotBusiness';
import { parseNativeComebackClaim } from '@src/api/bot/native-comeback';
import { selects } from '@src/response/config';
import { FormatGui } from '@src/utils/messageHelper';
import { Format, onResponse, useEvent } from 'alemonjs';
import { buildBubble } from '@src/response/presentation/bubble';

export default onResponse(selects, async e => {
  const [message] = useMessage();
  const bid = e?.UserId;
  const isPrivate = e.isPrivate ?? false;
  const [, next] = useEvent();
  const renderFailure = async (text: string) => {
    const content = Format.createMarkdown();

    content.addText(text);
    await message.send(
      FormatGui({
        isPrivate,
        bid,
        title: '回归签到',
        content,
        footer: [
          { label: '回归活动', command: '/回归活动' },
          { label: '我的信息', command: '/我的信息' }
        ]
      })
    );
  };
  let data: ReturnType<typeof parseNativeComebackClaim>;

  try {
    const loaded = await runRobotBusiness(e, 'native-comeback.claim', {}, parseNativeComebackClaim, next, reply => renderFailure(reply.text));

    if (loaded.handled) {
      return;
    }
    data = loaded.data;
  } catch (error) {
    await renderFailure(error instanceof Error ? error.message : '领取本服回归奖励失败');

    return;
  }

  const lines = [data.message, ...(data.rewardSummary.length > 0 ? data.rewardSummary : [])];

  void message.send(
    buildBubble({
      isPrivate,
      bid,
      title: '回归签到',
      status: 'done',
      sections: [{ lines }],
      footer: [
        { label: '回归活动', command: '/回归活动' },
        { label: '我的信息', command: '/我的信息' }
      ]
    })
  );
});
