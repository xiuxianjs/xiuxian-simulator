import { guildRedPacketSendArguments, parseRobotGuildRedPacketSend } from '@src/api/bot/guild-red-packet-send-robot-query';
import { selects } from '@src/response/config';
import { runPacket, list, mine, home } from '../redPacketView';
import { onResponse } from 'alemonjs';

const currencies = [
  { label: '贡献点', value: 'contribution' },
  { label: '灵晶', value: 'spirits_crystal' },
  { label: '灵石', value: 'spirit_stone' }
] as const;
const counts = [5, 10, 15, 20, 25, 30] as const;
const amounts = [100, 1000, 10000, 100000] as const;

export default onResponse(selects, e => {
  const args =
    (e.MessageText ?? '')
      .trim()
      .match(/^[!！/#＃]?发红包(?:\s+(.+))?$/)?.[1]
      ?.trim()
      .split(/\s+/)
      .filter(Boolean) ?? [];

  return runPacket(e, 'guild.red-packet-send', guildRedPacketSendArguments(args), parseRobotGuildRedPacketSend, data => {
    if (data.outcome === 'usage') {
      return {
        title: '发红包',
        sections: [
          {
            lines: [
              '用法：/发红包 货币 份数 每份金额',
              '货币：' + currencies.map(item => item.label).join(' / '),
              '份数：' + counts.join(' / '),
              '金额：' + amounts.join(' / ')
            ]
          },
          { lines: ['发送需消耗1个红包道具，并先持有“份数×每份金额”的全额。', '发送者随后自动领取1份。', '有效期3天，过期未领完的剩余余额可由发送者回收。'] },
          {
            title: '发送示例 · 点击即发放',
            lines: [],
            actions: [
              { label: '灵石 5份 100', command: '/发红包 灵石 5 100' },
              { label: '灵晶 10份 100', command: '/发红包 灵晶 10 100' },
              { label: '贡献点 15份 100', command: '/发红包 贡献点 15 100' }
            ]
          }
        ],
        footer: [[{ label: '核对个人资产', command: '/我的信息' }], [mine, list, home]]
      };
    }

    return {
      title: '发红包',
      sections: [{ title: '红包', id: data.receipt.packetId, lines: ['状态：发放成功', data.receipt.message, '有效期：3天，过期后可回收未领取的余额。'] }],
      footer: [mine, list, home]
    };
  });
});
