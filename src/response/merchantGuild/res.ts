import { onResponse, useEvent } from 'alemonjs';
import { selects } from '@src/response/config';
import { buildBubble, type BubbleAction } from '@src/response/presentation';
import { runRobotBusiness } from '@src/response/robotBusiness';
import { isPrivateEvent } from '@src/utils/privateEvent';
import { useMessage } from '@src/utils/useMessage';

type Page = { title: string; lines: string[]; buttons: BubbleAction[] };
const ref = /^r1_[0-9a-z]+_mg_[0-9a-z]+_[0-9a-f]{24}$/;

function decode(value: unknown): Page {
  const page = value as Partial<Page> | null;

  if (
    !page ||
    typeof page.title !== 'string' ||
    !Array.isArray(page.lines) ||
    !page.lines.every(line => typeof line === 'string') ||
    !Array.isArray(page.buttons) ||
    !page.buttons.every(b => b && typeof b.label === 'string' && typeof b.command === 'string')
  ) {
    throw new Error('商会回执格式有误');
  }

  return page as Page;
}

export default onResponse(selects, async e => {
  const [, next] = useEvent();
  const [message] = useMessage();
  const [name, verb, reference, extra] = (e.MessageText ?? '')
    .trim()
    .replace(/^[!！/#＃]/, '')
    .split(/\s+/u);

  if (name !== '商会' && name !== '商铺') {
    return next();
  }
  const ctx = { bid: e.UserId, isPrivate: isPrivateEvent(e) };
  let action: string;

  if (!verb) {
    action = name === '商铺' ? 'shops' : 'home';
  } else if (name === '商会' && verb === '创办' && !reference) {
    action = 'create';
  } else if (name === '商会' && verb === '确认' && ref.test(reference ?? '') && !extra) {
    action = 'confirm';
  } else {
    await message.send(
      buildBubble({ ...ctx, title: '商会', sections: [{ lines: ['发送 /商会 查看经营入口。'] }], footer: [{ label: '返回商会', command: '/商会' }] })
    );

    return;
  }
  const args = action === 'confirm' ? { action, reference } : { action };
  const result = await runRobotBusiness(e, 'merchant.command', args, decode, next);

  if (result.handled) {
    return;
  }
  const { title, lines, buttons } = result.data;

  await message.send(
    buildBubble({
      ...ctx,
      title,
      sections: [{ lines, actions: buttons.filter(b => b.label !== '返回商会') }],
      footer: buttons.filter(b => b.label === '返回商会')
    })
  );
});
