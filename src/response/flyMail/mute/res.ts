import { isPrivateEvent } from '@src/utils/privateEvent';
import { parseRobotFlyMailMute } from '@src/api/bot/flymail-mute';
import { runRobotBusiness } from '@src/response/robotBusiness';
import { useMessage } from '@src/utils/useMessage';
import { flyMailMuteListCommand, parseFlyMailMuteCommand } from '@src/utils/flyMailCommand';
import { selects } from '@src/response/config';
import { resultBubble, type BubbleAction, type BubbleStatus } from '@src/response/presentation';
import { FormatGui } from '@src/utils/messageHelper';
import { Format, onResponse, useMention, useEvent } from 'alemonjs';

const MUTE_FEEDBACK = new Set(['不能对自己进行操作', '该用户不存在', '参数无效', '飞信服务暂不可用']);
const backToFlyMail = { label: '返回飞信', command: '/飞信' };
const viewMuteList = { label: '查看屏蔽名单', command: flyMailMuteListCommand };

export default onResponse(selects, async e => {
  const [message] = useMessage();
  const [, next] = useEvent();
  const [mention] = useMention();
  const bid = e?.UserId;
  const isPrivate = isPrivateEvent(e);
  const parsed = parseFlyMailMuteCommand(e.MessageText);

  if (!parsed) {
    return next();
  }

  if (!isPrivate) {
    await message.send(FormatGui({ bid, bar: false, content: Format.createMarkdown().addText('请私聊机器人管理飞信屏蔽设置。') }));

    return;
  }

  let targetUid = 0;
  let targetBid: string | undefined;

  const numericTarget = /^\d+$/.test(parsed.targetArg ?? '') ? Number(parsed.targetArg) : 0;

  if (Number.isSafeInteger(numericTarget) && numericTarget > 0) {
    targetUid = numericTarget;
  } else {
    const target = await mention.findOne();

    if (target.count && target.data?.UserId) {
      targetBid = target.data.UserId;
    }
  }

  const mute = parsed.action === 'mute';
  const sendReceipt = (status: BubbleStatus, lines: string[], actions?: BubbleAction[]) => message.send(
      resultBubble({
        isPrivate,
        bid,
        title: '飞信 · 屏蔽设置',
        bar: false,
        status,
        lines,
        actions,
        footer: [backToFlyMail]
      })
    );
  let response;

  try {
    response = await runRobotBusiness(
      e,
      mute ? 'flymail.mute' : 'flymail.unmute',
      { targetUid: String(targetUid), targetBid: targetBid ?? null },
      parseRobotFlyMailMute,
      next,
      async reply => {
        const locked = /^(?:需达到.+后开放|炼气.+及以上方可开启该功能)/.test(reply.text);
        const text = reply.text === parsed.usageText || MUTE_FEEDBACK.has(reply.text) ? reply.text : locked ? reply.text : '飞信屏蔽操作未完成。';

        await sendReceipt('fail', ['状态：操作未完成', text], locked ? [{ label: '我的境界', command: '/我的境界' }] : undefined);
      }
    );
  } catch {
    const operation = mute ? '屏蔽' : '解除屏蔽';

    await sendReceipt(
      'warn',
      [`状态：${operation}结果待核对。`, ...(targetUid > 0 ? [`对象：道友 #${targetUid}`] : []), '说明：查看屏蔽名单，核对该道友是否仍在名单内。'],
      [viewMuteList]
    );

    return;
  }
  if (response.handled) {
    return;
  }

  await sendReceipt(
    'done',
    [mute ? '状态：已屏蔽该玩家的飞信。' : '状态：已解除对该玩家的飞信屏蔽。'],
    [...(mute && targetUid > 0 ? [{ label: '解除屏蔽', command: `/飞信解除 ${targetUid}` }] : []), viewMuteList]
  );
});
