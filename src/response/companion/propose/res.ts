import { useMessage } from '@src/utils/useMessage';
import { runRobotBusiness } from '@src/response/robotBusiness';
import { parseCompanionProposalBubble } from '@src/api/bot/companion-propose-robot';
import { selects } from '@src/response/config';
import { buildBubble } from '@src/response/presentation';
import { onResponse, useEvent, useMention } from 'alemonjs';
import { proposalView, proposalInbox } from '../proposalView';
import { backToCompanion } from '../queryView';
export default onResponse(selects, async e => {
  const [message] = useMessage();
  const [mention] = useMention();

  const [, next] = useEvent();

  const text = e.MessageText?.trim() ?? '';
  const match = text.match(/^[!！/#＃]?结为道侣(\s+(.+))?$/);

  if (!match) {
    return next();
  }

  const args = (match?.[2]?.trim() ?? '').split(/\s+/).filter(Boolean);

  const first = args[0];
  const isPureNumber = !!first && /^\d+$/.test(first);
  const rawOathIndex = args.length >= 2 && /^\d+$/.test(args[1]) ? Number(args[1]) : undefined;
  const oathIndex = rawOathIndex === undefined ? undefined : Number.isSafeInteger(rawOathIndex) ? rawOathIndex : Number.MAX_SAFE_INTEGER;

  const isCommand = !!first && (oathIndex !== undefined || !isPureNumber || Number(first) > 100);
  const mentioned = isCommand && !isPureNumber ? await mention.findOne() : null;
  const page = args[0] && /^\d+$/.test(args[0]) ? parseInt(args[0], 10) || 1 : 1;
  const input = isCommand
    ? {
        mode: 'command',
        suggestTargets: true,
        target: first,
        targetBid: mentioned?.data?.UserId ?? undefined,
        oathIndex,
        fallbackPage: isPureNumber ? Number(first) || 1 : 1
      }
    : { mode: 'friends', page: String(page), pageOnly: true };
  const view = proposalView(e, 'companion.propose', '结为道侣');

  try {
    const response = await runRobotBusiness(e, 'companion.propose', input, parseCompanionProposalBubble, next, view.render, undefined, view.handleError);

    if (response.handled) {
      return;
    }
    if (response.data.mode === 'command') {
      const { command } = response.data;
      const { preflight, result } = command;

      if (command.code === 'COMPLETED') {
        if (!command.mutationError && result?.success) {
          await view.send(
            [
              {
                title: preflight.target?.name ?? '道友',
                id: preflight.target?.id,
                lines: [`状态：${result.message}。`, '说明：等待对方同意，申请有效期24小时。结缘成功时消耗所选誓约道具。'],
                actions: [
                  { label: '同意结缘（受邀方）', command: `/同意道侣 ${result.initiatorName}` },
                  { label: '拒绝结缘（受邀方）', command: `/拒绝道侣 ${result.initiatorName}` }
                ]
              }
            ],
            [[proposalInbox], [backToCompanion]]
          );
        } else {
          await view.pending();
        }

        return;
      }
      if (command.code !== 'SELECTION_REQUIRED' || !preflight.target || !preflight.oathItems.length) {
        await view.pending();

        return;
      }
      const target = preflight.target;

      await message.send(
        buildBubble({
          ...view.frame,
          title: '选择誓约道具',
          sections: [
            { title: target.name, id: target.id, lines: ['状态：请选择誓约道具。', '影响：发送申请后等待对方同意，结缘成功时消耗所选道具1件。'] },
            ...preflight.oathItems.map((item, index) => ({
              title: item.name,
              id: index + 1,
              lines: [`誓约类型：${item.oathType === 'advanced' ? '高级誓约' : '普通誓约'}`, `现有：${item.quantity} 件`, `说明：${item.desc}`],
              actions: [{ label: '选择并申请', command: `/结为道侣 ${target.id} ${index + 1}` }]
            }))
          ],
          footer: [[{ label: '返回结缘候选', command: '/结为道侣' }], [backToCompanion]]
        })
      );

      return;
    }
    const { friends, currentPage, totalPages, totalCount, oathItems } = response.data.preflight;
    const summary = {
      lines: [
        totalCount === 0 ? '状态：当前没有可结缘的好友。' : friends.length === 0 ? '状态：本页暂无候选好友。' : `状态：共 ${totalCount} 位候选好友。`,
        '条件：双方为好友、灵契值达到100，且持有誓约道具。',
        `誓约道具：${oathItems.length ? oathItems.map(item => `${item.name} ×${item.quantity}`).join('、') : '暂无'}`
      ],
      actions: totalCount === 0 ? [{ label: '结交好友', command: '/结交 ', autoEnter: false }] : []
    };

    await message.send(
      buildBubble({
        ...view.frame,
        sections: [
          summary,
          ...friends.map(friend => ({
            title: friend.friendName,
            id: friend.friendId,
            lines: [`境界：${friend.friendRealm}`, `灵契值：${friend.intimacy}（${friend.spiritBondLevel}）`],
            actions: [{ label: '结缘', command: `/结为道侣 ${friend.friendName}` }]
          }))
        ],
        nav:
          totalPages > 1 && currentPage >= 1 && currentPage <= totalPages
            ? { current: currentPage, total: totalPages, count: totalCount, command: '/结为道侣 {page}' }
            : undefined,
        footer: [[...(friends.length === 0 && totalCount > 0 ? [{ label: '返回第一页', command: '/结为道侣 1' }] : []), proposalInbox], [backToCompanion]]
      })
    );
  } catch {
    await view.pending(!isCommand);
  }
});
