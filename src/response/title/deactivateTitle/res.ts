import { titleRecoveryTips } from '@src/response/titleRecovery';
import { useMessage } from '@src/utils/useMessage';
/**
 * 卸下称号指令处理器
 * 指令格式: /卸下称号
 */
import { validateBackendDeactivatedTitle } from '@src/api/bot/title-actions';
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

  let sections: BubbleSection[] = [];
  let status: 'done' | 'fail' = 'done';

  try {
    const result = await runRobotBusiness(e, 'titles.deactivate', {}, validateBackendDeactivatedTitle, next);

    if (result.handled) {
      return;
    }
    if (result.data.removed) {
      sections = [{ lines: ['已卸下称号'] }];
    } else {
      const reason = '当前没有佩戴称号';

      sections = [{ lines: [reason] }, ...adviceSections(titleRecoveryTips('titles.deactivate', reason))];
    }
  } catch (error) {
    logger.error('卸下称号失败:', error);
    const reason = '卸下称号失败，请稍后重试';

    status = 'fail';
    sections = [{ lines: [reason] }, ...adviceSections(titleRecoveryTips('titles.deactivate', reason))];
  }

  void message.send(buildBubble({ isPrivate, bid, title: '卸下称号', status, sections, footer: [back] }));
});

export default response;
