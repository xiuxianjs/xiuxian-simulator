import { useMessage } from '@src/utils/useMessage';
import { createGuildLogButtons } from '@src/markdown/buttons/guild';
import { runRobotBusiness } from '@src/response/robotBusiness';
import { parseGuildLogs } from '@src/api/bot/queries';
import { selects } from '@src/response/config';
import { FormatGui } from '@src/utils/messageHelper';
import { Format, onResponse, useEvent } from 'alemonjs';
export default onResponse(selects, async e => {
  const [message] = useMessage();
  const [, next] = useEvent();
  const frame = { bid: e.UserId, isPrivate: e.isPrivate ?? false };
  const match = e.MessageText.trim().match(/^[!！/#＃]?宗门日志(?:\s+(成员|日常|建设|战斗))?(?:\s*(\d+))?$/);
  const category = match?.[1] ?? '';
  const requested = Number(match?.[2] ?? 1);
  const page = Number.isSafeInteger(requested) && requested > 0 ? requested : 1;
  const base = category ? '/宗门日志 ' + category : '/宗门日志';
  const footer = (current: number) => [[{ label: '刷新本页', command: base + ' ' + current }], ...createGuildLogButtons(current, 1)];
  const failure = async (text: string) => {
    const notMember = text.includes('未加入宗门');
    const status = notMember ? '尚未加入宗门' : text.includes('参数无效') ? '参数无效' : '加载失败';
    const content = Format.createMarkdown()
      .addText('状态：' + status)
      .addNewline()
      .addText(text);

    await message.send(
      FormatGui({ ...frame, title: '宗门日志', content, footer: notMember ? [[{ label: '查看宗门列表', command: '/宗门列表' }]] : footer(page) })
    );
  };

  try {
    const loaded = await runRobotBusiness(e, 'guild.logs', { page }, parseGuildLogs, next, reply => failure(reply.text));

    if (loaded.handled) {
      return;
    }
    const { guildName, logs, total, totalPages, page: actualPage, hasGuild } = loaded.data;

    if (!hasGuild) {
      return failure('您还未加入宗门');
    }
    if (total < 0 || actualPage < 1 || actualPage > totalPages || (total === 0) !== (logs.length === 0)) {
      return failure('日志数据不完整，请刷新重试。');
    }
    const content = Format.createMarkdown();

    if (!logs.length) {
      content.addText(category ? '该分类暂无记录' : '暂无日志记录');
    }
    for (const item of logs) {
      const detail = Format.createMarkdown()
        .addBold(item.category ?? '日志')
        .addText(' · ' + (item.memberName ?? '成员名称未知'))
        .addNewline()
        .addText('时间：' + item.formattedTime)
        .addNewline()
        .addText(item.operation ?? item.content);

      content.addBlockquote(detail);
    }
    await message.send(
      FormatGui({
        ...frame,
        title: `【${guildName}】宗门日志`,
        header: ['全部', '成员', '日常', '建设', '战斗'].map(label => ({
          label,
          selected: label === (category === '' ? '全部' : category),
          command: label === '全部' ? '/宗门日志' : '/宗门日志 ' + label
        })),
        content,
        nav: total ? { current: actualPage, total: totalPages, count: total, command: base + ' {page}', autoEnter: false } : undefined,
        footer: footer(actualPage)
      })
    );
  } catch {
    await failure('日志暂未获取，请刷新重试。');
  }
});
