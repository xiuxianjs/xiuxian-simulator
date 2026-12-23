import { formatGameTime } from '@src/utils/gameTime';
import { loadFinalBusiness } from '@src/response/finalBusiness';
import { buildBubble, type BubbleSection } from '@src/response/presentation';
import { useMessage } from '@src/utils/useMessage';
import type { BackendSeclusionStatus } from '@src/api/bot/seclusion-status';
import { executeBackendSeclusionCommand } from '@src/api/bot/seclusion-command';
import { selects } from '@src/response/config';
import { onResponse, useEvent } from 'alemonjs';

const progress = { label: '查看进度', command: '/探索秘境' };
const returnTrip = { label: '返程', command: '/返程' };
const viewDungeons = { label: '查看秘境', command: '/查看秘境' };

export default onResponse(selects, async e => {
  const [, next] = useEvent();
  const [message] = useMessage();
  const bid = e.UserId;
  const isPrivate = e.isPrivate ?? false;
  const send = (title: string, sections: BubbleSection[], footer?: Array<{ label: string; command: string }>) => {
    void message.send(buildBubble({ isPrivate, bid, title, sections, footer }));
  };
  const showStatus = (status: BackendSeclusionStatus) => {
    if (status.inSeclusion && status.record) {
      const record = status.record;

      send('探索秘境 · 进度', [
        {
          title: record.dungeonName,
          lines: [
            `状态：${record.isCompleted ? '探索完成' : '探索中'}`,
            `时长：${record.duration} 小时`,
            ...(!record.isCompleted
              ? [`已探索：${record.elapsedHours} 小时`, `剩余：约 ${record.remainingHours} 小时`, `可结算：${record.settleableHours} 小时`]
              : [])
          ],
          actions: status.canEnd ? [returnTrip] : []
        }
      ]);

      return;
    }
    send('探索秘境', [
      {
        lines: [`状态：${status.startAvailable ? '尚未出发' : (status.startReason ?? '当前无法探索秘境')}`],
        actions: [viewDungeons]
      }
    ]);
  };
  const text = (e.MessageText ?? '').trim();

  if (/探索秘境\s+(继续|确认)(?:\s|$)/u.test(text)) {
    const repeat = text.match(/探索秘境\s+继续\s+#([1-9]\d*)\s+([1-9]\d*)$/u);
    const confirmation = text.match(/探索秘境\s+确认\s+(r1_[0-9a-z]+_ec_[0-9a-z]+_[0-9a-f]{24})$/u);
    const dungeonId = Number(repeat?.[1]);
    const duration = Number(repeat?.[2]);
    const input = confirmation
      ? { confirmationRef: confirmation[1] }
      : repeat && Number.isSafeInteger(dungeonId) && Number.isSafeInteger(duration)
        ? { dungeonId, duration }
        : undefined;

    if (!input || [...text].length > 80) {
      send('探索秘境 · 未开始', [{ lines: ['继续探索参数无效，请从返程气泡重试。'] }], [viewDungeons]);

      return;
    }
    const business = await loadFinalBusiness(e, next, 'seclusion.command', { action: 'continue', ...input }, value => value);

    if (business.handled) {
      return;
    }
    const { result } = await executeBackendSeclusionCommand(bid, e.uid as number, 'continue', input, undefined, business.load);

    if (result.code === 'OK') {
      const { dungeon, record } = result.data;

      send('探索秘境 · 已出发', [
        {
          title: dungeon.name,
          id: dungeon.id,
          lines: [
            `时长：${record.duration} 小时`,
            `消耗：精力 ${record.spiritCost}`,
            ...(result.data.usedPills ? [`服用：精力丹 ×${result.data.usedPills}`] : []),
            ...(record.endTime ? [`预计返程：${formatGameTime(record.endTime)}`] : [])
          ],
          actions: [progress, returnTrip]
        }
      ]);

      return;
    }
    if (result.code === 'IN_SECLUSION') {
      showStatus(result.data.status);

      return;
    }
    if (result.code === 'SPIRIT_GAP') {
      const { plan, gap } = result.data;
      const command = gap.confirmationRef ? `/探索秘境 确认 ${gap.confirmationRef}` : '';
      const canConfirm = command && [...command].length <= 80;

      send(
        '探索秘境 · 需要先准备',
        [
          {
            title: plan.dungeonName,
            id: plan.dungeonId,
            lines: [
              `时长：${plan.duration} 小时`,
              '状态：需要补充精力',
              `需要：${gap.required} · 现有：${gap.available} · 还差：${gap.missing}`,
              canConfirm ? `费用：精力丹 ×${gap.pills}` : '说明：可等待精力恢复'
            ],
            actions: [canConfirm ? { label: '服用并继续', command } : { label: '去万宝楼', command: '/商店 万宝楼' }]
          }
        ],
        [viewDungeons]
      );

      return;
    }
    const plan = result.code === 'LOAD_FAILED' ? undefined : result.data.plan;

    send(
      '探索秘境 · 未开始',
      [
        {
          ...(plan?.dungeonName ? { title: plan.dungeonName, id: plan.dungeonId } : {}),
          lines: [
            ...(plan ? [`原探索时长：${plan.duration} 小时`] : []),
            `状态：${result.data.message}`,
            ...(plan?.availableDurations?.length ? [`可选时长：${plan.availableDurations.join('／')} 小时`] : [])
          ]
        }
      ],
      [viewDungeons, ...(result.code === 'CONTINUE_REALM' ? [{ label: '查看境界', command: '/我的境界' }] : [])]
    );

    return;
  }
  const startMatch = text.match(/探索秘境\s+(.+)\s+(\d+)$/);

  if (startMatch) {
    const dungeonName = startMatch[1].trim();
    const duration = Number(startMatch[2]);

    if (!dungeonName) {
      send('探索秘境 · 未开始', [{ lines: ['说明：请先选择秘境'] }], [{ label: '查看秘境', command: '/查看秘境' }]);

      return;
    }
    const business = await loadFinalBusiness(e, next, 'seclusion.command', { action: 'start', dungeonName, duration }, value => value);

    if (business.handled) {
      return;
    }
    const { result } = await executeBackendSeclusionCommand(bid, e.uid as number, 'start', { dungeonName, duration }, undefined, business.load);

    if (result.code !== 'OK') {
      send('探索秘境 · 未开始', [{ lines: [result.data.message] }], [progress]);

      return;
    }
    const { dungeon, record } = result.data;

    send('探索秘境 · 已出发', [
      {
        title: dungeon.name,
        lines: [`时长：${record.duration} 小时`, `消耗：精力 ${record.spiritCost}`, ...(record.endTime ? [`预计返程：${formatGameTime(record.endTime)}`] : [])],
        actions: [progress, returnTrip]
      }
    ]);

    return;
  }
  const selected = text.match(/探索秘境\s+(.+)$/)?.[1]?.trim();

  if (selected) {
    const business = await loadFinalBusiness(e, next, 'seclusion.command', { action: 'select', dungeonName: selected }, value => value);

    if (business.handled) {
      return;
    }
    const { result } = await executeBackendSeclusionCommand(bid, e.uid as number, 'select', { dungeonName: selected }, undefined, business.load);

    if (result.code === 'IN_SECLUSION') {
      send('探索秘境', [{ lines: ['状态：探索中'], actions: [progress, returnTrip] }]);

      return;
    }
    if (result.code !== 'OK') {
      const text = result.code === 'DUNGEON_NOT_FOUND' ? '未找到匹配秘境或境界不足' : result.data.message;

      send('探索秘境 · 未完成', [{ lines: [text] }]);

      return;
    }
    const { status, dungeon } = result.data;
    const sections: BubbleSection[] = dungeon.startOptions.map(option => {
      const title = `${option.duration} 小时`;
      const { preview } = option;

      if (!option.available) {
        return { title, lines: [`状态：${option.reason ?? '当前不可用'}`] };
      }

      return {
        title,
        ...(option.duration === status.recommendedDuration ? { suffix: '推荐' } : {}),
        lines: [
          `消耗：精力 ${option.spiritCost}`,
          `预计修为：${preview.experienceBreakdown?.totalExperience ?? preview.projectedCreditedExperience ?? preview.experience}`,
          `预计灵石：+${preview.spiritStone}`,
          '可能掉落：丹药、材料',
          ...(preview.experienceCapWarning ? ['提示：修为将满'] : [])
        ],
        actions: status.startAvailable ? [{ label: '出发', command: `/探索秘境 ${dungeon.name} ${option.duration}` }] : []
      };
    });

    if (!status.startAvailable) {
      sections.unshift({ lines: [status.startReason ?? '当前无法探索秘境'] });
    }
    send(`探索秘境 · ${dungeon.name}`, sections, [{ label: '返回秘境列表', command: '/查看秘境' }]);

    return;
  }
  const business = await loadFinalBusiness(e, next, 'seclusion.command', { action: 'view' }, value => value);

  if (business.handled) {
    return;
  }
  const { result } = await executeBackendSeclusionCommand(bid, e.uid as number, 'view', {}, undefined, business.load);

  if (result.code !== 'OK') {
    send('探索秘境 · 未完成', [{ lines: [result.data.message] }]);

    return;
  }
  showStatus(result.data);
});
