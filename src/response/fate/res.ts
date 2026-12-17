import { onResponse, useEvent } from 'alemonjs';
import { parseFateReply } from '@src/api/bot/fate';
import { selects } from '@src/response/config';
import { sendMiddlewareReply } from '@src/response/middlewareReply';
import { runRobotBusiness } from '@src/response/robotBusiness';
import { internalCommandText } from '@src/utils/commandPrefix';

function parseCommand(command: string): Record<string, string> | undefined {
  if ([...command].length > 80) {
    return;
  }
  const action = /^\/改命 (确认|接受|保留) (r1_[a-z0-9]+_f[tr]_[a-z0-9]+_[0-9a-f]{24})$/u.exec(command);

  if (action) {
    return { mode: action[1] === '确认' ? 'confirm' : action[1] === '接受' ? 'accept' : 'keep', reference: action[2] };
  }
  const pick = /^\/改命 指定 (修行|生活|战斗)(?: ([XSZ]\d+))?$/u.exec(command);

  if (pick) {
    return pick[2] ? { mode: 'preview', category: pick[1], target: pick[2], source: 'panel' } : { mode: 'list', category: pick[1] };
  }
  const resume = /^\/改命 继续 (灵根|天赋)$/u.exec(command);

  if (resume) {
    return { mode: 'resume', category: resume[1] };
  }
  const view = /^\/改命 (概率 )?(灵根|修行|生活|战斗)( 背包)?$/u.exec(command);

  if (view) {
    return { mode: view[1] ? 'odds' : 'preview', category: view[2], source: view[3] ? 'bag' : 'panel' };
  }
}

export default onResponse(selects, async e => {
  const [, next] = useEvent();
  const command = internalCommandText(e.MessageText ?? '').trim();

  if (!/^\/?改命(?:\s|$)/u.test(command)) {
    return next();
  }
  const args = parseCommand(command.startsWith('/') ? command : '/' + command);
  const back = [
    { label: '返回灵根', command: '/灵根' },
    { label: '返回天赋', command: '/天赋' }
  ];

  if (!args) {
    await sendMiddlewareReply(e, { title: '改命', heading: '', text: '请从灵根或天赋面板查看当前结果。', buttons: back, advice: [] }, 'footer');

    return;
  }
  try {
    const result = await runRobotBusiness(e, 'fate.command', args, parseFateReply, next);

    if (!result.handled) {
      await sendMiddlewareReply(e, result.data, 'footer');
    }
  } catch {
    await sendMiddlewareReply(
      e,
      { title: '改命结果待核对', heading: '', text: '请返回面板查看待选结果，或重试原按钮核对回执。', buttons: back, advice: [] },
      'footer'
    );
  }
});
