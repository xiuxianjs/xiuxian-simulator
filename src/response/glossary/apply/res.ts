import { useMessage } from '@src/utils/useMessage';
import { parseRobotGlossaryApply, GLOSSARY_APPLY_REASON_MAX_LENGTH, parseApplyParams } from '@src/api/bot/glossary-actions-robot';
import { runRobotBusiness } from '@src/response/robotBusiness';
import { glossaryFeedbackMessage, glossaryPending, glossaryReceipt } from '../feedback';
import { selects } from '@src/response/config';
import { onResponse, useEvent } from 'alemonjs';

export default onResponse(selects, async e => {
  const [message] = useMessage();
  const [, next] = useEvent();
  const { reason } = parseApplyParams(e.MessageText ?? '');
  let loaded;

  try {
    loaded = await runRobotBusiness(e, 'glossary.apply', { reason }, parseRobotGlossaryApply, next, async reply => {
      await message.send(glossaryFeedbackMessage(e, reply));
    });
  } catch {
    await message.send(glossaryPending(e, '词典编辑权限', '申请'));

    return;
  }
  if (loaded.handled) { return; }
  await message.send(
    glossaryReceipt(e, '词典编辑权限', 'done', [
      '状态：词典编辑权限申请已提交。',
      '权限：等待运营审核，审核通过后即可录入词典。',
      `说明：申请理由最多${GLOSSARY_APPLY_REASON_MAX_LENGTH}字。`
    ])
  );
});
