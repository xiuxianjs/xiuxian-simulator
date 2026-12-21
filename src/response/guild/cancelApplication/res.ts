import { runRobotBusiness } from '@src/response/robotBusiness';
import { parseRobotGuildApplicationCancel } from '@src/api/bot/guild-application-robot-query';
import { selects } from '@src/response/config';
import { onResponse, useEvent } from 'alemonjs';
import { guildApplicationView, guildDirectory, guildHome, ownApplications } from '../applicationView';

export default onResponse(selects, async e => {
  const [, next] = useEvent();
  const match = (e.MessageText ?? '').match(/^[!！/#＃]?取消宗门申请\s*(\d+)?$/);
  const applicationId = match?.[1] ? parseInt(match[1], 10) : null;
  const view = guildApplicationView(e, 'guild.application-cancel', '取消宗门申请', applicationId !== null, [ownApplications, guildDirectory]);

  try {
    const loaded = await runRobotBusiness(
      e,
      'guild.application-cancel',
      { applicationId },
      parseRobotGuildApplicationCancel,
      next,
      view.render,
      undefined,
      view.handleError
    );

    if (loaded.handled) {
      return;
    }
    const result = loaded.data;

    if (result.outcome === 'list') {
      const rows = result.pendingApps;

      await view.send(
        [
          { plain: true, lines: [rows.length ? '状态：待处理的申请 ' + rows.length + ' 条。' : '状态：暂无待审核的宗门申请。'] },
          ...rows.map(app => ({
            title: app.guildName,
            id: app.guildId,
            lines: ['状态：' + app.status, '申请编号：' + app.id, '申请时间：' + app.createdDateText],
            actions: app.canCancel ? [{ label: '取消申请', command: '/取消宗门申请 ' + app.id }] : []
          }))
        ],
        [[ownApplications, guildDirectory], [guildHome]]
      );

      return;
    }
    await view.send([
      {
        lines: [
          '状态：取消成功。',
          ...(applicationId && Number.isSafeInteger(applicationId) ? ['申请编号：' + applicationId] : []),
          result.message,
          '说明：可继续申请其他宗门。'
        ]
      }
    ]);
  } catch {
    await view.pending();
  }
});
