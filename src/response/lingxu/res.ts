import { Format, onResponse, ResultCode, useEvent, useMedia, type ActionContext } from 'alemonjs';
import { createBackendRequestContext } from '@src/api/bot/context';
import { selects } from '@src/response/config';
import { buildBubble, errorBubble, type BubbleAction } from '@src/response/presentation';
import { runRobotBusiness } from '@src/response/robotBusiness';
import { internalCommandText } from '@src/utils/commandPrefix';
import { isPrivateEvent } from '@src/utils/privateEvent';
import { useMessage } from '@src/utils/useMessage';

const commandRoot = '/灵墟洞天';
const commandPrefix = commandRoot + ' ';
const maxActionLength = 80 - [...commandPrefix].length;
const home = { label: '返回洞天', command: commandRoot, autoEnter: false };
const plain = (value: unknown): value is string => typeof value === 'string' && value.length > 0 && !/[\p{Cc}<>[\]@]/u.test(value);

type NearbyTarget = {
  number: number;
  kind: string;
  name: string;
  x: number;
  y: number;
  distance: number;
  direction: string;
  label: string;
  command: string;
};

function nearbyRow(item: NearbyTarget, mapScreen: boolean) {
  const coordinate = (value: number) => Number.isInteger(value) && value >= 0 && value <= 896;
  const validCategory = /^(怪物|灵兽|玩家|NPC|资源|事件|地标|路标|足迹|眺望)$/u.test(item.kind);
  const validPlace = coordinate(item.x) && coordinate(item.y) && /^(东北|东南|西北|西南|东|南|西|北|同格)$/u.test(item.direction);
  const validAction = /^(?:目标 \d+ \d+|寻人 \d+ \d+ \d+ \d+|追踪 \d+ \d+ \d+)$/.test(item.command);

  if (!validCategory || !validPlace || !validAction || !Number.isInteger(item.number) || item.number < 1 || item.number > 5 ||
      !coordinate(item.distance) || !plain(item.name) || !['查看', '前往'].includes(item.label) || item.command.length > maxActionLength) {
    throw new Error('附近目标已失效');
  }
  const name = item.kind === '玩家' && !/^[\p{Script=Han}A-Za-z0-9]{1,12}$/u.test(item.name) ? '道友' : item.name;
  const where = item.distance === 0 ? '同格' : item.direction + ' ' + item.distance + '格';

  return {
    line: mapScreen ? '①②③④⑤'[item.number - 1] + '【' + item.kind + '】' + name + '(' + item.x + ',' + item.y + ')　' : item.number + '【' + item.kind + '】' + name + '  ' + where + ' (' + item.x + ',' + item.y + ')',
    sameCell: item.distance === 0,
    action: { label: mapScreen ? '前往' : item.label, command: commandPrefix + item.command, autoEnter: false }
  };
}

function decode(payload: unknown) {
  const data = payload as { mapScreen?: unknown; title?: unknown; lines?: unknown; buttons?: unknown; targets?: unknown; image?: unknown };

  if (!plain(data?.title) || !Array.isArray(data.lines) || !data.lines.every(plain) || !Array.isArray(data.buttons) || data.buttons.length > 9) {
    throw new Error('洞天画面暂不可用');
  }
  const buttons: BubbleAction[] = data.buttons.map(item => {
    const button = item as { label?: unknown; command?: unknown };

    if (!plain(button?.label) || typeof button.command !== 'string' || !/^[\p{Script=Han}0-9a-z_ ]+$/u.test(button.command) || [...button.command].length > maxActionLength) {
      throw new Error('洞天入口已失效');
    }

    return { label: button.label, command: commandPrefix + button.command, autoEnter: false };
  });

  if (data.targets !== undefined && (!Array.isArray(data.targets) || data.targets.length > 5)) {
    throw new Error('附近目标已变化');
  }
  const mapScreen = data.mapScreen === true || data.title.startsWith('当前地图 · ');
  const nearby = (data.targets ?? []).map(item => nearbyRow(item, mapScreen));
  const image = typeof data.image === 'string' && data.image.length < 180000 && data.image.startsWith('iVBORw0KGgo') ? Buffer.from(data.image, 'base64') : null;

  return { mapScreen, title: data.title, lines: data.lines, buttons, nearby, image };
}

async function inlineMap(event: ActionContext, png: Buffer) {
  if (event.Platform !== 'qq-bot') return;
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const [media] = useMedia(event);
    const result = await Promise.race([
      media.upload({ type: 'image', usage: 'markdown', data: png.toString('base64'), name: 'lingxu.png' }),
      new Promise<undefined>(resolve => { timer = setTimeout(() => resolve(undefined), 2500); })
    ]);
    const url = result?.data?.reference;
    if (result?.code === ResultCode.Ok && url?.startsWith('qqbot-media://image/v1/')) {
      return { url, width: 360, height: 360 };
    }
  } catch {
    return;
  } finally {
    clearTimeout(timer);
  }
}

export default onResponse(selects, async event => {
  const [, next] = useEvent();
  const match = /^\/?灵墟洞天(?:\s+(.+))?$/u.exec(internalCommandText(event.MessageText ?? '').trim());

  if (!match) {
    next();

    return;
  }
  const [message] = useMessage();
  const target = { bid: event.UserId, isPrivate: isPrivateEvent(event) };
  const command = match[1]?.trim() ?? '';
  const recover = async () => {
    await message.send(errorBubble({
      ...target,
      title: '灵墟洞天 · 请核对',
      reason: '说明：暂时没有收到结果。若刚才确认过行动，请先看行记，不要重复操作。',
      actions: [{ label: '查看行记', command: commandPrefix + '行记', autoEnter: false }],
      footer: [home]
    }));
  };

  if ([...command].length > maxActionLength) {
    await message.send(errorBubble({ ...target, title: '灵墟洞天', reason: '说明：指令太长。点返回洞天，用按钮选地点或行动。', footer: [home] }));

    return;
  }
  try {
    const result = await runRobotBusiness(event, 'lingxu.command', { command }, decode, next, undefined,
      createBackendRequestContext(event, 'lingxu.command'), async () => {
        await recover();

        return true;
      });

    if (result.handled) {
      return;
    }
    const { mapScreen, title, lines, buttons, nearby, image } = result.data;
    const inline = mapScreen && image ? await inlineMap(event, image) : undefined;
    let sentImage = false;

    if (image && !inline) {
      try {
        const receipts = await message.send({ format: Format.create().addImage(image) });

        sentImage = receipts.length > 0 && receipts.every(receipt => receipt.code === ResultCode.Ok);
      } catch {
        sentImage = false;
      }
    }
    const summary = sentImage || inline ? lines : lines.filter(line => !line.includes('金星是你'));
    const sections = [{ lines: summary }, ...nearby.map(row => ({ lines: [row.line], lineActions: [[row.action]] }))];
    if (mapScreen) {
      const key = (label: string, action: string) => ({ label, command: commandPrefix + action, autoEnter: false });
      const direction = (label: string) => key(label, '移动 ' + label);
      const hasAction = nearby.some(row => row.sameCell) || buttons.some(button => button.label === '行动');
      const center = hasAction ? key('行动', '行动') : key('休息', '休息');
      const links = buttons.filter(button => ['上一页', '下一页', '查看进度', '停下接管'].includes(button.label));
      const rows = [
        [key('自动', '托管'), direction('上'), key('地图', '地图')],
        [direction('左'), center, direction('右')],
        [key('设置', '设置'), direction('下'), key('行记', '行记')]
      ];
      const mapBubble = (withImage: boolean) => buildBubble({
        ...target,
        title: '灵墟洞天',
        image: withImage ? inline : undefined,
        sections: [
          ...sections.map(section => ({ ...section, plain: true })),
          { plain: true, lines: ['点击按键进行操作'], lineActions: [links] }
        ],
        keyboard: rows,
        bar: false
      });
      try {
        const receipts = await message.send(mapBubble(true));
        if (inline && !receipts.some(item => item.code === ResultCode.Ok)) {
          await message.send(mapBubble(false));
        }
      } catch (error) {
        if (!inline) throw error;
        await message.send(mapBubble(false));
      }
      return;
    }
    const actions = buttons.filter(button => !button.label.startsWith('返回'));
    const bottom = buttons.filter(button => button.label.startsWith('返回'));

    if (!bottom.length && title !== '灵墟洞天') {
      bottom.push(home);
    }
    const rows = [actions.slice(0, 3), actions.slice(3, 6), actions.slice(6, 9), bottom].filter(row => row.length);

    await message.send(buildBubble({
      ...target,
      title,
      sections,
      keyboard: rows,
      bar: false
    }));
  } catch {
    await recover();
  }
});
