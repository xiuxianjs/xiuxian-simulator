import { commandText } from '@src/utils/commandPrefix';
import { markdownButtonLabel } from '@src/utils/buttonLabel';
import { withBusinessRecovery } from '@src/response/businessRecovery';
import { adviceRenderer } from '@src/response/feedbackRenderer';
import { appendMiddlewareAdvice, sendMiddlewareReply } from '@src/response/middlewareReply';
import { useMessage } from '@src/utils/useMessage';
import { parseBackendCaveFormations } from '@src/api/bot/cave-formation-queries';
import { runRobotBusiness } from '@src/response/robotBusiness';
import { selects } from '@src/response/config';
import { FormatGui } from '@src/utils/messageHelper';
import { buildBubble } from '@src/response/presentation/bubble';
import { Format, onResponse, useEvent, logger } from 'alemonjs';

export default onResponse(selects, async e => {
  const [message] = useMessage();
  const bid = e?.UserId;
  const isPrivate = e.isPrivate ?? e.name.startsWith('private.');
  const layoutCommand = '/储物袋 道具 其它 洞府阵法';
  const title = '我的洞府 · 阵法';

  const renderFailure = adviceRenderer(reply => {
    return sendMiddlewareReply(e, withBusinessRecovery('cave-formations.list', { ...reply, title: reply.title || title }), 'footer');
  });

  try {
    const [, next] = useEvent();
    const response = await runRobotBusiness(e, 'cave-formations.list', {}, parseBackendCaveFormations, next, renderFailure);

    if (response.handled) {
      return;
    }
    const active = response.data;
    const md = Format.createMarkdown();
    const footer = [
      { label: '返回洞府', command: '/我的洞府', autoEnter: false },
      { label: '我的阵法', command: layoutCommand, autoEnter: false }
    ];

    if (active.length === 0) {
      md.addText('暂无生效中的洞府阵法');
      appendMiddlewareAdvice(
        md,
        withBusinessRecovery('cave-formations.list', { title: '', heading: '', text: '暂无生效中的洞府阵法', buttons: [], advice: [] }).advice
      );
      await message.send(FormatGui({ isPrivate, bid, title, content: md, footer }));
    } else {
      const sections = active.map(item => ({
        lines: [`【${item.categoryLabel}】${item.formationName}`, `剩余 ${item.remainingText}`, ...item.effectText.split('\n')],
        actions: [
          { label: markdownButtonLabel('替换'), command: commandText(layoutCommand), autoEnter: false },
          { label: markdownButtonLabel('移除'), command: commandText(`移除阵法 ${item.formationName}`), autoEnter: false }
        ]
      }));

      await message.send(buildBubble({ isPrivate, bid, title, sections, footer }));
    }
  } catch (error) {
    logger.error('获取洞府阵法失败:', error);
    await renderFailure({ title: '', heading: '', text: '获取洞府阵法失败，请稍后重试。', buttons: [], advice: [] });
  }
});
