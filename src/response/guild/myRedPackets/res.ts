import { onResponse } from 'alemonjs';
import { selects } from '@src/response/config';
import { parseGuildMyRedPackets } from '@src/api/bot/guild-my-red-packets-queries';
import { formatGameTime } from '@src/utils/gameTime';
import { packetList, runPacket } from '../redPacketView';

export default onResponse(selects, e => runPacket(e, 'guild.my-red-packets', {}, parseGuildMyRedPackets, data => {
    const items = data.packets.map(p => ({
      title: p.currencyName + '红包',
      id: p.id,
      lines: [
        '状态：' + p.statusText,
        '每份：×' + p.perAmount + ' · 进度：' + p.claimedCount + '/' + p.packetCount + '份',
        ...(p.remainingAmount === undefined ? [] : ['剩余金额：' + p.remainingAmount + p.currencyName]),
        ...(p.expiresAt ? ['到期：' + formatGameTime(p.expiresAt, 'MM-DD HH:mm')] : []),
        ...(p.canRecycle ? ['可回收：' + p.recycleAmount + p.currencyName] : [])
      ],
      actions: p.canRecycle ? [{ label: '回收 ' + p.recycleAmount + p.currencyName, command: '/回收红包 ' + p.id }] : []
    }));

    return packetList(e.MessageText ?? '', true, data.guildName, items);
  })
);
