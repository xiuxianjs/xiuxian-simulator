import { trackFeatureOutcome } from '@src/response/mwFeatureTrack';
import { onResponse, useEvent } from 'alemonjs';
import { configureDailyFortune, dailyFortuneTarget, parseDailyFortune } from '@src/api/bot/daily-fortune';
import { getCommandErrorMessage } from '@src/utils/commandError';
import { useMessage } from '@src/utils/useMessage';
import { selects } from '@src/response/config';
import { runRobotBusiness } from '@src/response/robotBusiness';
import { buildBubble } from '@src/response/presentation';
import { dailyFortuneLines } from './view';

export default onResponse(selects, async event => {
  const [message] = useMessage();
  const [, next] = useEvent();
  const isPrivate = event.isPrivate ?? false;
  const sendText = async (text: string, canDraw = false) => {
    await message.send(
      buildBubble({
        bid: event.UserId,
        isPrivate,
        title: '每日机缘',
        sections: [{ lines: [text], actions: canDraw ? [{ label: '抽取今日机缘', command: '/每日机缘' }] : undefined }]
      })
    );
  };

  const text = (event.MessageText ?? '').trim().replace(/^[/#＃]/, '');
  const configuration = text === '开启每日机缘' || text === '关闭每日机缘';
  const startedAt = performance.now();
  let configured = false;

  try {
    if (configuration) {
      const enabled = text === '开启每日机缘';

      await configureDailyFortune(event, enabled);
      configured = true;
      await sendText(
        enabled ? '本群已开启每日机缘。每个游戏角色每天可主动抽取一次，多个群共享领取次数，每日北京时间零点重置。' : '本群已关闭每日机缘。',
        enabled
      );

      return;
    }
    const target = dailyFortuneTarget(event);
    const loaded = await runRobotBusiness(event, 'daily-fortune.claim', { target }, parseDailyFortune, next, reply => sendText(reply.text));

    if (loaded.handled) {
      return;
    }
    await message.send(
      buildBubble({
        bid: event.UserId,
        isPrivate: false,
        title: `每日机缘 · ${loaded.data.tier}`,
        sections: [{ lines: dailyFortuneLines(loaded.data) }]
      })
    );
  } catch (error) {
    await sendText(getCommandErrorMessage(error));
  } finally {
    if (configuration) {
      trackFeatureOutcome(event, configured, startedAt);
    }
  }
});
