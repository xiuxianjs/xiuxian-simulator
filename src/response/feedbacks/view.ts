import { originSuffix } from '@src/response/detailOrigin';
import { formatGameTime } from '@src/utils/gameTime';
import type { parseBackendFeedbackDetail } from '@src/api/bot/queries';
import type { BubbleSection } from '@src/response/presentation';

export const submitFeedback = { label: '提交反馈', command: '/提交反馈' };
export const backToFeedback = { label: '返回我的反馈', command: '/我的反馈' };
export const backToMore = { label: '返回更多', command: '/更多' };

type Feedback = Pick<ReturnType<typeof parseBackendFeedbackDetail>, 'id' | 'content' | 'isReplied' | 'feedbackTime'>;

export function feedbackEntry(item: Feedback, detail = false, page = 1): BubbleSection {
  const preview = [...item.content];

  return {
    title: '反馈',
    id: item.id,
    lines: [
      `状态：${item.isReplied ? '已回复' : '未回复'}`,
      `提交时间：${formatGameTime(item.feedbackTime)}`,
      `内容：${detail || preview.length <= 20 ? item.content : preview.slice(0, 20).join('') + '...'}`
    ],
    actions: !detail ? [{ label: '查看详情', command: `/查看反馈 ${item.id}${originSuffix(page)}` }] : undefined
  };
}
