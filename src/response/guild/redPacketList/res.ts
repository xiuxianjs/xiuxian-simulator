import { onResponse } from 'alemonjs';
import { selects } from '@src/response/config';
import { parseGuildRedPackets } from '@src/api/bot/guild-red-packets-queries';
import { formatGameTime } from '@src/utils/gameTime';
import { packetList, runPacket } from '../redPacketView';

export default onResponse(selects, e => runPacket(e, 'guild.red-packets', {}, parseGuildRedPackets, data => {
    const items = data.packets.map(p => ({
      title: p.claimStatus === '暂不可领取' ? '红包' : p.currencyName,
      id: p.id,
      lines: [
        '状态：' + (p.claimStatus ?? '请核对领取状态'),
        '发放人：' + (p.senderName?.trim() ? p.senderName : '未显示') + (p.senderId ? ' #' + p.senderId : ''),
        '每份：×' + p.perAmount + ' · 剩余份数：' + p.remaining + '/' + p.packetCount,
        ...(p.remainingAmount === undefined ? [] : ['剩余金额：' + p.remainingAmount + (p.claimStatus === '暂不可领取' ? '' : p.currencyName)]),
        ...(p.expiresAt ? ['到期：' + formatGameTime(p.expiresAt, 'MM-DD HH:mm'), '剩余时间：' + p.remainingTimeText] : [])
      ],
      actions: p.canClaim === false ? [] : [{ label: p.canClaim ? '领取' : '尝试领取', command: '/领红包 ' + p.id }]
    }));

    return packetList(e.MessageText ?? '', false, data.guildName, items);
  })
);
