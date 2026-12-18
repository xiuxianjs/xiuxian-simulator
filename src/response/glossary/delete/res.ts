import { useMessage } from '@src/utils/useMessage';
import { parseRobotGlossaryDelete, parseDeleteParams } from '@src/api/bot/glossary-actions-robot';
import { runRobotBusiness } from '@src/response/robotBusiness';
import { glossaryFeedbackMessage, glossaryPending, glossaryReceipt } from '../feedback';
import { selects } from '@src/response/config';
import { onResponse, useEvent } from 'alemonjs';

export default onResponse(selects, async e => {
  const [message] = useMessage();
  const [, next] = useEvent();
  const keyword = parseDeleteParams(e.MessageText ?? '');
  let loaded;

  try {
    loaded = await runRobotBusiness(e, 'glossary.delete', { keyword }, parseRobotGlossaryDelete, next, async reply => {
      await message.send(glossaryFeedbackMessage(e, reply));
    });
  } catch {
    await message.send(glossaryPending(e, '删除词典', '删除'));

    return;
  }
  if (loaded.handled) { return; }
  await message.send(glossaryReceipt(e, '删除词典', 'done', ['状态：词条已删除。'], [{ label: '录入词典', command: '/录入词典' }]));
});
