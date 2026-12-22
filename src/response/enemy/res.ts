import { formatGameTime } from '@src/utils/gameTime';
import { useMessage } from '@src/utils/useMessage';
/**
 * 仇人列表
 * 指令：/仇人
 *
 * 展示最近7天打劫过自己的玩家列表，支持一键回击/打劫
 */

import { runRobotBusiness } from '@src/response/robotBusiness';
import { parseBackendEnemies } from '@src/api/bot/queries';
import { selects } from '@src/response/config';
import { FormatGui } from '@src/utils/messageHelper';
import { Format, onResponse, useEvent } from 'alemonjs';
import { buildBubble } from '@src/response/presentation/bubble';
import type { BubbleSection } from '@src/response/presentation/sections';

export default onResponse(selects, async e => {
  const [message] = useMessage();
  const bid = e?.UserId;
  const isPrivate = e.isPrivate ?? false;

  const [, next] = useEvent();
  const sendFailure = async (text: string) => {
    await message.send(
      FormatGui({
        isPrivate,
        bid,
        title: '仇人',
        content: Format.createMarkdown().addText(text),
        footer: [{ label: '打劫记录', command: '/打劫记录' }]
      })
    );
  };
  let result;

  try {
    result = await runRobotBusiness(e, 'pvp.enemies', {}, parseBackendEnemies, next, async reply => {
      await sendFailure(reply.text);
    });
  } catch {
    await sendFailure('获取仇人列表失败，请稍后再试');

    return;
  }
  if (result.handled) {
    return;
  }
  const enemies = result.data;

  if (enemies.length === 0) {
    void message.send(
      buildBubble({
        isPrivate,
        bid,
        title: '仇人',
        sections: [{ lines: ['最近7天无人打劫你，天下太平。'] }],
        footer: [{ label: '打劫记录', command: '/打劫记录' }]
      })
    );

    return;
  }

  const sections: BubbleSection[] = [];

  for (let i = 0; i < enemies.length; i++) {
    const enemy = enemies[i];
    const timeAgo = formatGameTime(enemy.lastAttackTime);

    const lines = [`${enemy.reports ? '普通被打' : '打劫'}${enemy.totalAttacks}次 最近${timeAgo}`];
    const actions = [{ label: '打劫', command: `/打劫 ${enemy.uid}` }];

    if (enemy.reports) {
      for (const report of enemy.reports) {
        lines.push(`#${report.id} ${report.counterStatusText ?? ''}`.trim());
        if (report.counterDeadline && report.canCounterAttack) {
          lines.push(`截止：${formatGameTime(report.counterDeadline)}`);
        }
        if (report.canCounterAttack) {
          actions.push({ label: `免费反击 #${report.id}`, command: `/回击 ${report.id}` });
        }
      }
    } else {
      actions.unshift({ label: '回击', command: `/回击 ${enemy.lastLogId}` });
    }
    sections.push({ title: enemy.name, lines, actions });
  }

  void message.send(
    buildBubble({
      isPrivate,
      bid,
      title: `近7日共 ${enemies.length} 位仇人`,
      sections,
      footer: [{ label: '打劫记录', command: '/打劫记录' }]
    })
  );
});
