import { isPrivateEvent } from '@src/utils/privateEvent';
import { flyMailConversationQuote, flyMailDraft, flyMailLabels, flyMailQuote, flyMailTime, flyMailViewCommand } from '@src/utils/flyMailPresentation';
import { useMessage } from '@src/utils/useMessage';
import { flyMailMuteListCommand, parseFlyMailHomeCommand } from '@src/utils/flyMailCommand';
import { listBubble } from '@src/response/presentation';
import { parseRobotFlyMailHome, parseRobotFriendInbox } from '@src/api/bot/fly-mail-queries';
import { runRobotBusiness } from '@src/response/robotBusiness';
import { selects } from '@src/response/config';
import { addOptions, FormatGui } from '@src/utils/messageHelper';
import { section } from '@src/response/presentation/sections';
import { markdownButtonLabel } from '@src/utils/buttonLabel';
import { commandText } from '@src/utils/commandPrefix';
import { Format, onResponse, useEvent } from 'alemonjs';

const SCOPE_TABS = [
  { scope: 'friend', label: '好友', command: '/飞信' },
  { scope: 'master', label: '师门', command: '/飞信 师门' },
  { scope: 'guild', label: '宗门', command: '/飞信 宗门' },
  { scope: 'companion', label: '道侣', command: '/飞信 道侣' },
  { scope: 'team', label: '队伍', command: '/飞信 队伍' }
];

const HOME_FEEDBACK = new Set(['飞信暂不可用', '飞信查看参数无效', '飞信会话参数无效', '会话不可用，请返回好友飞信']);

export default onResponse(selects, async e => {
  const [message] = useMessage();
  const [, next] = useEvent();
  const bid = e?.UserId;
  const isPrivate = isPrivateEvent(e);
  const parsed = parseFlyMailHomeCommand(e.MessageText);
  const muteList = e.MessageText.trim().match(/^[!！/#＃]?飞信\s+屏蔽名单(?:\s+(\d+))?$/u);

  if (!parsed && !muteList) {
    return next();
  }

  if (!isPrivate) {
    await message.send(FormatGui({ bid, bar: false, content: Format.createMarkdown().addText('请私聊机器人发送 /飞信 查看，飞信内容不会在群内展示。') }));

    return;
  }

  if (muteList) {
    const requestedPage = Math.max(1, Number(muteList[1] ?? 1));
    const pageSize = 5;
    const frame = { isPrivate, bid, title: '飞信 · 屏蔽名单', bar: false as const };
    const back = { label: '返回飞信', command: '/飞信' };
    const sendFailure = async (reason?: string) => {
      const locked = reason && /^(?:需达到.+后开放|炼气.+及以上方可开启该功能)/.test(reason);

      await message.send(
        listBubble({
          ...frame,
          items: [
            {
              lines: [locked ? `状态：${reason}` : '状态：屏蔽名单暂时无法读取。'],
              actions: locked
                ? [{ label: '我的境界', command: '/我的境界' }]
                : [{ label: '重试', command: Number.isSafeInteger(requestedPage) ? `${flyMailMuteListCommand} ${requestedPage}` : flyMailMuteListCommand }]
            }
          ],
          footer: [back]
        })
      );
    };
    let response;

    try {
      // The friend inbox view omits mutes. The original home query returns the full list.
      response = await runRobotBusiness(
        e,
        'flymail.home',
        { scope: 'friend', page: '1' },
        data => {
          const { muteList } = parseRobotFlyMailHome(data, 'friend');

          if (muteList.some(item => item.uid <= 0)) {
            throw new Error('飞信屏蔽名单编号无效');
          }

          return muteList;
        },
        next,
        async reply => {
          await sendFailure(reply.text);
        }
      );
    } catch {
      await sendFailure();

      return;
    }
    if (response.handled) {
      return;
    }
    const entries = response.data.sort((a, b) => a.uid - b.uid);
    const total = Math.max(1, Math.ceil(entries.length / pageSize));
    const current = Math.min(requestedPage, total);
    const items = entries.slice((current - 1) * pageSize, current * pageSize).map(item => ({
      title: '道友',
      id: item.uid,
      lines: ['状态：已屏蔽'],
      actions: [{ label: '解除屏蔽', command: `/飞信解除 ${item.uid}` }]
    }));

    await message.send(
      listBubble({
        ...frame,
        items: items.length ? items : [{ lines: ['状态：当前没有屏蔽的道友。'] }],
        nav: total > 1 ? { current, total, count: entries.length, command: `${flyMailMuteListCommand} {page}` } : undefined,
        footer: [back]
      })
    );

    return;
  }
  if (!parsed) {
    return;
  }

  const label = flyMailLabels[parsed.scope];
  const pageCommand = `${flyMailViewCommand(parsed.scope, parsed.conversationId)} {page}`;
  const commandForPage = (page: number) => pageCommand.replace('{page}', String(page));
  const contentStart = () => {
    const md = Format.createMarkdown();

    for (const row of [SCOPE_TABS.slice(0, 3), SCOPE_TABS.slice(3)]) {
      row.forEach((tab, index) => {
        if (index > 0) {
          md.addText(' ');
        }
        md.addButton(markdownButtonLabel(tab.label, tab.scope === parsed.scope), { data: commandText(tab.command), autoEnter: false });
      });
      md.addNewline();
    }

    return md.addNewline().addText(label);
  };
  const back = (page: number) => parsed.conversationId
      ? { label: '返回会话列表', command: '/飞信' }
      : parsed.scope === 'friend' && page === 1
        ? { label: '返回我的资料', command: '/我的资料' }
        : { label: '返回飞信', command: '/飞信' };
  const sendFailure = async (reason = '飞信暂不可用，请稍后刷新。', locked = false) => {
    const md = contentStart().addNewline();

    md.addBlockquote(
      section({
        lines: [`状态：${reason}`],
        actions: locked ? [{ label: '我的境界', command: '/我的境界' }] : []
      })
    );
    await message.send(
      FormatGui({
        isPrivate,
        bid,
        content: md,
        footer: [[{ label: '重试', command: commandForPage(parsed.page) }], [back(parsed.page)]]
      })
    );
  };
  let response;

  try {
    response = await runRobotBusiness(
      e,
      'flymail.home',
      {
        scope: parsed.scope,
        page: String(parsed.page),
        ...(parsed.scope === 'friend'
          ? { view: parsed.conversationId ? 'messages' : 'conversations', ...(parsed.conversationId ? { conversationId: String(parsed.conversationId) } : {}) }
          : {})
      },
      data => (parsed.scope === 'friend' ? parseRobotFriendInbox(data, parsed.conversationId) : parseRobotFlyMailHome(data, parsed.scope)),
      next,
      async reply => {
        const locked = /^(?:需达到.+后开放|炼气.+及以上方可开启该功能)/.test(reply.text);
        const text = locked ? reply.text : HOME_FEEDBACK.has(reply.text) ? reply.text : '飞信暂不可用，请稍后刷新。';

        await sendFailure(text, locked);
      }
    );
  } catch {
    await sendFailure();

    return;
  }
  if (response.handled) {
    return;
  }
  const { data } = response;

  const md = contentStart();
  const inbox = 'view' in data ? data : undefined;
  const conversation = inbox?.conversation;

  if (conversation) {
    md.addNewline()
      .addText('会话：')
      .addBold(conversation.title ?? conversation.targetName)
      .addNewline();
  }
  addOptions(md, [
    {
      label: conversation ? '回复会话' : '写信',
      command: flyMailDraft(parsed.scope, conversation?.targetUid, conversation?.id),
      ...(conversation ? { autoEnter: false } : {})
    },
    ...(inbox?.view === 'conversations' ? [{ label: '屏蔽名单', command: flyMailMuteListCommand }] : [])
  ]);
  if (inbox?.view === 'conversations') {
    if (inbox.conversations.length === 0) {
      md.addText('状态：暂无会话');
    }
    for (const item of inbox.conversations) {
      md.addBlockquote(
        section({
          title: item.title ?? item.targetName,
          lines: [`时间：${flyMailTime(item.lastMessageAt)}`, item.previewReviewed ? item.preview : '正文暂不可展示。'],
          actions: [
            { label: '打开会话', command: `/飞信 会话 ${item.id}` },
            { label: '回复', command: flyMailDraft('friend', item.targetUid, item.id), autoEnter: false }
          ]
        })
      );
    }
  } else if (data.list.length === 0) {
    md.addText(conversation ? '状态：暂无消息记录' : '状态：暂无飞信');
  }
  data.list.forEach(item => {
    md.addBlockquote(conversation ? flyMailConversationQuote(item, e.uid) : flyMailQuote(item, e.uid));
  });

  void message.send(
    FormatGui({
      isPrivate,
      bid,
      content: md,
      nav:
        data.totalPage > 1
          ? {
              current: data.page,
              total: data.totalPage,
              count: data.total,
              command: pageCommand
            }
          : undefined,
      footer: [
        [{ label: '刷新', command: commandForPage(data.page) }],
        [back(data.page), ...(conversation ? [{ label: '返回通知列表', command: '/我的通知' }] : [])]
      ]
    })
  );
});
