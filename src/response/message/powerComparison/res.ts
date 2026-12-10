import { parseBattlePowerComparison } from '@src/api/bot/battle-power-comparison';
import PowerComparisonReport from '@src/img/views/PowerComparisonReport';
import { selects } from '@src/response/config';
import { errorBubble, listBubble } from '@src/response/presentation';
import { runRobotBusiness } from '@src/response/robotBusiness';
import { parseTargetSuggestions } from '@src/response/targetSuggestions';
import { isPrivateEvent } from '@src/utils/privateEvent';
import { resolveRobotTargetFromArg } from '@src/utils/targetUid';
import { useMessage } from '@src/utils/useMessage';
import { Format, logger, onResponse, ResultCode, useEvent, useMention } from 'alemonjs';
import { renderComponentIsHtmlToBuffer } from 'jsxp';

const back = { label: '返回我的资料', command: '/我的资料' };
const input = { label: '输入 UID', command: '/战力对比 ', autoEnter: false };
const choose = { label: '选择道友', command: '/战力对比' };
const reasons = {
  self: '你选中了自己的角色。选择另一位道友即可对比。',
  hidden: '这位道友已隐藏资料。可以换一位道友查看报告。',
  notFound: '未找到这位道友。请核对 UID 或重新选择。'
};

const response = onResponse(selects, async e => {
  const [message] = useMessage();
  const [mention] = useMention();
  const [, next] = useEvent();
  const bubble = { title: '战力对比', bid: e.UserId, isPrivate: isPrivateEvent(e) };

  try {
    const [, ...args] = (e.MessageText ?? '').trim().split(/\s+/u);
    const target = await resolveRobotTargetFromArg(args.join(' '), mention);
    const result = await runRobotBusiness(
      e,
      'profile.powerComparison',
      { target, suggestTargets: true },
      value => parseTargetSuggestions(value, parseBattlePowerComparison),
      next
    );

    if (result.handled) {
      return;
    }
    if (result.data.mode === 'suggestions') {
      await message.send(
        listBubble({
          ...bubble,
          items: [
            { lines: ['状态：选择一位道友，或输入 UID 直接出图。'] },
            ...result.data.ids.map(uid => ({
              title: '道友',
              id: uid,
              lines: [],
              actions: [{ label: '对比', command: `/战力对比 ${uid}` }]
            }))
          ],
          footer: [input, back]
        })
      );

      return;
    }

    const report = result.data.result;

    if (report.status !== 'ready') {
      await message.send(errorBubble({ ...bubble, reason: reasons[report.status], footer: [choose, back] }));

      return;
    }

    const image = await renderComponentIsHtmlToBuffer(PowerComparisonReport, { data: report }, { selector: '#root' });

    if (!Buffer.isBuffer(image)) {
      throw new Error('战力对比报告未生成');
    }
    const receipts = await message.send({ format: Format.create().addImage(image) });

    if (!receipts.some(receipt => receipt.code === ResultCode.Ok)) {
      throw new Error('战力对比报告未送达');
    }
  } catch (error) {
    logger.error(error);
    await message.send(errorBubble({ ...bubble, reason: '报告生成或发送失败，可以重新选择道友。', footer: [choose, back] }));
  }
});

export default response;
