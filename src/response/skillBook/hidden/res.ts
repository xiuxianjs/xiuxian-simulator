import { withBusinessRecovery } from '@src/response/businessRecovery';
import { skillInventoryRecoveryTips } from '@src/response/skillInventoryRecovery';
import { adviceRenderer } from '@src/response/feedbackRenderer';
import { sendMiddlewareReply } from '@src/response/middlewareReply';
import { useMessage } from '@src/utils/useMessage';
import { EMPTY_STRING, FIRST_ARG_INDEX, MIN_PAGE } from '@src/constants/common';
import { parseRobotLearnedBooks } from '@src/api/bot/learned-books-queries';
import { runRobotBusiness } from '@src/response/robotBusiness';
import { selects } from '@src/response/config';
import { formatSkillBookListItem } from '@src/utils/skillBookHelper';
import { onResponse, useEvent } from 'alemonjs';
import { buildBubble } from '@src/response/presentation/bubble';

const response = onResponse(selects, async e => {
  const [message] = useMessage();
  const bid = e?.UserId;
  const isPrivate = e.isPrivate ?? e.name.startsWith('private.');
  const [, parentNext] = useEvent();

  const messageText = (e.MessageText || EMPTY_STRING).replace(/^(!|！|\/|#|＃)?我的隐藏功法\s*/, EMPTY_STRING).trim();
  const args = messageText ? messageText.split(/\s+/) : [];
  const failed = adviceRenderer(reply => {
    return sendMiddlewareReply(e, withBusinessRecovery('skill-books.hidden', { ...reply, title: reply.title || '我的隐藏功法' }), 'footer');
  });

  const response = await runRobotBusiness(e, 'skill-books.hidden', { page: args[FIRST_ARG_INDEX] ?? null }, parseRobotLearnedBooks, parentNext, failed).catch(
    async () => {
      await failed({ title: '', heading: '', text: '隐藏列表未获完整确认，请先核对当前显示状态与原反馈。', buttons: [], advice: [] });

      return { handled: true as const };
    }
  );

  if (response.handled) {
    return;
  }
  const result = { data: response.data.page };

  const { items, total, totalPages, currentPage } = result.data;
  const tipSections = (tips: ReturnType<typeof skillInventoryRecoveryTips>) => {
    return tips.map(tip => ({
      lines: [tip.description],
      actions: [{ label: tip.command.replace(/^\//, ''), command: tip.command }]
    }));
  };
  let sections: { lines: string[]; actions?: { label: string; command: string }[] }[];

  if (total === 0) {
    sections = [{ lines: ['暂无隐藏功法'] }, ...tipSections(skillInventoryRecoveryTips('skill-books.hidden', '暂无隐藏功法'))];
  } else if (items.length === 0) {
    sections = [
      { lines: ['❌ 页码超出范围', `共 ${total} 本隐藏功法 · ${totalPages} 页`] },
      ...tipSections(skillInventoryRecoveryTips('skill-books.hidden', '页码超出范围'))
    ];
  } else {
    sections = items.map(item => ({
      lines: formatSkillBookListItem(item, item.id).split('\n'),
      actions: [
        { label: '显示', command: `/显示功法 ${item.id}` },
        { label: '查看', command: `/查看功法 ${item.id}` }
      ]
    }));
  }

  const nav =
    total > 0 ? { current: items.length === 0 ? MIN_PAGE : currentPage, total: totalPages, count: total, command: '/我的隐藏功法 {page}' } : undefined;

  void message.send(
    buildBubble({
      isPrivate,
      bid,
      title: '我的隐藏功法',
      header: [{ label: '我的功法', command: '/我的功法' }],
      sections,
      nav
    })
  );
});

export default response;
