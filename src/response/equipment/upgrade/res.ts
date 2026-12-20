import { onResponse, useEvent, logger } from 'alemonjs';
import { useMessage } from '@src/utils/useMessage';
import { selects } from '@src/response/config';
import { runRobotBusiness } from '@src/response/robotBusiness';
import { buildBubble, type BubbleInput } from '@src/response/presentation';
import { upgradeBubble, upgradeCommand, decodeUpgrade } from './view';

export default onResponse(selects, async e => {
  const [message] = useMessage();
  const [, next] = useEvent();
  const send = (input: BubbleInput) => message.send(buildBubble({ ...input, bid: e.UserId, isPrivate: e.isPrivate ?? false }));
  const req = upgradeCommand(e.MessageText);
  const back = { label: '返回装备升级', command: '/升级装备' };
  if (!req) {
    await send({
      title: '装备升级 · 用法',
      sections: [
        {
          lines: [
            '升一级：/升级装备 8127',
            '指定等级：/升级装备 8127 27',
            '单件升满：/升级装备 8127 满',
            '全身升级：/升级装备 全身',
            '提示：使用背包中的装备编号'
          ]
        }
      ],
      footer: [back]
    });
    return;
  }
  try {
    const result = await runRobotBusiness(e, 'equipment.upgrade', req, decodeUpgrade, next);
    if (!result.handled) await send(upgradeBubble(result.data));
  } catch (error) {
    logger.error('装备升级请求未确认', error);
    await send({
      title: '装备升级 · 未完成',
      status: 'warn',
      sections: [{ lines: [req.reference ? '状态：结果未确认，请核对原回执' : '状态：暂时无法查看升级预览'] }],
      footer: [...(req.reference ? [{ label: '核对结果', command: '/查询装备回执 ' + req.reference }] : []), back]
    });
  }
});
