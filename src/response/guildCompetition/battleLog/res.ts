import { competitionBattleView } from './view';
import { useMessage } from '@src/utils/useMessage';
import { runRobotBusiness } from '@src/response/robotBusiness';
import { parseCompetitionBattles } from '@src/api/bot/competition-battle-queries';
import { selects } from '@src/response/config';
import { FormatGui } from '@src/utils/messageHelper';
import { section } from '@src/response/presentation/sections';
import { Format, onResponse, useEvent } from 'alemonjs';
export default onResponse(selects, async e => {
  const [message] = useMessage();
  const bid = e?.UserId;
  const isPrivate = e.isPrivate ?? false;

  const text = (e.MessageText ?? '').trim();
  const cleaned = text.replace(/^(!|！|\/|#|＃)?\s*/, '');
  const match = cleaned.match(/^宗门大比战斗记录(?:\s+(\d+))?$/);

  if (!match) {
    return;
  }

  const page = Math.max(1, Number(match[1] ?? 1));

  const [, next] = useEvent();
  const footer = (current: number) => [[{ label: '刷新本页', command: '/宗门大比战斗记录 ' + current }], [{ label: '返回大比', command: '/宗门大比' }]];
  const sendFailure = async (text: string) => {
    await message.send(
      FormatGui({
        isPrivate,
        bid,
        title: '宗门大比 · 战斗记录',
        content: Format.createMarkdown().addText('状态：加载失败').addNewline().addText(text),
        footer: footer(page)
      })
    );
  };
  const loaded = await runRobotBusiness(e, 'competition.battles', { pageText: String(page) }, parseCompetitionBattles, next, async reply => {
    await sendFailure(reply.text);
  }).catch(async error => {
    await sendFailure(error instanceof Error ? error.message : '获取战斗记录失败');

    return { handled: true as const };
  });

  if (loaded.handled) {
    return;
  }
  const appResult = competitionBattleView(loaded.data);

  if (appResult.code !== 'OK') {
    const content = Format.createMarkdown().addText(appResult.data.message);

    if (appResult.code === 'LOAD_FAILED') {
      return sendFailure(appResult.data.message);
    }
    if (loaded.data.count && loaded.data.page > loaded.data.totalPages) {
      content.addNewline().addText('该页已超出范围，请返回末页。');
    }
    await message.send(
      FormatGui({
        isPrivate,
        bid,
        title: '宗门大比 · 战斗记录',
        content,
        footer:
          appResult.code === 'NO_GUILD'
            ? [[{ label: '查看宗门列表', command: '/宗门列表' }], [{ label: '返回大比', command: '/宗门大比' }]]
            : footer(Math.min(loaded.data.page, loaded.data.totalPages))
      })
    );

    return;
  }

  const { records, count, totalPages, page: actualPage } = appResult.data;

  const md = Format.createMarkdown();

  for (const r of records) {
    const isWin = r.isWin;

    md.addBlockquote(
      section({
        title: `VS ${r.opponentName}`,
        status: isWin ? 'done' : 'fail',
        suffix: `· ${r.stageName}`,
        lines: [...(r.opponentGuildId ? ['对手宗门编号：#' + r.opponentGuildId] : []), `时间：${r.formattedTime}`],
        actions: [{ label: '查看详情', command: `/宗门大比战斗详情 ${r.id}` }]
      })
    );
  }

  md.addNewline();

  await message.send(
    FormatGui({
      isPrivate,
      bid,
      title: '宗门大比 · 战斗记录',
      content: md,
      nav: totalPages > 1 ? { current: actualPage, total: totalPages, count: Number(count), command: '/宗门大比战斗记录 {page}' } : undefined,
      footer: footer(actualPage)
    })
  );
});
