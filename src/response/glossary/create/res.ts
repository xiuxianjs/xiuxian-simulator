import { useMessage } from '@src/utils/useMessage';
import { parseRobotGlossaryUpsert, parseCreateParams } from '@src/api/bot/glossary-actions-robot';
import { runRobotBusiness } from '@src/response/robotBusiness';
import { glossaryFeedbackMessage, glossaryPending, glossaryReceipt } from '../feedback';
import { glossaryCategory } from '../view';
import { selects } from '@src/response/config';
import { onResponse, useEvent } from 'alemonjs';

export default onResponse(selects, async e => {
  const [message] = useMessage();
  const [, next] = useEvent();
  const parsed = parseCreateParams(e.MessageText ?? '');
  const args = parsed.empty
    ? { mode: 'help', keyword: '', content: '' }
    : parsed.noContent
      ? { mode: 'invalid', keyword: parsed.keyword, content: '' }
      : { mode: 'write', keyword: parsed.keyword, content: parsed.content };
  let loaded;

  try {
    loaded = await runRobotBusiness(
      e,
      'glossary.upsert',
      args,
      value => {
        const data = parseRobotGlossaryUpsert(value);

        if (parsed.noContent || (parsed.empty ? data.mode !== 'help' : data.mode !== 'write')) { throw new Error('词典录入响应不完整'); }

        return data;
      },
      next,
      async reply => {
        await message.send(glossaryFeedbackMessage(e, reply));
      }
    );
  } catch {
    await message.send(
      parsed.empty || parsed.noContent
        ? glossaryReceipt(e, '录入词典', 'fail', ['状态：编辑权限或配额暂时无法读取。'], [{ label: '重新查看', command: '/录入词典' }])
        : glossaryPending(e, '录入词典', '录入')
    );

    return;
  }
  if (loaded.handled) { return; }
  if (loaded.data.mode === 'help') {
    const { quota, policy } = loaded.data.view;

    await message.send(
      glossaryReceipt(
        e,
        '录入词典',
        'none',
        [
          '权限：已获编辑权限',
          `今日已录入：${quota!.used}/${quota!.dailyLimit}`,
          '格式：/录入词典 词条名 内容',
          '也可指定分类：/录入词典 词条名 分类 内容',
          `可用分类：${policy!.categories.join('、')}`,
          `限制：词条名上限${policy!.keywordMaxLength}字，正文上限${policy!.contentMaxLength}字。`
        ],
        [glossaryCategory, { label: '录入词条', command: '/录入词典 ', autoEnter: false }]
      )
    );

    return;
  }
  const result = loaded.data.result;

  await message.send(
    glossaryReceipt(
      e,
      '录入词典',
      'done',
      [result.isNew ? '状态：词条创建成功。' : '状态：词条更新成功。', `分类：${result.category}`, `今日已录入：${result.used}/${result.dailyLimit}`],
      [{ label: '继续录入', command: '/录入词典', autoEnter: false }]
    )
  );
});
