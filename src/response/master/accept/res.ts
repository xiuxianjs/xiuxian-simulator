import { adviceRenderer } from '@src/response/feedbackRenderer';
import { appendMiddlewareAdvice } from '@src/response/middlewareReply';
import type { RobotMiddlewareReply } from '@src/api/bot/middleware-entry';
import { buildBubble, type BubbleSection } from '@src/response/presentation';
import { applicationStatus, bindingLines, back } from '../applicationView';
import { useMessage } from '@src/utils/useMessage';
import { runRobotBusiness } from '@src/response/robotBusiness';
import { parseMasterDecision } from '@src/api/bot/master-actions';
import { selects } from '@src/response/config';
import { FormatGui } from '@src/utils/messageHelper';
import { Format, onResponse, useEvent } from 'alemonjs';

export default onResponse(selects, async e => {
  const [message] = useMessage();
  const [, next] = useEvent();
  const bid = e?.UserId;
  const isPrivate = e.isPrivate ?? false;
  const text = e.MessageText?.trim() ?? '';
  const match = text.match(/^[!！/#＃]?(?:同意|拒绝)拜师(?:\s+(.+))?$/);
  const discipleArg = match?.[1]?.trim();

  const reject = text.includes('拒绝拜师');
  const frame = { bid, isPrivate, title: '拜师申请' };
  const list = { label: '查看申请', command: '/同意拜师' };
  const footer = [list, back];

  if (reject && !discipleArg) {
    await message.send(buildBubble({ ...frame, sections: [{ lines: ['请指定申请人UID，或从申请列表选择。'] }], footer }));

    return;
  }
  const render = adviceRenderer(async (reply: RobotMiddlewareReply) => {
    const status = applicationStatus(reply.text);
    const md = Format.createMarkdown()
      .addText('状态：' + status)
      .addNewline()
      .addText(reply.text);

    appendMiddlewareAdvice(md, reply.advice);
    if (status === '结果待核对') {
      md.addNewline().addText('请核对申请列表和师门关系，避免重复处理。');
    }
    await message.send(FormatGui({ ...frame, content: md, footer: [reply.buttons.filter(b => !footer.some(item => item.command === b.command)), footer] }));
  });
  const loaded = await runRobotBusiness(
    e,
    'master.binding-accept',
    { discipleArg: discipleArg ?? '', ...(reject ? { reject: true } : {}) },
    parseMasterDecision,
    next,
    render
  ).catch(async () => {
    await render({ title: frame.title, heading: '', text: discipleArg ? '暂时无法确认操作结果。' : '加载失败，请重新查看申请列表。', buttons: [], advice: [] });

    return { handled: true as const };
  });

  if (loaded.handled) {
    return;
  }
  const result = loaded.data;
  const facts = result.binding ? bindingLines(result.binding) : [];

  if (result.outcome === 'decided') {
    await message.send(
      buildBubble({
        ...frame,
        sections: [
          {
            lines: [
              '状态：' + (reject ? '已拒绝' : '已同意 · 师徒关系已建立'),
              result.message,
              ...facts,
              ...(!result.binding ? ['申请人 UID：' + discipleArg] : [])
            ]
          }
        ],
        footer
      })
    );

    return;
  }
  const sections: BubbleSection[] = [
    { lines: [result.received.length ? '待处理的拜师申请：' + result.received.length + '条' : '暂无待处理的拜师申请', ...facts] }
  ];

  for (const proposal of result.received) {
    sections.push({
      title: proposal.fromName,
      id: proposal.fromUserId,
      lines: ['状态：待审核', 'UID：' + proposal.fromUserId, ...(proposal.fromMid ? ['MID：' + proposal.fromMid] : []), '境界：' + proposal.fromRealm],
      actions: [
        ...(!result.binding || result.binding.active < result.binding.cap
          ? [{ label: '同意收徒', command: '/同意拜师 ' + proposal.fromUserId, autoEnter: false }]
          : []),
        { label: '拒绝申请', command: '/拒绝拜师 ' + proposal.fromUserId, autoEnter: false }
      ]
    });
  }
  await message.send(buildBubble({ ...frame, sections, footer: [back] }));
});
