import { decisionArgs, teamPreview, teamView } from '../teamDecision';
import { useMessage } from '@src/utils/useMessage';
import { runRobotBusiness } from '@src/response/robotBusiness';
import { competitionMemberAddArguments, parseRobotCompetitionMemberAdd } from '@src/api/bot/competition-member-add-robot-query';
import { selects } from '@src/response/config';
import type { GuiButton } from '@src/utils/messageHelper';
import { createQuoteMarkdown, FormatGui } from '@src/utils/messageHelper';
import { Format, onResponse, useMention, useEvent } from 'alemonjs';

const formatBattleSummary = (power: number) => {
  return `战力✊${power}`;
};

export default onResponse(selects, async e => {
  const [message] = useMessage();
  const [mention] = useMention();
  const bid = e?.UserId;
  const isPrivate = e.isPrivate ?? false;

  const [, next] = useEvent();
  const args = await competitionMemberAddArguments(e.MessageText ?? '', mention);
  const command = '添加宗门大比成员';
  const view = teamView(e, command);
  const request = args.mode === 'direct' || /确认(?:\s|$)/.test(e.MessageText) ? decisionArgs(e.MessageText, command, args) : args;
  const loaded = await runRobotBusiness(
    e,
    'competition.member-add',
    request,
    value => {
      const preview = teamPreview(value);

      return preview ? { outcome: 'preview' as const, preview } : parseRobotCompetitionMemberAdd(value);
    },
    next,
    reply => view.failure(reply.text)
  ).catch(async error => {
    await view.failure(error instanceof Error ? error.message : '队伍操作结果待核对');

    return { handled: true as const };
  });

  if (loaded.handled) {
    return;
  }
  const result = loaded.data;

  if (result.outcome === 'no_target') {
    return;
  }
  if (result.outcome === 'preview') {
    return view.preview(result.preview);
  }
  if (result.outcome === 'result') {
    return view.result(result.receipt, result.receipt.message);
  }

  if (result.outcome === 'list') {
    const { members, page, totalPages, count } = result.data;
    const md = Format.createMarkdown();

    for (const m of members) {
      md.addBlockquote(
        createQuoteMarkdown(
          [`【${m.userId}】${m.name}`, formatBattleSummary(m.power)],
          [
            { label: '选择', command: `/添加宗门大比成员 ${m.userId}` },
            { label: '查看配装', command: `/查看配装 ${m.userId}` }
          ]
        )
      );
    }

    await message.send(
      FormatGui({
        isPrivate,
        bid,
        title: '宗门大比 - 添加成员',
        footer: [{ label: '返回大比', command: '/宗门大比' }],
        content: md,
        nav: totalPages > 1 ? { current: page, total: totalPages, count, command: '/添加宗门大比成员 p{page}' } : undefined
      })
    );

    return;
  }

  if (result.outcome === 'positions') {
    const targetUid = result.targetUid;
    const { availablePositions } = result;
    const md = Format.createMarkdown();

    md.addText('成员：' + (result.targetName?.trim() ? result.targetName : '名称未知') + ' #' + targetUid)
      .addNewline()
      .addText('请选择要添加到的位置：');
    const footer: GuiButton[] = [];

    md.addNewline();
    for (const pos of availablePositions) {
      footer.push({ label: `位置${pos}`, command: `/添加宗门大比成员 ${targetUid} ${pos}` });
    }

    await message.send(
      FormatGui({ isPrivate, bid, title: '宗门大比 - 选择位置', content: md, footer: [footer, [{ label: '返回大比', command: '/宗门大比' }]] })
    );

    return;
  }

  // 默认提示
  {
    const md = Format.createMarkdown();

    md.addText('指令格式：/添加宗门大比成员 [弟子UID/@目标] [位置(1-6)]');

    await message.send(FormatGui({ isPrivate, bid, title: '宗门大比', footer: [{ label: '返回大比', command: '/宗门大比' }], content: md }));
  }
});
