import { loadFinalBusiness } from '@src/response/finalBusiness';
import { useEvent } from 'alemonjs';
import { parseMeridianView } from '@src/api/bot/meridian';
import { useMessage } from '@src/utils/useMessage';
/**
 * 经络查看指令处理器
 * 指令：/经络
 *
 * 查看 20 条经络的进度及加成效果
 */

import App from '@src/response-apps/meditation/meridian/app';
import { createBackendRequestContext } from '@src/api';
import { selects } from '@src/response/config';
import { buildBubble, type BubbleSection } from '@src/response/presentation';
import { onResponse } from 'alemonjs';

export default onResponse(selects, async e => {
  const [, next] = useEvent();
  const [message] = useMessage();
  const bid = e?.UserId;
  const isPrivate = e.isPrivate ?? false;

  const sendText = (text: string) => {
    void message.send(
      buildBubble({
        isPrivate,
        bid,
        title: '经络',
        status: 'fail',
        sections: [{ lines: [text] }]
      })
    );
  };

  const business = await loadFinalBusiness(e, next, 'meridians.view', {}, parseMeridianView);

  if (business.handled) {
    return;
  }
  const uid = e.uid as number;
  const result = await App({ load: business.load, uid, bid, request: createBackendRequestContext(e) });

  if (result.code === 'LOAD_FAILED') {
    sendText(result.data.message);

    return;
  }

  const { data } = result;

  if (!data.success) {
    sendText(data.message);

    return;
  }

  const config = data.config;
  const sections: BubbleSection[] = [];

  if (!data.allCompleted) {
    const lines = [
      `真气：${data.trueQi}`,
      `今日冲脉：${data.dailyPulseRemaining}次`,
      `基础 ${data.basePulseRemaining}/${config.DAILY_PULSE_MAX} · 额外 ${data.extraPulseRemaining}/${config.DAILY_EXTRA_PULSE_MAX}`
    ];

    if (data.extraPulseBalance !== undefined) {
      lines.push(`额外冲脉余额：${data.extraPulseBalance} 次`);
    }
    sections.push({ lines, actions: [{ label: '服丹', command: '服用 真灵丹 1' }] });
  }

  if (data.allCompleted) {
    sections.push({
      lines: ['状态：已开放经脉全部圆满', `累计完成：${data.completedCount}/${config.TOTAL_COUNT}`]
    });
  } else {
    const current = data.current!;
    const phase = data.phases.find(item => item.phase === current.phase);
    const lines = [
      `当前：${current.name}${current.category ? ` · ${current.category}` : ''} ${current.phaseIndex}/${phase?.totalCount}`,
      ...(current.description ? [`${current.phaseName}加成：${current.description}`] : []),
      `${data.progressBar} ${current.progress}/${current.requiredProgress}`,
      `消耗：${config.PULSE_QI_COST} 真气`,
      ...(!data.canPulse && data.pulseBlockedReason ? [data.pulseBlockedReason] : [])
    ];

    sections.push({
      lines,
      actions: data.showPulseButton ? [{ label: '冲脉', command: '/冲脉' }] : undefined
    });
    if (data.next) {
      sections.push({
        lines: [`下一脉：${data.next.name} · ${data.next.phaseName}`, ...(data.next.description ? [data.next.description] : [])]
      });
    }
    sections.push({
      lines: data.phases.map(item => {
        return `${item.unlocked ? (item.completed ? '已完成' : '进行中') : '🔒 未解锁'} 第${item.phase}期 ${item.name} ${item.completedCount}/${item.totalCount}`;
      })
    });
  }

  void message.send(
    buildBubble({
      isPrivate,
      bid,
      title: data.allCompleted ? '经络 · 圆满' : `经络 · 第${data.currentPhase}期 ${data.currentPhaseName}`,
      sections,
      footer: [{ label: '闭关', command: '/闭关' }]
    })
  );
});
