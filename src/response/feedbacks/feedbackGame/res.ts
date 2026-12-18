import { useMessage } from '@src/utils/useMessage';
import { parseCommand, parseRobotFeedbackCompose } from '@src/api/bot/feedback-robot';
import { runRobotBusiness } from '@src/response/robotBusiness';
import { selects } from '@src/response/config';
import { buildBubble, type BubbleAction, type BubbleStatus } from '@src/response/presentation';
import { isPrivateEvent } from '@src/utils/privateEvent';
import { getCommandBusinessErrorMessage } from '@src/utils/commandError';
import { SDKError } from '@src/api/core/error';
import { onResponse, useEvent } from 'alemonjs';
import { backToFeedback, backToMore } from '../view';

const requirements = ['要求：10–200 个字符，至少包含 5 个汉字或英文字母。', '审核：内容须通过审核。', '限制：当天提交且未回复的反馈最多 3 条。'];
const chooseCategory = { label: '选择分类', command: '/提交反馈' };
const backToCategory = { ...chooseCategory, label: '返回选分类' };
const viewFeedback = { label: '查看我的反馈', command: '/我的反馈' };
const editableReasons = new Set([
  '内容不能为空',
  '内容长度不能少于10个字符',
  '内容长度不能超过200个字符',
  '请输入有意义的内容，不能全是数字或特殊字符',
  '内容包含违规词汇，请修改后重试',
  '反馈内容未通过审核，请修改后重试'
]);
const inputFeedback = (id: number, label = '输入反馈'): BubbleAction => ({
  label,
  command: `/提交反馈 ${id} `,
  autoEnter: false
});

export default onResponse(selects, async e => {
  const [message] = useMessage();
  const [, next] = useEvent();
  const { categoryId, content } = parseCommand(e.MessageText ?? '');
  const mode = !categoryId ? (content ? 'choose' : 'menu') : content ? 'submit' : 'selected';
  const frame = { isPrivate: isPrivateEvent(e), bid: e.UserId, title: '提交反馈', bar: false as const };
  const receipt = (status: BubbleStatus, lines: string[], actions: BubbleAction[] = [], back = backToFeedback) => message.send(
      buildBubble({
        ...frame,
        status,
        sections: [{ lines, actions }],
        footer: [[back]]
      })
    );
  const unavailable = () => mode === 'submit'
      ? receipt('warn', ['状态：反馈提交结果待核对。', '说明：请查看我的反馈，确认记录后再决定是否重新提交。'], [viewFeedback], backToMore)
      : receipt('fail', ['状态：反馈分类加载失败，请稍后再试。'], [{ label: '重新加载', command: '/提交反馈' }]);
  const renderFailure = async (reason: string) => {
    if (reason === '分类编号不存在，请重新选择：') {
      await receipt('fail', ['状态：反馈提交未完成。', reason], [chooseCategory]);
    } else if (editableReasons.has(reason)) {
      const edit = categoryId !== null && Number.isSafeInteger(categoryId) && categoryId > 0 ? inputFeedback(categoryId, '重新输入反馈') : chooseCategory;

      await receipt('fail', ['状态：反馈校验失败。', `原因：${reason}`, requirements[0]], [edit]);
    } else if (/^您今日已有\d+条未回复的反馈，每日最多提交3条未回复的反馈，请等待管理员回复后再提交新的反馈。$/.test(reason)) {
      await receipt('warn', ['状态：今日未回复反馈已达上限。', reason], [viewFeedback], backToMore);
    } else if (reason === '反馈内容审核暂不可用，请稍后再试') {
      await receipt('fail', ['状态：反馈提交未完成。', `原因：${reason}。`], [chooseCategory]);
    } else {
      await unavailable();
    }
  };

  let loaded;

  try {
    loaded = await runRobotBusiness(
      e,
      'feedback.compose',
      { mode, categoryId, content: content ?? '' },
      value => {
        const data = parseRobotFeedbackCompose(value);

        if (mode === 'submit' ? !data.result : data.result !== null) {
          throw new Error('反馈操作响应不匹配');
        }

        return data;
      },
      next,
      async reply => {
        await renderFailure(reply.text);
      },
      undefined,
      async error => {
        const reason = getCommandBusinessErrorMessage(error);

        // The explicit review-unavailable response is a pre-write rejection.
        if (error instanceof SDKError && error.status === 503 && error.message === '反馈内容审核暂不可用，请稍后再试') {
          await renderFailure(error.message);
        } else {
          await renderFailure(reason ?? '');
        }

        return true;
      }
    );
  } catch {
    await unavailable();

    return;
  }
  if (loaded.handled) { return; }

  const { categories, result } = loaded.data;

  if (result) {
    await message.send(
      buildBubble({
        ...frame,
        status: 'done',
        sections: [
          {
            title: '反馈',
            id: result.feedbackId ?? undefined,
            lines: ['状态：反馈提交成功，等待管理员回复。'],
            actions: [{ label: '查看反馈', command: `/查看反馈 ${result.feedbackId}` }]
          }
        ],
        footer: [[backToFeedback]]
      })
    );

    return;
  }
  if (mode === 'selected') {
    const category = categories.find(item => item.id === categoryId);

    if (category) {
      await message.send(
        buildBubble({
          ...frame,
          sections: [
            {
              title: category.name,
              id: category.id,
              lines: ['状态：等待输入反馈内容。', ...requirements, '操作：点击输入反馈，填写内容后发送。'],
              actions: [inputFeedback(category.id)]
            }
          ],
          footer: [[backToCategory], [backToFeedback]]
        })
      );

      return;
    }
  }
  const status =
    mode === 'selected' ? '状态：暂时无法选择该分类，请重新选择。' : mode === 'choose' ? '状态：请先选择反馈分类，再输入内容。' : '状态：请选择反馈分类。';

  await message.send(
    buildBubble({
      ...frame,
      sections: [
        {
          lines: categories.length ? [status, ...requirements, '操作：选择分类后填写内容并发送。'] : ['状态：暂时没有可选分类，请稍后重新加载。'],
          actions: categories.length ? undefined : [{ label: '重新加载', command: '/提交反馈' }]
        },
        ...categories.map(category => ({
          title: category.name,
          id: category.id,
          lines: [],
          actions: [inputFeedback(category.id, '填写反馈')]
        }))
      ],
      footer: [[backToFeedback], [backToMore]]
    })
  );
});
