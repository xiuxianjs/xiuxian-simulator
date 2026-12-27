import { checkEncounterAfterPanel } from '@src/response/onlineEncounter/afterPanel';
import { useMessage } from '@src/utils/useMessage';
import { runRobotBusiness } from '@src/response/robotBusiness';
import { parseCheckInHub } from '@src/api/bot/checkin-robot-query';
import { selects } from '@src/response/config';
import { FormatGui } from '@src/utils/messageHelper';
import { section } from '@src/response/presentation/sections';
import { Format, onResponse, useEvent } from 'alemonjs';

export default onResponse(selects, async e => {
  const [message] = useMessage();
  const bid = e?.UserId;
  const [, next] = useEvent();
  const md = Format.createMarkdown();
  const retryCommands: Record<string, string> = {
    日常签到: '/日常签到',
    新人签到: '/新人签到',
    登仙台签到: '/登仙台签到',
    宗门签到: '/宗门签到',
    新人狂欢签到: '/新人狂欢签到',
    初入仙途签到: '/初入仙途签到',
    月卡签到: '/月卡签到',
    回归签到: '/领取回归奖励'
  };
  const calendars: Record<string, string> = {
    日常签到: '日常',
    新人签到: '新人',
    新人狂欢签到: '狂欢',
    初入仙途签到: '狂欢',
    登仙台签到: '时段'
  };

  let settled = false;

  try {
    const loaded = await runRobotBusiness(e, 'checkin.hub', {}, parseCheckInHub, next, async reply => {
      await message.send(
        FormatGui({
          isPrivate: e.isPrivate ?? false,
          bid,
          title: '签到',
          content: Format.createMarkdown().addText(reply.text),
          footer: [
            { label: '签到概览', command: '/签到概览' },
            { label: '签到商店', command: '/商店 签到' },
            { label: '今日待办', command: '/任务面板 待办' },
            { label: '主页', command: '/我' }
          ]
        })
      );
    });

    if (loaded.handled) {
      return;
    }
    const results = loaded.data.filter(item => item.name !== '活动签到');

    settled = results.some(item => item.status === 'done' || item.status === 'skip');

    const pending = results.filter(item => item.status === 'error');
    const done = results.filter(item => item.status === 'done').length;

    if (results.length === 0) {
      md.addText('未收到签到明细，请先查看签到概览核对。');
    } else {
      md.addText(`完成 ${done} 项 · 跳过 ${results.length - done - pending.length} 项 · 待处理 ${pending.length} 项`);
    }
    md.addNewline();
    const linked = new Set<string>();

    for (const item of [...pending, ...results.filter(row => row.status !== 'error')]) {
      const buttons: Array<{ label: string; command: string }> = [];

      if (calendars[item.name]) {
        buttons.push({ label: item.name === '登仙台签到' ? '时段' : '日历', command: `/签到日历 ${calendars[item.name]}` });
      }
      if (item.name === '半月活动签到' || item.name === '时空活动签到') {
        const activity = item.name === '半月活动签到' ? '半月活动' : '时空活动';

        buttons.push({ label: activity, command: `/${activity}` });
      }
      if (item.status === 'error' && retryCommands[item.name]) {
        buttons.push({ label: `重试${item.name}`, command: retryCommands[item.name] });
      }
      md.addBlockquote(
        section({
          title: item.name,
          status: item.status === 'done' ? 'done' : item.status === 'skip' ? 'skip' : 'fail',
          lines: [item.message],
          actions: buttons.filter(({ command }) => {
            if (linked.has(command)) {
              return false;
            }
            linked.add(command);

            return true;
          })
        })
      );
    }
  } catch {
    md.addText('签到结果暂未确认，请先查看签到概览核对。');
  }
  const sent = message.send(
    FormatGui({
      isPrivate: e.isPrivate ?? false,
      bid,
      title: '签到',
      content: md,
      footer: [
        [
          { label: '签到概览', command: '/签到概览' },
          { label: '签到商店', command: '/商店 签到' },
          { label: '今日待办', command: '/任务面板 待办' },
          { label: '主页', command: '/我' }
        ]
      ]
    })
  );

  if (settled) {
    await checkEncounterAfterPanel(e, 'checkin', message, sent);
  } else {
    void sent;
  }
});
