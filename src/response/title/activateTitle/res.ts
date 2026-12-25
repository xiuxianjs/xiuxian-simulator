import { titleRecoveryTips } from '@src/response/titleRecovery';
import { useMessage } from '@src/utils/useMessage';
/**
 * 佩戴称号指令处理器
 * 指令格式: /佩戴称号 <编号>
 */
import { validateBackendActivatedTitle } from '@src/api/bot/title-actions';
import { BackendAPIError } from '@src/api/bot/client';
import { runRobotBusiness } from '@src/response/robotBusiness';
import { selects } from '@src/response/config';
import { buildBubble, type BubbleSection } from '@src/response/presentation';
import { logger, onResponse, useEvent } from 'alemonjs';

const back = { label: '我的称号', command: '/我的称号' };

function adviceSections(tips: ReturnType<typeof titleRecoveryTips>): BubbleSection[] {
  return tips.map(tip => ({
    lines: [tip.description],
    actions: [{ label: tip.label, command: tip.command }]
  }));
}

const response = onResponse(selects, async e => {
  const [message] = useMessage();
  const bid = e?.UserId;
  const isPrivate = e.isPrivate ?? false;
  const [, next] = useEvent();

  const text = String(e.MessageText ?? '').trim();
  const match = text.match(/^(?:!|！|\/|#|＃)?佩戴称号\s+(\d+)$/);
  const titleId = match ? Number(match[1]) : null;

  if (titleId === null || !Number.isSafeInteger(titleId) || titleId <= 0) {
    const reason = '请指定本人持有称号的记录ID，可从“我的称号”选择佩戴按钮';

    void message.send(
      buildBubble({
        isPrivate,
        bid,
        title: '佩戴称号',
        status: 'fail',
        sections: [{ lines: [reason] }, ...adviceSections(titleRecoveryTips('titles.activate', '请指定称号编号'))],
        footer: [back]
      })
    );

    return;
  }

  let sections: BubbleSection[] = [];
  let status: 'done' | 'fail' = 'done';

  try {
    const result = await runRobotBusiness(e, 'titles.activate', { titleId }, data => validateBackendActivatedTitle(data, titleId), next);

    if (result.handled) {
      return;
    }
    sections = [{ lines: [`已佩戴称号「${result.data.title}」`] }];
  } catch (error) {
    logger.error('佩戴称号失败:', error);
    const reason = error instanceof BackendAPIError && error.status === 404 ? '称号不存在或已过期' : '佩戴称号失败，请稍后重试';

    status = 'fail';
    sections = [
      { lines: [reason] },
      ...adviceSections(titleRecoveryTips('titles.activate', error instanceof BackendAPIError && error.status === 404 ? '称号不存在或已过期' : '佩戴称号失败'))
    ];
  }

  void message.send(buildBubble({ isPrivate, bid, title: '佩戴称号', status, sections, footer: [back] }));
});

export default response;
