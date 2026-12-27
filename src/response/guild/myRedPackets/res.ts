import { useMessage } from '@src/utils/useMessage';
import { runRobotBusiness } from '@src/response/robotBusiness';
import { parseGuildMyRedPackets } from '@src/api/bot/guild-my-red-packets-queries';
import { selects } from '@src/response/config';
import { FormatGui } from '@src/utils/messageHelper';
import { section } from '@src/response/presentation/sections';
import { Format, onResponse, useEvent } from 'alemonjs';
/**
 * 我发的红包指令
 * 指令格式：/我发的红包 或 /我发的红包 页码
 *
 * 展示自己发出的红包列表：
 *   - 发放中的红包：显示领取进度和剩余时间
 *   - 已领完的红包：显示已领完
 *   - 已过期的红包：显示【已过期】，未回收的可点击回收
 *   - 已回收的红包：显示【已回收】
 */

export default onResponse(selects, async e => {
  const [message] = useMessage();
  const bid = e?.UserId;
  const isPrivate = e.isPrivate ?? false;
  const [, next] = useEvent();

  // 解析页码
  const msgText = (e.MessageText ?? '').trim();
  const pageMatch = msgText.match(/^[!！/#＃]?我发的红包(?:\s*(\d+))?$/);
  let page = pageMatch?.[1] ? parseInt(pageMatch[1], 10) : 1;

  if (!Number.isSafeInteger(page) || page < 1) {
    page = 1;
  }

  const back = { label: '返回宗门', command: '/我的宗门' };
  const refresh = { label: '刷新本页', command: `/我发的红包 ${page}` };
  const sendFailure = async (text: string) => {
    await message.send(FormatGui({ isPrivate, bid, title: '', content: Format.createMarkdown().addText(text), footer: [refresh, back] }));
  };
  const loaded = await runRobotBusiness(e, 'guild.my-red-packets', {}, parseGuildMyRedPackets, next, async reply => {
    await sendFailure(reply.text);
  }).catch(async () => {
    await sendFailure('红包列表暂时无法读取，请刷新本页。');

    return { handled: true as const };
  });

  if (loaded.handled) {
    return;
  }
  const guildName = loaded.data.guildName !== null && loaded.data.guildName !== '' ? loaded.data.guildName : '未知宗门';
  const allPackets = loaded.data.packets;

  const limit = 5;
  const offset = (page - 1) * limit;

  if (!allPackets || allPackets.length === 0) {
    const md = Format.createMarkdown();

    md.addText('你还没有发过红包。');

    await message.send(FormatGui({ isPrivate, bid, title: '', content: md, footer: [back] }));

    return;
  }

  const totalPages = Math.max(1, Math.ceil(allPackets.length / limit));

  if (page > totalPages) {
    const md = Format.createMarkdown();

    md.addBold(`【${guildName}】我发的红包`);
    md.addNewline();
    md.addText(`页码超出范围：总页数为 ${totalPages} 页`);

    await message.send(
      FormatGui({
        isPrivate,
        bid,
        title: '',
        content: md,
        footer: [{ label: '查看末页', command: `/我发的红包 ${totalPages}` }, back]
      })
    );

    return;
  }

  const pageList = allPackets.slice(offset, offset + limit);

  const md = Format.createMarkdown();

  for (const p of pageList) {
    const packetId = Number(p.id);

    md.addBlockquote(
      section({
        title: `${p.currencyName}红包`,
        id: packetId,
        lines: [`每份：×${Number(p.perAmount)} · 进度：${Number(p.claimedCount)}/${Number(p.packetCount)}份`, `状态：${p.statusText}`],
        actions: p.canRecycle ? [{ label: `回收 ${p.recycleAmount}${p.currencyName}`, command: `/回收红包 ${packetId}` }] : []
      })
    );
    md.addNewline();
  }

  const footer: Array<{ label: string; command: string }> = [
    { label: '发红包', command: '/发红包' },
    { label: '宗门红包', command: '/宗门红包' }
  ];

  void message.send(
    FormatGui({
      isPrivate,
      bid,
      title: `我发的红包 · ${guildName}`,
      content: md,
      footer,
      nav: totalPages > 1 ? { current: page, total: totalPages, count: allPackets.length, command: '/我发的红包 {page}' } : undefined
    })
  );
});
