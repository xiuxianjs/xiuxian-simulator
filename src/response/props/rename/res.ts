import { useMessage } from '@src/utils/useMessage';
import {
  parsePlayerRenamePreview,
  parsePlayerRenameReceipt,
  playerRenameReferencePattern,
  validateBackendPlayerProfileAction
} from '@src/api/bot/player-profile-action';
import { showPlayerHome } from '@src/response/message/me/res';
import { buildBubble, errorBubble } from '@src/response/presentation';
import { runRobotBusiness } from '@src/response/robotBusiness';
import { selects } from '@src/response/config';
import { displayCommandText } from '@src/utils/commandPrefix';
import { FormatGui } from '@src/utils/messageHelper';
import { Format, logger, onResponse, useEvent } from 'alemonjs';

type CmdType = 'rename' | 'gender' | 'signature';
type ParsedCmd = { type: CmdType; value: string };
const PREFIX = /^(!|！|\/|#|＃)?/;

function parseCommand(msg: string): ParsedCmd | null {
  const raw = String(msg ?? '').trim();
  const sigMatch = raw.match(new RegExp(`${PREFIX.source}改签名(\\s+([\\s\\S]*))?$`));

  if (sigMatch) {
    return { type: 'signature', value: String(sigMatch[3] ?? '').trim() };
  }
  const genderMatch = raw.match(new RegExp(`${PREFIX.source}改性(\\s+([\\s\\S]*))?$`));

  if (genderMatch) {
    const value = String(genderMatch[3] ?? '').trim();

    return { type: 'gender', value: value === 'male' ? '男' : value === 'female' ? '女' : value };
  }
  const nameMatch = raw.match(new RegExp(`${PREFIX.source}改名(\\s+([\\s\\S]*))?$`));

  if (nameMatch) {
    return { type: 'rename', value: String(nameMatch[3] ?? '').trim() };
  }

  return null;
}

/** 原资料修改规则由后端执行；失败反馈及重复提示也由同次请求返回。 */
export default onResponse(selects, async e => {
  const parsed = parseCommand(e.MessageText ?? '');
  const [, next] = useEvent();

  if (!parsed) {
    next();

    return;
  }
  const [message] = useMessage();
  const bid = e.UserId;
  const isPrivate = e.isPrivate ?? false;
  const action = parsed.type === 'rename' ? '改名' : parsed.type === 'gender' ? '改性' : '改签名';
  const md = Format.createMarkdown();

  try {
    if (parsed.type === 'rename') {
      const resolve = /^(确认|取消)\s+([\s\S]+)$/.exec(parsed.value);
      const back = { label: '返回我的资料', command: '/我的资料' };

      if (resolve) {
        const confirmationRef = resolve[2];

        if (!playerRenameReferencePattern.test(confirmationRef)) {
          await message.send(errorBubble({ bid, isPrivate, title: '改名未完成', reason: '确认编号无效，请查看我的资料，未改名时重新发起。', footer: [back] }));

          return;
        }
        const cancel = resolve[1] === '取消';
        const result = await runRobotBusiness(
          e,
          cancel ? 'profile.rename-cancel' : 'profile.rename-confirm',
          { confirmationRef },
          parsePlayerRenameReceipt,
          next
        );

        if (result.handled) {
          return;
        }
        if (cancel && result.data.outcome === 'cancelled') {
          await showPlayerHome({ ...e, MessageText: '/我的资料' });

          return;
        }
        await message.send(FormatGui({ bid, isPrivate, title: '', content: md.addText(`改名成功，道号已更新为：${result.data.value}`), footer: [back] }));

        return;
      }

      const result = await runRobotBusiness(e, 'profile.rename-preview', { value: parsed.value }, parsePlayerRenamePreview, next);

      if (result.handled) {
        return;
      }
      const { currentName, newName, cardName, cardQuantity, validForMinutes, confirmationRef } = result.data;

      await message.send(
        buildBubble({
          bid,
          isPrivate,
          title: '改名确认',
          sections: [
            {
              lines: [
                `当前道号：${currentName}`,
                `新道号：${newName}`,
                `消耗：${cardName} ×${cardQuantity}`,
                `有效期：${validForMinutes} 分钟`,
                '确认后立即生效，无法直接撤销。'
              ],
              actions: [{ label: '确认改名', command: `/改名 确认 ${confirmationRef}` }]
            }
          ],
          footer: [{ label: '取消', command: `/改名 取消 ${confirmationRef}` }]
        })
      );

      return;
    }
    const result = await runRobotBusiness(
      e,
      `profile.${parsed.type}`,
      { value: parsed.value },
      data => validateBackendPlayerProfileAction(data, parsed.type),
      next
    );

    if (result.handled) {
      return;
    }
    const data = result.data;
    const text =
      parsed.type === 'signature'
        ? data.cleared
          ? '签名已清空'
          : isPrivate
            ? `签名已更新为：${data.value}`
            : `签名已更新，可私聊发送 ${displayCommandText('/我的资料')} 查看。`
        : `性别已更改为：${data.value}`;

    md.addText(text);
  } catch (error) {
    logger.error(`${action}失败:`, error);
    md.addText(parsed.type === 'signature' ? '修改签名失败，请稍后再试' : `${action}失败，请稍后再试`);
  }
  void message.send(FormatGui({ isPrivate, bid, title: '', content: md }));
});
