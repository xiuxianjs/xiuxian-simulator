import { useMessage } from '@src/utils/useMessage';
import { runRobotBusiness } from '@src/response/robotBusiness';
import { parseRobotGuildImpeach } from '@src/api/bot/guild-leadership-end-robot-query';
import { selects } from '@src/response/config';
import { buildBubble, type BubbleSection } from '@src/response/presentation';
import { onResponse, useEvent } from 'alemonjs';

export default onResponse(selects, async e => {
  const [message] = useMessage();
  const [, next] = useEvent();
  const input = e.MessageText.trim()
    .replace(/^[!！/#＃]?弹劾宗主/, '')
    .trim();
  const reference = input.match(/^确认\s+(r1_[a-z0-9]+_gi_[a-z0-9]+_[a-f0-9]{24})$/)?.[1];
  const show = (sections: BubbleSection[], preview = false) => message.send(
      buildBubble({
        bid: e.UserId,
        isPrivate: e.isPrivate ?? false,
        title: '弹劾宗主',
        sections,
        footer: [{ label: preview ? '取消并返回宗门' : '返回宗门', command: '/我的宗门' }]
      })
    );
  const feedback = async (text: string) => {
    const expired = /确认.*(?:过期|失效|无效|不属于)|重新预览/.test(text);
    const denied = /未加入|未找到宗主|请假中|24小时内仍活跃|今日已有成员|不能弹劾自己/.test(text);
    const status = expired ? '确认失效' : denied ? '条件未达成' : '结果待核对';

    await show([{ lines: ['状态：' + status, text, ...(!expired && !denied ? ['请查看宗门资料核对宗主和弹劾进度。'] : [])] }]);
  };

  if (input && !reference) {
    return feedback('确认编号无效，请重新预览。');
  }
  try {
    const loaded = await runRobotBusiness(e, 'guild.impeach', reference ? { reference } : { preview: true }, parseRobotGuildImpeach, next, reply => feedback(reply.text)
    );

    if (loaded.handled) {
      return;
    }
    const result = loaded.data;

    if (result.outcome === 'preview') {
      if (reference) {
        return feedback('回执未确认');
      }
      await show(
        [
          {
            title: '宗主 · ' + result.name,
            lines: [
              '状态：待确认弹劾',
              '你的职位：' + result.role,
              result.hours === undefined ? '宗主暂无活跃记录' : '宗主已离线约' + result.hours + '小时',
              '宗主24小时内未活跃且未请假时，成员可弹劾。全宗每天限一次。',
              `累计${result.count}/${result.required}天 · 本次计1天`
            ]
          },
          {
            title: '达到门槛后',
            lines: [
              '副宗主优先，其次长老，再选其他成员。同级按累计贡献排序。',
              '有继任者时，原宗主降为弟子。无人继任则保留原职位。',
              '确认有效期60秒，取消不计次。'
            ],
            actions: [{ label: '确认弹劾', command: '/弹劾宗主 确认 ' + result.reference }]
          }
        ],
        true
      );

      return;
    }
    const status = result.outcome === 'leader_removed' ? '宗主已更换' : result.outcome === 'counted_no_successor' ? '已计次，暂无继任者' : '已计次，宗主未变';

    await show([{ lines: ['状态：' + status, result.message, ...(result.outcome === 'leader_removed' ? ['原宗主降为弟子，其他成员职位不变。'] : [])] }]);
  } catch (error) {
    await feedback(error instanceof Error ? error.message : '回执未确认');
  }
});
