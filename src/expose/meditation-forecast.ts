import { Expose, ExposeError } from 'alemonjs';
import { authorizedEvent, currentPlayer } from './access';
import { requestBackend } from '../api/bot/client';
import { forecastFacts, forecastDungeon } from '../agent-play/meditation-forecast';
import { object, text } from './schema';

export const compareForecast = Expose.action<{ comparison?: string }, unknown>({
  description: '本人要求打坐推演时对照七天和三十天收益与风险。提到秘境编号时按每天八小时比较打坐和探索。',
  effect: 'read',
  inputSchema: object({ comparison: { type: 'string', enum: ['打坐'] } }, ['comparison']),
  outputSchema: object({ 条件: text, 七天: text, 三十天: text, 风险: text }),
  async handler(_, context): Promise<unknown> {
    const event = authorizedEvent(context);
    const input = event.MessageText?.trim() ?? '';

    if (
      event.name !== 'private.message.create' ||
      !event.IsPrivate ||
      event.IsBot ||
      !/(推演|模拟|对比|比较)/u.test(input) ||
      !/打坐/u.test(input) ||
      /(?:不|别|禁止|无需).{0,6}(?:推演|模拟|对比|比较|读取|查|打坐)/u.test(input)
    ) {
      throw new ExposeError('FORBIDDEN', '仅应本人私聊的明确打坐推演请求读取');
    }
    const dungeonId = forecastDungeon(input);

    if (dungeonId === null) { return { 条件: '请用“对比打坐和秘境#编号”指定一个秘境。', 七天: '未知', 三十天: '未知', 风险: '未读取角色或推演收益。' }; }
    const { bid, uid, request } = await currentPlayer(context);

    return forecastFacts(
      await requestBackend(bid, 'get_players_id_meditation_forecast', { path: { id: uid }, ...(dungeonId ? { query: { dungeonId } } : {}), ...request }),
      dungeonId
    );
  }
});
