import { onResponse } from 'alemonjs';
import { selects } from '@src/response/config';
import { parseGuildRedPacketSettlement } from '@src/api/bot/guild-red-packet-mutations';
import { runPacket, mine, home } from '../redPacketView';

export default onResponse(selects, e => {
  const match = (e.MessageText ?? '').match(/^[!！/#＃]?回收红包\s+(\d+)\s*$/);
  const parsed = Number(match?.[1] ?? 0);
  const packetId = Number.isFinite(parsed) ? parsed : null;

  return runPacket(
    e,
    'guild.red-packet-recycle',
    { packetId },
    value => parseGuildRedPacketSettlement(value, '回收'),
    receipt => ({
      title: '回收红包',
      sections: [{ title: '红包', id: receipt.packetId, lines: ['状态：回收成功', receipt.message] }],
      footer: [mine, home]
    })
  );
});
