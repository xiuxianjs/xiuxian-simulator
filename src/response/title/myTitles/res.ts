import { formatGameDate } from '@src/utils/gameTime';
import { titleRecoveryTips } from '@src/response/titleRecovery';
import { useMessage } from '@src/utils/useMessage';
/**
 * 我的称号指令处理器
 * 指令格式: /我的称号
 * 展示玩家拥有的所有称号，通过蓝色按钮佩戴/卸下
 */
import { validateBackendTitleOverview, type BackendTitleOverview } from '@src/api/bot/title-overview-query';
import { runRobotBusiness } from '@src/response/robotBusiness';
import { selects } from '@src/response/config';
import { buildBubble, type BubbleSection } from '@src/response/presentation';
import { logger, onResponse, useEvent } from 'alemonjs';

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

  let data: BackendTitleOverview;

  try {
    const result = await runRobotBusiness(e, 'titles.overview', {}, validateBackendTitleOverview, next);

    if (result.handled) {
      return;
    }
    data = result.data;
  } catch (error) {
    logger.error('查询我的称号失败:', error);
    const reason = '查询称号失败，请稍后重试';

    void message.send(
      buildBubble({
        isPrivate,
        bid,
        title: '我的称号',
        status: 'fail',
        sections: [{ lines: [reason] }, ...adviceSections(titleRecoveryTips('titles.overview', reason))]
      })
    );

    return;
  }
  const { titles, moodText } = data;

  if (titles.length === 0) {
    const reason = '当前没有可用的有效称号';

    void message.send(
      buildBubble({
        isPrivate,
        bid,
        title: '我的称号',
        sections: [{ lines: [moodText] }, { lines: [`状态：${reason}`] }, ...adviceSections(titleRecoveryTips('titles.overview', reason))]
      })
    );

    return;
  }

  const sections: BubbleSection[] = [{ lines: [moodText] }];

  titles.forEach(row => {
    sections.push({
      title: row.title,
      id: row.id,
      lines: [
        `状态：${row.isActive ? '佩戴中' : '未佩戴'}`,
        ...(row.description ? [`说明：${row.description}`] : []),
        ...(row.bonusSummary ? [`加成：${row.bonusSummary}`] : []),
        ...(row.expireDate ? [`到期：${formatGameDate(row.expireDate)}`] : [])
      ],
      actions: [{ label: row.actionLabel, command: row.actionCommand }]
    });
  });

  void message.send(buildBubble({ isPrivate, bid, title: '我的称号', sections }));
});

export default response;
