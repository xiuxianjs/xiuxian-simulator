import { Format, onResponse, useEvent } from 'alemonjs';
import { parseSparResult } from '@src/api/bot/spar';
import { selects } from '@src/response/config';
import { runRobotBusiness } from '@src/response/robotBusiness';
import { BattleFormatGui } from '@src/utils/battleMemoryMessage';
import { FormatGui } from '@src/utils/messageHelper';
import { useMessage } from '@src/utils/useMessage';

export default onResponse(selects, async event => {
  const [, next] = useEvent();
  const [message] = useMessage();
  const match = /^[/!！#＃]?比试接受\s+(r1_[0-9a-z]+_si_[0-9a-z]+_[0-9a-f]{24})$/.exec(event.MessageText.trim());
  const target = { isPrivate: event.isPrivate ?? false, bid: event.UserId };

  if (!match) {
    await message.send(
      FormatGui({ ...target, title: '比试邀请', content: Format.createMarkdown().addText('请使用原邀请上的「接受比试」。'), footer: [{ label: '返回', command: '/比试' }] })
    );

    return;
  }

  const result = await runRobotBusiness(event, 'pvp.spar-accept', { reference: match[1] }, parseSparResult, next);

  if (result.handled) {
    return;
  }

  const receipt = result.data;
  const { sideA, sideB } = receipt.battleView.finalState;
  const winner = (receipt.winner === 'A' ? sideA : sideB)[0]?.name;
  const content = Format.createMarkdown()
    .addText(`${sideA.map(unit => unit.name).join('、')} 对阵 ${sideB.map(unit => unit.name).join('、')}`)
    .addNewline()
    .addText(`胜方 ${winner ?? '未知'} · ${receipt.battleView.totalRounds} 回合`)
    .addNewline()
    .addText(`发起方消耗 ${receipt.qiCost} 元力，获得 ${receipt.experience} 修为。`);

  await message.send(
    await BattleFormatGui(
      { ...target, title: '比试结束', content, footer: [{ label: '文字记录', command: `/查看战斗过程 ${receipt.battleLogId}` }, { label: '返回', command: '/比试' }] },
      [{ id: receipt.battleLogId }]
    )
  );
});
