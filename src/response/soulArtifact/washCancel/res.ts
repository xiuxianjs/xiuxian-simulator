import { soulWashFeedback } from '@src/response/soulArtifact/washFeedback';
import { useMessage } from '@src/utils/useMessage';
import { runRobotBusiness } from '@src/response/robotBusiness';
import { parseSoulWashCancel } from '@src/api/bot/soul-wash-cancel';
import { selects } from '@src/response/config';
import { onResponse, useEvent } from 'alemonjs';
import { buildBubble } from '@src/response/presentation/bubble';

export default onResponse(selects, async e => {
  const [message] = useMessage();
  const bid = e?.UserId;
  const isPrivate = e.isPrivate ?? e.name.startsWith('private.');
  const [, parentNext] = useEvent();
  const renderFailure = soulWashFeedback(e, 'cancel');

  if (!/^[!！/#＃]?取消本命物洗涤$/.test((e.MessageText ?? '').trim())) {
    await renderFailure({ title: '', heading: '', text: '本命物洗涤确认与取消不接收参数，请按原预览选择确认或取消。', buttons: [], advice: [] });

    return;
  }
  const response = await runRobotBusiness(
    e,
    'soul-artifacts.wash-cancel',
    {},
    value => {
      const data = parseSoulWashCancel(value);

      if (data.status !== 'cancelled' || !value || typeof value !== 'object' || !('message' in value) || typeof value.message !== 'string') {
        throw new Error('本命物洗涤取消接口数据不完整');
      }

      return { success: true, message: value.message };
    },
    parentNext,
    renderFailure
  ).catch(async () => {
    await renderFailure({ title: '', heading: '', text: '本命物洗涤结果未获完整确认，请先核对面板、原预览与洗涤石。', buttons: [], advice: [] });

    return { handled: true as const };
  });

  if (response.handled) {
    return;
  }
  const result = response.data;

  void message.send(
    buildBubble({
      isPrivate,
      bid,
      title: '本命物洗涤已放弃',
      status: 'done',
      sections: [
        {
          lines: [result.message],
          actions: [
            { label: '本命物信息', command: '本命物信息' },
            { label: '再洗一次（不退石）', command: '本命物洗涤' }
          ]
        }
      ]
    })
  );
});
