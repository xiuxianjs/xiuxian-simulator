import { originSuffix } from '@src/response/detailOrigin';
import { PAGE_SIZE } from '@src/constants';
import { useMessage } from '@src/utils/useMessage';
import { parseBackendTeamBattleRecords } from '@src/api/bot/queries';
import { runRobotBusiness } from '@src/response/robotBusiness';
import { selects } from '@src/response/config';
import { buildBubble } from '@src/response/presentation';
import { onResponse, useEvent } from 'alemonjs';
import { battleRecordLines, battleQueryView } from '../battleView';

export default onResponse(selects, async e => {
  const [message] = useMessage();
  const [, next] = useEvent();
  const match = (e.MessageText ?? '').match(/^(!|！|\/|#|＃)?队伍战斗记录(?:\s+(\d+))?$/);
  const page = Number(match?.[2] ?? 1);
  const retryPage = Number.isSafeInteger(page) && page > 0 ? page : 1;
  const view = battleQueryView(e, 'teams.battle-records', `/队伍战斗记录 ${retryPage}`);

  try {
    const loaded = await runRobotBusiness(
      e,
      'teams.battle-records',
      { page, pageSize: PAGE_SIZE },
      parseBackendTeamBattleRecords,
      next,
      view.render,
      undefined,
      view.handleError
    );

    if (loaded.handled) {
      return;
    }
    const data = loaded.data;

    if (!data.records.length) {
      await view.renderReason(data.total > 0 ? '本页暂无队伍战斗记录' : '暂无队伍战斗记录');

      return;
    }
    if (data.currentPage !== page || data.currentPage < 1 || data.currentPage > data.totalPages || data.total < data.records.length) {
      throw new Error('队伍战斗列表分页不一致');
    }
    await message.send(
      buildBubble({
        ...view.frame,
        sections: [
          { lines: ['状态：以下为本人带队或参与的历史战斗。'] },
          ...data.records.map(record => ({
            title: record.targetLabel,
            id: record.id,
            lines: battleRecordLines(record),
            actions: [{ label: '查看详情', command: `/队伍战斗详情 ${record.id}${originSuffix(page)}` }]
          }))
        ],
        nav: { current: data.currentPage, total: data.totalPages, count: data.total, command: '/队伍战斗记录 {page}' },
        footer: [view.backs]
      })
    );
  } catch {
    await view.failure();
  }
});
