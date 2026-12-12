import { onResponse, useEvent } from 'alemonjs';
import { parseBackendBattleLeaderboard } from '@src/api/bot/battle-leaderboard-queries';
import { selects } from '@src/response/config';
import { adviceRenderer } from '@src/response/feedbackRenderer';
import { rankingFeedbackMarkdown } from '@src/response/leaderboard/view';
import { buildBubble } from '@src/response/presentation';
import { runRobotBusiness } from '@src/response/robotBusiness';
import { formatNumber } from '@src/utils/formatHelper';
import { formatGameTime } from '@src/utils/gameTime';
import { FormatGui } from '@src/utils/messageHelper';
import { useMessage } from '@src/utils/useMessage';

const title = '同境战力榜';
const command = '/同境战力榜';
const footer = [
  { label: '返回排行榜', command: '/排行榜' },
  { label: '全服战力榜', command: '/战力排行榜' }
];

export default onResponse(selects, async e => {
  const [message] = useMessage();
  const [, next] = useEvent();
  const view = { isPrivate: e.isPrivate ?? false, bid: e.UserId, bar: false as const };
  let response;

  try {
    response = await runRobotBusiness(
      e,
      'leaderboard.battle-realm',
      {},
      parseBackendBattleLeaderboard,
      next,
      adviceRenderer(async reply => {
        await message.send(
          FormatGui({
            ...view,
            title: reply.title,
            content: rankingFeedbackMarkdown(reply),
            footer: reply.buttons.length ? reply.buttons : footer
          })
        );
      })
    );
  } catch {
    await message.send(
      buildBubble({ ...view, title, sections: [{ plain: true, lines: ['状态：查看同境战力榜失败，请稍后再试'] }], footer })
    );

    return;
  }
  if (response.handled) {
    return;
  }
  const { access, leaderboard: board } = response.data;

  if (!board || !access.realmName) {
    await message.send(
      buildBubble({ ...view, title, sections: [{ plain: true, lines: ['状态：当前境界信息暂不可用'] }], footer })
    );

    return;
  }
  const summary = [
    `统计时间：${board.time === null ? '暂无' : formatGameTime(board.time, 'M月D日 HH:mm')}`,
    `境界：${access.realmName}${board.self ? ` · 我的排名：第 ${board.self.rank} 名` : ''}`
  ];

  if (!board.complete) {
    summary.push('状态：正在统计同境战力');
  } else {
    if (board.building) {
      summary.push('状态：榜单更新中');
    }
    if (board.list.length === 0) {
      summary.push('状态：当前境界暂无排行数据');
    }
  }

  await message.send(
    buildBubble({
      ...view,
      title,
      sections: [
        { plain: true, lines: summary },
        ...board.list.map(row => ({
          title: row.name ?? '未知玩家',
          id: row.uid,
          lines: [`排名：第 ${row.rank} 名 · 战力：${formatNumber(row.power)}`]
        }))
      ],
      nav: board.totalPages > 1 ? { current: board.page, total: board.totalPages, count: board.total, command: `${command} {page}` } : undefined,
      footer
    })
  );
});
