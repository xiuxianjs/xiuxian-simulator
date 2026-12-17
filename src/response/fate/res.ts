import { onResponse, useEvent } from 'alemonjs';
import { parseFateReply } from '@src/api/bot/fate';
import { selects } from '@src/response/config';
import { sendMiddlewareReply } from '@src/response/middlewareReply';
import { runRobotBusiness } from '@src/response/robotBusiness';
import { internalCommandText } from '@src/utils/commandPrefix';
import { parseFateCommand } from '@src/utils/fateCommand';

export default onResponse(selects, async e => {
  const [, next] = useEvent();
  const command = internalCommandText(e.MessageText ?? '').trim();

  if (!/^\/?改命(?:\s|$)/u.test(command)) {
    return next();
  }
  const args = parseFateCommand(command.startsWith('/') ? command : '/' + command);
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
