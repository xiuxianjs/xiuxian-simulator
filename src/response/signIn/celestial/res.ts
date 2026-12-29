import { useMessage } from '@src/utils/useMessage';
import { runRobotBusiness } from '@src/response/robotBusiness';
import { parseRobotCelestialCheckIn } from '@src/api/bot/signin-robot-query';
import { selects } from '@src/response/config';
import { FormatGui, createQuoteMarkdown } from '@src/utils/messageHelper';
import { Format, onResponse, useEvent } from 'alemonjs';
export default onResponse(selects, async e => {
  const [message] = useMessage();
  const [, next] = useEvent();
  const render = async (status: string, lines: string[]) => {
    const content = Format.createMarkdown().addText(`状态：${status}`).addNewline();

    content.addBlockquote(createQuoteMarkdown(lines.filter(Boolean)));
    await message.send(
      FormatGui({
        isPrivate: e.isPrivate ?? false,
        bid: e.UserId,
        title: '登仙台签到',
        content,
        footer: [
          [
            { label: '查看时段', command: '/签到日历 时段' },
            { label: '今日待办', command: '/任务面板 待办' }
          ],
          [{ label: '返回签到概览', command: '/签到概览' }]
        ]
      })
    );
  };
  const feedback = async (text: string) => {
    const [first, ...details] = text.split('\n');

    if (first.startsWith('当前时段已签到') || first.startsWith('今日已签到')) {
      await render('已签到', [first, '本次未重复发奖', ...details]);
    } else if (first === '当前不在签到时段' || first === '当前没有可签到的登仙台时段' || first === '暂无登仙台时段配置') {
      await render(first, ['可查看各时段开放时间和今日签到记录。', ...details]);
    } else {
      await render('结果待核对', ['请查看时段核对今日签到记录，避免重复提交。', ...details]);
    }
  };

  try {
    const loaded = await runRobotBusiness(e, 'checkin.celestial', {}, parseRobotCelestialCheckIn, next, reply => feedback(reply.text));

    if (loaded.handled) {
      return;
    }
    const { message: receipt, ritualText } = loaded.data.data;
    const [, ...lines] = receipt.split('\n');

    await render('签到成功', [...lines.map(line => line.replace(/^🎁 /u, '')), ritualText]);
  } catch {
    await feedback('');
  }
});
