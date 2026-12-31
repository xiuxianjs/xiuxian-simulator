import { lootboxRecoveryTips } from '@src/response/lootboxRecovery';
import { parseLootboxOpen, lootboxTreasureArgument } from '@src/api/bot/lootbox-open';
import { loadFinalBusiness } from '@src/response/finalBusiness';
import { useEvent } from 'alemonjs';
import { useMessage } from '@src/utils/useMessage';
/**
 * 开启礼盒指令处理器
 * 路由: /开启礼盒 {礼盒ID或名称} {数量?} {自选宝物ID?}
 *
 * 从玩家的 userLootboxes 中查找对应礼盒并开启
 */

import App from '@src/response-apps/lootbox/open/app';
import { createBackendRequestContext } from '@src/api/bot/context';
import { selects } from '@src/response/config';
import { buildBubble, type BubbleAction, type BubbleSection } from '@src/response/presentation';
import { onResponse } from 'alemonjs';

const myBoxes: BubbleAction = { label: '我的礼盒', command: '储物袋 礼盒', autoEnter: false };

const response = onResponse(selects, async e => {
  const [, next] = useEvent();
  const [message] = useMessage();
  const bid = e?.UserId;
  const isPrivate = e.isPrivate ?? false;
  const uid = e.uid as number;
  const rawText = e.MessageText || '';

  const parts = rawText
    .replace(/^(!|！|\/|#|＃)?开启礼盒\s*/, '')
    .trim()
    .split(/\s+/);
  const count = parts[1] === undefined ? undefined : Number(parts[1]);
  let treasureId: number | undefined;

  function adviceSections(tips: ReturnType<typeof lootboxRecoveryTips>): BubbleSection[] {
    return tips.map(tip => ({
      lines: [tip.description],
      actions: [{ label: tip.command.replace(/^\//, ''), command: tip.command }]
    }));
  }

  if (parts[1] !== undefined && !Number.isFinite(count)) {
    await message.send(
      buildBubble({
        isPrivate,
        bid,
        title: '开启礼盒',
        status: 'fail',
        sections: [
          { lines: ['开启数量无法解析，请核对数量后再操作'], actions: [myBoxes] },
          ...adviceSections(lootboxRecoveryTips('lootboxes.open', '数量无法解析'))
        ]
      })
    );

    return;
  }
  try {
    treasureId = lootboxTreasureArgument(parts);
  } catch (error) {
    await message.send(
      buildBubble({
        isPrivate,
        bid,
        title: '开启礼盒',
        status: 'fail',
        sections: [{ lines: [error instanceof Error ? error.message : '自选宝物参数无效'], actions: [myBoxes] }]
      })
    );

    return;
  }
  const business = await loadFinalBusiness(
    e,
    next,
    'lootboxes.open',
    { lootboxName: parts[0], openCount: Number.isFinite(count) ? count : undefined, ...(treasureId === undefined ? {} : { treasureId }) },
    parseLootboxOpen
  );

  if (business.handled) {
    return;
  }
  const result = await App({ load: business.load, bid, uid, messageText: rawText, request: createBackendRequestContext(e) });

  if (result.code === 'SELECT_TREASURE') {
    const batch = result.data.selection.kind === 'treasure' ? 1 : Math.min(10, Math.max(1, Math.trunc(count ?? 1)));
    const artifact = result.data.selection.kind === 'soul_artifact';
    const sections: BubbleSection[] = [
      {
        title: result.data.lootboxName,
        lines: artifact
          ? [`五选一，预览不消耗。发送所选指令后消耗${batch}个礼盒，获得${batch}件同名法器。`]
          : result.data.selection.kind !== 'treasure'
            ? [`选择同一种奖励，发送命令后消耗${batch}个礼盒。以下为本次合计。`]
            : ['自选一件完整宝物；已拥有的宝物也可选择。', '当前仅预览，尚未消耗宝盒。发送所选命令后消耗1个宝盒；不计入探索次数与保底。']
      }
    ];

    for (const choice of result.data.selection.choices) {
      sections.push({
        lines: [choice.quantity ? `${choice.name} ×${choice.quantity * batch}` : choice.name],
        actions: [
          { label: artifact ? `选${choice.name}` : '选择', command: `开启礼盒 ${result.data.lootboxId} ${batch} ${choice.treasureId}`, autoEnter: false }
        ]
      });
    }
    await message.send(
      buildBubble({
        isPrivate,
        bid,
        title: artifact ? '自选本命物' : '宝盒自选',
        sections,
        footer: [{ label: '返回礼盒', command: '/储物袋 礼盒', autoEnter: false }]
      })
    );

    return;
  }

  if (result.code === 'NO_INPUT') {
    void message.send(
      buildBubble({
        isPrivate,
        bid,
        title: '开启礼盒',
        sections: [{ lines: ['请选择要开启的礼盒'], actions: [myBoxes] }]
      })
    );

    return;
  }

  if (result.code === 'NOT_FOUND') {
    void message.send(
      buildBubble({
        isPrivate,
        bid,
        title: '开启礼盒',
        status: 'fail',
        sections: [{ lines: ['未找到匹配礼盒'], actions: [myBoxes] }]
      })
    );

    return;
  }

  if (result.code === 'NOT_OWNED') {
    void message.send(
      buildBubble({
        isPrivate,
        bid,
        title: '开启礼盒',
        status: 'fail',
        sections: [{ lines: [`你没有【${result.data.lootboxName}】`], actions: [myBoxes] }]
      })
    );

    return;
  }

  if (result.code === 'LOAD_FAILED') {
    void message.send(
      buildBubble({
        isPrivate,
        bid,
        title: '开启失败',
        status: 'fail',
        sections: [{ lines: [result.data.message], actions: [myBoxes] }, ...adviceSections(lootboxRecoveryTips('lootboxes.open', result.data.message))]
      })
    );

    return;
  }

  void message.send(
    buildBubble({
      isPrivate,
      bid,
      title: result.data.success ? '开启礼盒' : '开启失败',
      status: result.data.success ? 'done' : 'fail',
      sections: [{ lines: [result.data.message], actions: [myBoxes] }]
    })
  );
});

export default response;
