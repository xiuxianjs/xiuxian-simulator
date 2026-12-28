import { rewardTierLine } from '@src/response/presentation/format';
import { routine } from '@src/response/taskPanel/routine';
import { useMessage } from '@src/utils/useMessage';
import { parseBackendNewcomerLoginView } from '@src/api/bot/newcomer-login-queries';
import { runRobotBusiness } from '@src/response/robotBusiness';
import type { NewcomerLoginView } from '@src/api/schemas/newcomer-login-query';
import { selects } from '@src/response/config';
import { FormatGui } from '@src/utils/messageHelper';
import { section } from '@src/response/presentation/sections';
import { Format, logger, onResponse, useEvent } from 'alemonjs';

/** 新人狂欢入口仅解析页码，并渲染 Go 返回的七日展示投影。 */
export default onResponse(selects, async e => {
  const [message] = useMessage();
  const bid = e?.UserId;
  const isPrivate = e.isPrivate ?? false;
  const [, next] = useEvent();

  try {
    const text = e.MessageText.trim();
    const dayMatch = text.match(/(?:初入仙途|新人狂欢)\s+(\d+)/);
    const targetDay = dayMatch ? parseInt(dayMatch[1], 10) : 0;
    const loaded = await runRobotBusiness(e, 'newcomer-activity.overview', {}, parseBackendNewcomerLoginView, next, async reply => {
      await message.send(FormatGui({ isPrivate, bid, title: '', content: Format.createMarkdown().addText(reply.text) }));
    });

    if (loaded.handled) {
      return;
    }
    const view = loaded.data;
    const md = Format.createMarkdown();

    if (targetDay > 0) {
      renderDayDetail(targetDay, view, md);
    } else {
      renderOverview(view, md);
    }

    if (!view.claimAllCommand && view.detailDays.some(day => day.tasks.some(task => task.milestones.some(row => row.status === 'CLAIMABLE')))) {
      md.addNewline();
      md.addText('批领暂不可用，请查看对应天数的历练奖励。');
    }
    const footer = [...(view.claimAllCommand || view.signInCommand ? [routine] : [])];

    void message.send(
      FormatGui({
        isPrivate,
        bid,
        title: '初入仙途',
        ...(targetDay > 0 ? { header: [{ label: '返回', command: '/初入仙途' }] } : {}),
        content: md,
        footer
      })
    );
  } catch (error) {
    logger.error('查询新人狂欢状态失败:', error);
    const md = Format.createMarkdown();

    md.addText('查询失败，请稍后再试。');
    void message.send(FormatGui({ isPrivate, bid, title: '', content: md }));
  }
});

function renderOverview(view: NewcomerLoginView, md: ReturnType<typeof Format.createMarkdown>) {
  md.addText('陨星大陆，灵气复苏。凡人之躯踏上仙途，七重试炼，是为入道之基。');
  md.addNewline();
  md.addNewline();
  md.addBold(`修行第${view.currentDayIndex}天 / 共${view.eventDays}天`);
  md.addNewline();
  md.addText(`时间：${view.timeRange}`);
  md.addNewline();

  if (view.nextUnlockText) {
    md.addText(`解锁：${view.nextUnlockText}`);
    md.addNewline();
  }

  md.addNewline();

  for (const day of view.overviewDays) {
    if (day.status === 'LOCKED') {
      md.addText(`第${day.day}天 · ${day.theme} · 状态：尚未开启`);
      md.addNewline();
      continue;
    }

    const status = day.status === 'MISSED' ? 'fail' : day.status === 'CLAIMED' ? 'done' : 'none';
    const available = day.status === 'AVAILABLE' ? (view.signInCommand ? '待签到' : '签到暂不可用') : '';

    md.addBlockquote(
      section({
        title: day.theme,
        id: day.day,
        status,
        lines: [available, day.taskSummary].filter(Boolean),
        actions: day.command ? [{ label: '查看', command: day.command }] : []
      })
    );
    md.addNewline();
  }

  md.addNewline();
  md.addNewline();
  md.addText(view.totalText);
}

function renderDayDetail(day: number, view: NewcomerLoginView, md: ReturnType<typeof Format.createMarkdown>) {
  if (day < 1 || day > view.contentDays) {
    md.addText(`无效的天数，请输入 1-${view.contentDays}。`);

    return;
  }

  const detail = view.detailDays.find(value => value.day === day);

  if (!detail) {
    md.addText(`第${day}天配置不存在。`);

    return;
  }

  md.addBold(`第${day}天 - ${detail.theme}`);
  md.addNewline();
  if (detail.flavor) {
    md.addText(detail.flavor);
    md.addNewline();
  }

  if (detail.status === 'LOCKED') {
    md.addText('⏳ 此重试炼尚未开启，请静心等待。');

    return;
  }

  if (detail.configExists) {
    md.addText(`📦 修行所得：${detail.rewardText}`);
    const rewardIcon = detail.status === 'CLAIMED' ? '✅' : detail.status === 'MISSED' ? '❌' : '⏳';

    md.addText(` ${rewardIcon}${detail.rewardStatus}`);
  } else {
    md.addText('当日签到奖励暂未配置。');
  }
  md.addNewline();

  for (const task of detail.tasks) {
    md.addNewline();
    md.addBold(`📋 ${task.label}历练`);
    md.addNewline();
    md.addText(task.progressText);
    md.addNewline();
    md.addNewline();

    for (const milestone of task.milestones) {
      const status = milestone.status === 'CLAIMED' ? 'claimed' : milestone.status === 'CLAIMABLE' ? 'claimable' : 'locked';
      const [threshold, ...details] = milestone.text.split(' - ');
      const reward = details.join(' - ').replace(/灵晶×(\d+) \+ VIPexp\+(\d+)/, '灵晶 ×$1、VIP经验 +$2');

      md.addText(rewardTierLine(status, threshold, reward));
      if (status === 'claimable' && !view.claimAllCommand && /^\/新人任务领取 \d+$/.test(milestone.command ?? '')) {
        md.addText(` · 可手动发送 ${milestone.command}`);
      }
      md.addNewline();
    }
  }
}
