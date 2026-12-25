import { guestStep } from '../onboarding/telemetry';
import { sendTeachingMessage } from '../onboarding/context';
import { trackFeatureAndResolveIdentity } from '../mwFeatureTrack';
import { invalidateEventCommandEntry } from '@src/api/bot/command-entry';
import { invalidateEventBackendRobotIdentity } from '@src/api/bot/identity';
import { parseBackendRegistration } from '@src/api/bot/registration';
import { newcomerArrivalAction, newcomerArrivalLines, newcomerArrivalTitle } from '@src/constants/newcomerGuide';
import { buildBubble } from '@src/response/presentation';
import { selects } from '@src/response/config';
import { sendMiddlewareReply } from '@src/response/middlewareReply';
import { runRobotBusiness } from '@src/response/robotBusiness';
import { FormatGui } from '@src/utils/messageHelper';
import { useMessage } from '@src/utils/useMessage';
import { Format, onResponse, useEvent } from 'alemonjs';
import { sendRegistrationNamePrompt } from './namePrompt';

export default onResponse(selects, async e => {
  const [message] = useMessage();
  const bid = e.UserId;
  const isPrivate = e.isPrivate ?? false;

  const [_, parentNext] = useEvent();

  const feedback = async (title: string, text: string): Promise<void> => {
    guestStep('registration', 'operation', 'refused');
    const md = Format.createMarkdown().addText(text);

    if (title) {
      md.addNewline();
    }
    await message.send(
      FormatGui({
        isPrivate,
        bid,
        title,
        content: md,
        ...(title ? { bar: [{ label: '重新输入道号', command: '/我是' }] } : {})
      })
    );
  };
  let result;

  try {
    const response = await runRobotBusiness(e, 'account.register', { region: e.GuildId ?? e.ChannelId ?? '' }, parseBackendRegistration, parentNext, reply => reply.buttons.length ? sendMiddlewareReply(e, reply, 'footer', true) : feedback(reply.title, reply.text)
    );

    if (response.handled) {
      return;
    }
    result = response.data;
  } catch {
    await feedback('', '创建存档失败，请稍后再试或联系运营。');

    return;
  }

  if (result.code === 'OK') {
    invalidateEventBackendRobotIdentity(e);
    invalidateEventCommandEntry(e);
  }

  if (result.code === 'EXISTING_USER') {
    // const md = Format.createMarkdown();

    // md.addText('可发送 /我 查看账号信息。');

    // md.addNewline();
    // await message.send(
    //   FormatGui({
    //     isPrivate,
    //     bid,
    //     title: '踏入仙途',
    //     content: md,
    //     footer: [
    //       { label: '我', command: '/我' },
    //       { label: '查看主线', command: '/查看主线' }
    //     ]
    //   })
    // );

    // 修改消息，变成 /我，交给后续的指令进行操作
    e.MessageText = '/我';

    parentNext();

    return;
  }

  if (result.code === 'NEED_NAME') {
    await sendRegistrationNamePrompt(e);

    return;
  }

  if (result.code === 'NEED_GENDER') {
    const name = result.data.playerName;
    const lines = [`道号：${name}`, '请选择女修或男修，选定后创建角色。'];

    guestStep('name', 'operation', 'accepted');
    await sendTeachingMessage(
      e,
      FormatGui({
        isPrivate,
        bid,
        title: '确认道号',
        content: Format.createMarkdown().addText(lines.join('\n')),
        keyboard: [
          [
            { label: '女修', command: `/我是 ${name} 女`, autoEnter: true },
            { label: '男修', command: `/我是 ${name} 男`, autoEnter: true }
          ],
          [{ label: '修改道号', command: '/我是 ', autoEnter: false }]
        ],
        bar: false
      }),
      ['确认道号', ...lines, `/我是 ${name} 女`, `/我是 ${name} 男`, '修改道号：/我是 新道号'],
      undefined,
      'gender'
    );

    return;
  }

  // The normal middleware already tracked registration if it returned an authenticated UID.
  const identity = e.uid ? undefined : trackFeatureAndResolveIdentity(e, true);

  guestStep('registration', 'operation', 'created');
  const lines = newcomerArrivalLines(result.data.playerName);

  await sendTeachingMessage(
    e,
    buildBubble({
      isPrivate,
      bid,
      title: newcomerArrivalTitle,
      sections: [{ lines }],
      bar: [newcomerArrivalAction]
    }),
    [newcomerArrivalTitle, ...lines, newcomerArrivalAction.command],
    undefined,
    'registration',
    identity
  );
});
