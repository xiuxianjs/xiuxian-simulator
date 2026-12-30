import { buildBubble } from '@src/response/presentation';
import { useMessage } from '@src/utils/useMessage';
import { adviceRenderer } from '@src/response/feedbackRenderer';
import { appendMiddlewareAdvice } from '@src/response/middlewareReply';
import { withBusinessRecovery } from '@src/response/businessRecovery';
import { getCommandBusinessErrorMessage } from '@src/utils/commandError';
import { runRobotBusiness } from '@src/response/robotBusiness';
import { parseRobotGuildCreate } from '@src/api/bot/guild-membership-robot-query';
import { selects } from '@src/response/config';
import { FormatGui } from '@src/utils/messageHelper';
import { Format, onResponse, useEvent } from 'alemonjs';

const directory = { label: '返回宗门列表', command: '/宗门列表' };
const home = { label: '查看我的宗门', command: '/我的宗门' };
const edit = { label: '填写宗门名称', command: '/创建宗门 ', autoEnter: false };

export default onResponse(selects, async e => {
  const [message] = useMessage();
  const [, next] = useEvent();
  const frame = { bid: e.UserId, isPrivate: e.isPrivate ?? false };
  const arg = e.MessageText?.trim()
    .match(/^[!！/#＃]?创建宗门\s+(.+?)$/)?.[1]
    ?.trim();
  const ref = arg?.match(/^确认\s+(r1_[a-z0-9]+_gc_[a-z0-9]+_[a-f0-9]{24})$/)?.[1];
  const feedback = adviceRenderer(async reply => {
    const text = reply.text;
    const expired = /确认.*(?:过期|失效|无效)|重新预览/.test(text);
    const refused = /宗门名称(?:需为|只能包含|已存在|包含不适当|暂时无法核对)|已加入宗门|创建宗门需要|境界|配置不存在|未通过审核|审核拒绝/.test(text);
    const uncertain = !expired && !refused;
    const status = expired ? '确认已失效' : uncertain ? '结果待核对' : '未能创建';
    const content = Format.createMarkdown()
      .addText('状态：' + status)
      .addNewline()
      .addText(text);

    appendMiddlewareAdvice(content, reply.advice);
    if (uncertain) {
      content.addNewline().addText('请查看我的宗门核对结果，避免重复提交。');
    }
    const actions = uncertain || text.includes('已加入宗门') ? [home] : expired ? [edit] : [];

    await message.send(FormatGui({ ...frame, title: '创建宗门 · 未完成', content, footer: [actions, [directory]] }));
  });
  const fail = (text: string) => feedback(withBusinessRecovery('guild.create', { title: '', heading: '', text, buttons: [], advice: [] }));

  if (arg && /^确认\s/.test(arg) && !ref) {
    return fail('确认编号无效，请重新输入宗门名称。');
  }
  try {
    const loaded = await runRobotBusiness(
      e,
      'guild.create',
      ref ? { reference: ref } : { previewName: arg ?? null },
      parseRobotGuildCreate,
      next,
      feedback,
      undefined,
      async error => {
        const reason = getCommandBusinessErrorMessage(error);

        if (!reason) {
          return false;
        }
        await fail(reason);

        return true;
      }
    );

    if (loaded.handled) {
      return;
    }
    const result = loaded.data;

    if (result.outcome === 'usage') {
      if (ref) {
        return fail('创建结果待核对');
      }
      await message.send(
        buildBubble({
          ...frame,
          title: '创建宗门',
          sections: [
            {
              lines: [
                '状态：请输入宗门名称',
                '宗门名称限制2-6个字，只能包含中文、英文和数字。',
                '名称需通过内容审核，且不能与已有宗门重名。',
                '创建宗门需要消耗100灵石，创建后成为宗主。',
                '用法：/创建宗门 宗门名'
              ]
            }
          ],
          footer: [[edit], [directory]]
        })
      );

      return;
    }
    if (result.outcome === 'preview') {
      if (ref) {
        return fail('创建结果待核对');
      }
      if (result.name !== arg) {
        return fail('宗门名称已变化，请重新预览。');
      }
      await message.send(
        buildBubble({
          ...frame,
          title: '创建宗门 · 确认',
          sections: [
            {
              title: result.name,
              lines: [
                '状态：待确认创建',
                '消耗：' + result.cost + ' 灵石',
                ...(result.balance === undefined ? [] : ['现有：' + result.balance + ' 灵石']),
                '创建后你将成为宗主。',
                '确认有效期60秒，取消不扣灵石。'
              ],
              actions: [{ label: '确认创建', command: '/创建宗门 确认 ' + result.reference }]
            }
          ],
          footer: [{ label: '取消并返回', command: directory.command }]
        })
      );

      return;
    }
    await message.send(
      buildBubble({
        ...frame,
        title: '创建宗门',
        sections: [{ title: result.data.name, id: result.data.guildId, lines: ['状态：创建成功', '身份：宗主', '可招收成员、提升宗门等级和建设宗门设施。'] }],
        footer: [[{ label: '设置宗门公告', command: '/设置宗门公告' }], [home]]
      })
    );
  } catch (error) {
    await fail(error instanceof Error ? error.message : '创建结果待核对');
  }
});
