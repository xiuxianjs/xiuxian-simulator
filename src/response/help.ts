import { backToHelp, helpDirectory, helpRealmName, helpRealmStage, realmHelpBubble, realmHelpDirectory } from '@src/response/help-realm';
import { helpNextStep, helpTopic, parsePersonalHelp, personalHelpBubble } from '@src/response/help-personal';
import { selects } from '@src/response/config';
import { buildBubble, errorBubble } from '@src/response/presentation';
import { runRobotBusiness } from '@src/response/robotBusiness';
import { useMessage } from '@src/utils/useMessage';
import { onResponse, useEvent } from 'alemonjs';

export default onResponse(selects, async e => {
  const [message] = useMessage(undefined, 'navigation');
  const [, next] = useEvent();
  const context = { isPrivate: e.isPrivate ?? false, bid: e.UserId };
  const argument =
    e.MessageText.trim()
      .match(/修仙帮助(?:\s+(.*))?$/u)?.[1]
      ?.trim() ?? '';
  const realm = helpRealmName(argument);
  const directory = /^境界指引(?:\s+(\d+))?$/u.exec(argument);
  const topic = directory || /^\d+$/.test(argument) ? 'overview' : helpTopic(argument);
  let access;

  try {
    const result = await runRobotBusiness(e, 'navigation.help', { topic: realm || topic === 'unknown' ? 'overview' : topic }, parsePersonalHelp, next);

    if (result.handled) {
      return;
    }
    access = result.data;
  } catch {
    await message.send(errorBubble({ ...context, title: '修仙帮助', reason: '状态：帮助暂时无法打开，请稍后再试。', footer: [backToHelp] }));

    return;
  }

  if (directory) {
    const currentRealm = access.progress && helpRealmName(access.progress.realm);

    await message.send(realmHelpDirectory(context, Number(directory[1] ?? 1), currentRealm));

    return;
  }

  if (realm) {
    const progress = access.progress;
    const actualRealm = progress && helpRealmName(progress.realm);
    const ownRealm = actualRealm && (realm === actualRealm || realm === helpRealmStage(actualRealm));

    await message.send(
      realmHelpBubble(
        context,
        ownRealm ? actualRealm : realm,
        ownRealm && progress ? helpNextStep(progress) : undefined,
        ownRealm ? progress?.farm : undefined,
        !ownRealm || progress?.farmNeedsGuide === true
      )
    );

    return;
  }

  await message.send(
    access.registered
      ? personalHelpBubble(context, topic, access.progress)
      : buildBubble({
          ...context,
          title: '修仙帮助',
          bar: false,
          sections: [
            {
              title: '开始修仙',
              lines: ['状态：尚未踏入仙途。', '说明：创建角色后，可查看个人进度和下一步。'],
              actions: [{ label: '踏入仙途', command: '/踏入仙途' }]
            }
          ],
          footer: [helpDirectory]
        })
  );
});
