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

  const frame = {
    isPrivate: e.isPrivate ?? false,
    bid,
    title: '一键签到',
    footer: [
      [
        { label: '签到商店', command: '/商店 签到' },
        { label: '今日待办', command: '/任务面板 待办' }
      ],
      [{ label: '返回签到概览', command: '/签到概览' }]
    ]
  };
  const unknown = '状态：结果待核对\n请查看签到概览核对今日记录，避免重复提交。';
  let settled = false;

  try {
    const loaded = await runRobotBusiness(e, 'checkin.hub', {}, parseCheckInHub, next, async reply => {
      const status = reply.text.includes('签到服务未初始化') ? '状态：暂不可签到' : unknown;

      await message.send(FormatGui({ ...frame, content: Format.createMarkdown().addText(status + '\n' + reply.text) }));
    });

    if (loaded.handled) {
      return;
    }
    const results = loaded.data.filter(item => item.name !== '活动签到');

    settled = results.some(item => item.status === 'done' || item.status === 'skip');

    const pending = results.filter(item => item.status === 'error');
    const done = results.filter(item => item.status === 'done').length;
    const repeated = results.filter(item => item.status === 'skip' && /已签到|已完成新人签到|已经签到过|已领取/.test(item.message.split('\n')[0])).length;
    const skipped = results.length - done - pending.length - repeated;

    if (!results.length) {
      md.addText(unknown);
    } else {
      let status = '暂无可签到项目';

      if (done === results.length) {
        status = '全部成功';
      } else if (done > 0) {
        status = '部分成功';
      } else if (pending.length) {
        status = '结果待核对';
      } else if (repeated > 0) {
        status = '已签到';
      }
      const counts = [`完成 ${done} 项`];

      if (repeated) {
        counts.push(`已签或已领 ${repeated} 项`);
      }
      if (skipped) {
        counts.push(`跳过 ${skipped} 项`);
      }
      if (pending.length) {
        counts.push(`待处理 ${pending.length} 项`);
      }
      md.addText(`状态：${status}`).addNewline().addText(counts.join(' · '));
      if (pending.length) {
        md.addNewline().addText('请先核对待处理项目，再决定是否重试。');
      }
    }
    md.addNewline();
    const linked = new Set<string>();

    for (const item of [...pending, ...results.filter(row => row.status !== 'error')]) {
      const buttons: Array<{ label: string; command: string }> = [];

      if (calendars[item.name]) {
        buttons.push({ label: item.name === '登仙台签到' ? '查看时段' : '查看' + calendars[item.name] + '日历', command: `/签到日历 ${calendars[item.name]}` });
      }
      if (item.name === '半月活动签到' || item.name === '时空活动签到') {
        const activity = item.name === '半月活动签到' ? '半月活动' : '时空活动';

        buttons.push({ label: activity, command: `/${activity}` });
      }
      if (item.name === '宗门签到' && !item.message.includes('未加入宗门')) {
        buttons.push({ label: '宗门日常', command: '/宗门日常' });
      }
      if (item.name === '回归签到') {
        buttons.push({ label: '查看回归签到', command: '/回归签到' });
      }
      const retryable = item.message.includes('本次未领取') || item.message === '加载失败' || item.message === '无法取得回归签到锁';

      if (item.status === 'error' && retryable && retryCommands[item.name]) {
        buttons.push({ label: `重试${item.name}`, command: retryCommands[item.name] });
      }
      md.addBlockquote(
        section({
          title: item.name,
          status: item.status === 'done' ? 'done' : item.status === 'skip' ? 'skip' : 'fail',
          lines: item.message.split('\n').map(line => line.replace(/^🎁 /u, '')),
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
    md.addText(unknown);
  }
  const sent = message.send(FormatGui({ ...frame, content: md }));

  if (settled) {
    await checkEncounterAfterPanel(e, 'checkin', message, sent);
  } else {
    void sent;
  }
});
