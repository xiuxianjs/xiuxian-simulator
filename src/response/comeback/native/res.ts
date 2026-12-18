import { useMessage } from '@src/utils/useMessage';
import { runRobotBusiness } from '@src/response/robotBusiness';
import { parseNativeComebackOverview } from '@src/api/bot/native-comeback';
import { selects } from '@src/response/config';
import { FormatGui } from '@src/utils/messageHelper';
import { Format, onResponse, useEvent } from 'alemonjs';

export default onResponse(selects, async e => {
  const [message] = useMessage();
  const bid = e?.UserId;
  const isPrivate = e.isPrivate ?? false;
  const md = Format.createMarkdown();
  const [, next] = useEvent();
  const renderFailure = async (text: string) => {
    const content = Format.createMarkdown();

    content.addText(text);
    await message.send(FormatGui({ isPrivate, bid, title: '回归活动', content, footer: [{ label: '我的信息', command: '/我的信息' }] }));
  };
  let data: ReturnType<typeof parseNativeComebackOverview>;

  try {
    const loaded = await runRobotBusiness(e, 'native-comeback.overview', {}, parseNativeComebackOverview, next, reply => renderFailure(reply.text));

    if (loaded.handled) {
      return;
    }
    data = loaded.data;
  } catch (error) {
    await renderFailure(error instanceof Error ? error.message : '加载本服回归活动失败');

    return;
  }

  if (!data.enabled) {
    md.addText('本服回归活动暂未开启。');
  } else if (!data.current) {
    md.addText('当前未触发本服回归活动。');
    md.addNewline();
    md.addText(`小回归：沉默${data.rules.smallSilentDays}天及以上`);
    md.addNewline();
    md.addText(`大回归：沉默${data.rules.largeSilentDays}天及以上`);
  } else {
    const current = data.current;

    md.addText(`${current.comebackTypeText} · 离开 ${current.silentDays} 天`);
    md.addNewline();
    if (current.commercialGift) {
      for (const line of current.commercialGift.split('\n')) {
        md.addText(line);
        md.addNewline();
      }
    }
    md.addText(`活动剩余 ${current.remainingText} · 修为 +${current.expBonusPercent}%`);
    if (current.signIn.days.length) {
      md.addNewline();
      md.addNewline();
      md.addText(`回归签到 · 今日第 ${current.signIn.currentDayIndex} 天`);
      current.signIn.days.forEach(day => {
        md.addNewline();
        md.addText(`第${day.dayIndex}天【${day.statusText}】${day.rewardsPreviewText}`);
      });
    }
  }

  const footer = [] as { label: string; command: string }[];

  if (data.current?.signIn.canClaimToday) {
    footer.push({ label: '领取签到奖励', command: '/领取回归奖励' });
  }

  if (isPrivate) {
    footer.push({ label: '我的优惠券', command: '/我的优惠券' });
  } else if (data.current?.commercialGift) {
    md.addNewline();
    md.addText('私聊发送 /我的优惠券 查看可用券。');
  }
  footer.push({ label: '我的信息', command: '/我的信息' });

  await message.send(
    FormatGui({
      isPrivate,
      bid,
      title: '回归活动',
      bar: false,
      content: md,
      footer
    })
  );
});
