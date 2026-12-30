import { useMessage } from '@src/utils/useMessage';
import { runRobotBusiness } from '@src/response/robotBusiness';
import { competitionBetArguments, parseRobotCompetitionBet } from '@src/api/bot/competition-bets-robot-query';
import { selects } from '@src/response/config';
import { FormatGui } from '@src/utils/messageHelper';
import { Format, onResponse, useEvent } from 'alemonjs';

const BET_AMOUNTS = [1000, 5000, 10000, 50000, 100000] as const;

export const betHandler = (follow: boolean) => onResponse(selects, async e => {
    const [message] = useMessage();
    const [, next] = useEvent();
    const command = follow ? '追投宗门大比' : '押注宗门大比';
    const action = follow ? '追投' : '押注';
    const args = competitionBetArguments(e.MessageText ?? '', follow);
    const send = async (md: ReturnType<typeof Format.createMarkdown>, cancel = false) => {
      await message.send(
        FormatGui({
          isPrivate: e.isPrivate ?? false,
          bid: e.UserId,
          title: '宗门大比 · ' + action,
          content: md,
          footer: [[{ label: '查看押注记录', command: '/查看押注记录' }], [{ label: cancel ? '取消并返回' : '返回大比', command: '/宗门大比' }]]
        })
      );
    };
    const failure = async (text: string) => {
      const status = /超过上限/.test(text)
        ? '已达上限'
        : /不足/.test(text)
          ? '余额不足'
          : /重新预览|确认.*(?:失效|过期|无效|不属于)/.test(text)
            ? '确认失效'
            : /尚未押注|已经押注|不在|赔率|数量无效|没有可用/.test(text)
              ? '条件未达成'
              : '结果待核对';
      const md = Format.createMarkdown()
        .addText('状态：' + status)
        .addNewline()
        .addText(text);

      if (status === '结果待核对') {
        md.addNewline().addText('请查看押注记录核对结果，避免重复提交。');
      }
      await send(md);
    };

    try {
      const loaded = await runRobotBusiness(e, follow ? 'competition.follow-bet' : 'competition.bet', args, parseRobotCompetitionBet, next, reply => failure(reply.text)
      );

      if (loaded.handled) {
        return;
      }
      const result = loaded.data;
      const md = Format.createMarkdown();

      if (result.outcome === 'usage') {
        await send(md.addText('指令格式：/' + command + (follow ? '' : ' [宗门ID]') + ' [灵石数量]'));

        return;
      }
      const quote = result.quote;

      if (result.outcome === 'result') {
        md.addText('状态：' + action + '成功 · 待结算').addNewline();
      }

      if (quote) {
        md.addText(`对象：${quote.guildName} #${quote.guildId} · 赔率${quote.odds.toFixed(2)}`).addNewline();
        md.addText(`灵石余额：${result.outcome === 'result' ? result.balance : quote.balance}`).addNewline();
        md.addText(`单届上限：${quote.limit}灵石 · ${result.outcome === 'result' ? '本次前已押' : '已押'}${quote.total}`).addNewline();
        if (result.outcome !== 'result') {
          md.addText(`本次最多可押：${quote.available}灵石`).addNewline();
        }
      }
      if (result.outcome === 'choices') {
        const guildId = quote?.guildId ?? Number(e.MessageText.match(/押注宗门大比\s+(\d+)$/)?.[1]);

        md.addText(follow ? '请选择追投金额' : `请选择押注金额（宗门ID：${guildId}）`).addNewline();
        for (const amount of BET_AMOUNTS) {
          if (quote && amount > quote.available) {
            continue;
          }
          md.addButton('‹' + amount + '›', { data: '/' + command + (follow ? '' : ' ' + guildId) + ' ' + amount, autoEnter: false }).addText(' ');
        }
        if (quote?.available === 0) {
          md.addText('灵石余额不足，暂无可押金额。');
        } else if (quote && quote.available < 1000) {
          md.addText('可手动输入金额。');
        }
        await send(md, true);
      } else if (result.outcome === 'preview') {
        const confirm = '/' + command + ' 确认 ' + result.reference;

        if ([...confirm].length > 80) {
          return failure('确认编号无效');
        }
        md.addText(`本次${action}：${result.quote.amount}灵石`).addNewline().addText('确认后扣除灵石，60秒内有效。取消不扣款。').addNewline();
        md.addButton('‹确认' + action + '›', { data: confirm, autoEnter: false });
        await send(md, true);
      } else if (result.outcome === 'result') {
        md.addText(result.message);
        await send(md);
      }
    } catch (error) {
      await failure(error instanceof Error ? error.message : '结果待核对');
    }
  });

export default betHandler(false);
