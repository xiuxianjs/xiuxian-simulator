import { useMessage } from '@src/utils/useMessage';
import { parseBackendSecretRealmView } from '@src/api/bot/guild-secret-realm-war';
import { runRobotBusiness } from '@src/response/robotBusiness';
import { selects } from '@src/response/config';
import { home } from '../warView';
import { formatGameTime } from '@src/utils/gameTime';
import { FormatGui } from '@src/utils/messageHelper';
import { listBubble } from '@src/response/presentation/index';
import { Format, onResponse, useEvent } from 'alemonjs';
export default onResponse(selects, async e => {
  const text = (e.MessageText || '').trim();
  const m = text.match(/^[!！/#＃]?(?:灵脉攻防战|秘境攻防)查看(?:\s+(\d+)(?:\s+(\d+))?)?\s*$/);

  if (!m) {
    return;
  }
  const [message] = useMessage();
  const bid = e?.UserId;
  const realmNo = m[1] ? Number(m[1]) : null;
  const page = Math.max(1, Number(m[2] || 1));
  const [, next] = useEvent();
  const md = Format.createMarkdown();
  const sendFailure = (text: string) => message.send(
      FormatGui({
        isPrivate: e.isPrivate ?? false,
        bid,
        title: '灵脉攻防战 · 阵位',
        content: md.addText(text),
        footer: [{ label: '攻防列表', command: '/灵脉攻防战列表 1', autoEnter: false }, home]
      })
    );
  let loaded;

  try {
    loaded = await runRobotBusiness(
      e,
      'secret-realm.view',
      { realmNo: realmNo ? String(realmNo) : null, page: String(page) },
      parseBackendSecretRealmView,
      next,
      async reply => {
        await sendFailure(reply.text);
      }
    );
  } catch {
    await sendFailure('状态：加载失败，请重新查看阵位。');

    return;
  }
  if (loaded.handled) {
    return;
  }
  const items = (loaded.data.positions as Array<Record<string, unknown>>).map(item => {
    const owner =
      typeof item.occupiedUserName === 'string' && item.occupiedUserName.length > 0
        ? item.occupiedUserName
        : item.occupiedUserId
          ? '玩家 #' + item.occupiedUserId
          : `NPC#${item.npcId}`;

    return {
      title: `${item.positionNo}号位`,
      lines: [
        `积分：${item.positionPoints}分`,
        `占领：${owner}`,
        ...(item.occupiedGuildName ? ['守方宗门：' + item.occupiedGuildName] : []),
        ...(typeof item.frozenUntil === 'string' ? ['冻结至：' + formatGameTime(item.frozenUntil)] : [])
      ],
      actions: realmNo ? [{ label: '挑战', command: `/灵脉攻防战挑战 ${realmNo} ${item.positionNo}`, autoEnter: false }] : []
    };
  });

  void message.send(
    listBubble({
      isPrivate: e.isPrivate ?? false,
      bid,
      title: '灵脉攻防战 · 阵位',
      items:
        items.length > 0
          ? [{ plain: true, lines: ['灵脉 #' + realmNo + ' · 挑战玩家阵位消耗次数，挑战NPC不扣次数。'] }, ...items]
          : [{ lines: ['状态：本页暂无阵位'] }],
      nav: realmNo ? { current: page, hasNext: items.length === 5, command: `/灵脉攻防战查看 ${realmNo} {page}` } : undefined,
      footer: [
        ...(realmNo ? [{ autoEnter: false, label: '本战场排行', command: `/灵脉宗门榜 1 ${realmNo}` }] : []),
        { label: '攻防列表', command: '/灵脉攻防战列表 1', autoEnter: false },
        home
      ]
    })
  );
});
