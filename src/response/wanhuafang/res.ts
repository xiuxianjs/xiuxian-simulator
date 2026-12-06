import roll1 from '@src/assets/images/wanhuafang/wanhuafang-roll-1.gif';
import roll2 from '@src/assets/images/wanhuafang/wanhuafang-roll-2.gif';
import roll3 from '@src/assets/images/wanhuafang/wanhuafang-roll-3.gif';
import roll4 from '@src/assets/images/wanhuafang/wanhuafang-roll-4.gif';
import roll5 from '@src/assets/images/wanhuafang/wanhuafang-roll-5.gif';
import roll6 from '@src/assets/images/wanhuafang/wanhuafang-roll-6.gif';
import { selects } from '@src/response/config';
import { buildBubble, type BubbleAction } from '@src/response/presentation';
import { runRobotBusiness } from '@src/response/robotBusiness';
import { isWanhuafangEnabled } from '@src/utils/appConfig';
import { StaticFileBytesCache } from '@src/utils/staticFileBytes';
import { isPrivateEvent } from '@src/utils/privateEvent';
import { useMessage } from '@src/utils/useMessage';
import { Format, ResultCode, logger, onResponse, useEvent } from 'alemonjs';
import { setTimeout as delay } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';

const rollBytes = [roll1, roll2, roll3, roll4, roll5, roll6].map(path => new StaticFileBytesCache(path.startsWith('file:') ? fileURLToPath(path) : path));
const referencePattern = /^r1_[0-9a-z]+_wh_[0-9a-z]+_[0-9a-f]{24}$/;
const home = { label: '返回万花坊', command: '/万花坊' };
const activities = { label: '返回活动', command: '/我的活动' };
const recent = { label: '查看最近结果', command: '/万花坊 最近结果' };
const choices = [
  { label: '猜大', command: '/万花坊 猜大' },
  { label: '猜小', command: '/万花坊 猜小' }
];
const privateHint = '请私聊机器人发送 /万花坊 入坊。';
const observation = { mode: 'observation' };

type Command = { action: string; mode?: string; side?: string; reference?: string };
type Receipt = { side: string; face: number; won: boolean; correct?: number; streak: number; praise?: boolean; return?: number; net?: number };
type View = { state: string; result?: Receipt; replayed?: boolean };
type Context = { bid?: string; isPrivate: boolean };

function parseCommand(message: string): Command | undefined {
  const [name, verb, arg, extra] = message.trim().replace(/^[!！/#＃]/, '').split(/\s+/);

  if (name !== '万花坊' || extra) { return; }
  if (!verb) { return { action: 'home', ...observation }; }
  if (!arg && verb === '最近结果') { return { action: 'recent', ...observation }; }
  if (!arg && (verb === '猜大' || verb === '猜小')) { return { action: 'guess', side: verb.slice(1), ...observation }; }
  if (arg && referencePattern.test(arg) && (verb === '确认' || verb === '结果')) {
    return { action: verb === '确认' ? 'confirm' : 'result', reference: arg };
  }
}

function decodeView(data: unknown): View {
  const v = data as Partial<View> | null;

  if (!v || typeof v.state !== 'string') { throw new Error('万花坊响应不完整'); }
  if ((v.state === 'result' || v.state === 'legacy-result') && (!v.result || !Number.isInteger(v.result.face) || v.result.face < 1 || v.result.face > 6)) {
    throw new Error('万花坊结果不完整');
  }

  return v as View;
}

function bubble(ctx: Context, title: string, lines: string[], actions: BubbleAction[] = [], footer: BubbleAction[] = [activities]) {
  return buildBubble({ ...ctx, title: title ? `万花坊 · ${title}` : '万花坊', sections: [{ lines, actions }], footer, bar: false });
}

function render(v: View, ctx: Context) {
  switch (v.state) {
    case 'home':
      return bubble(ctx, '观象', ['「玉骰落定，且看这一象。」', '1～3 点为小，4～6 点为大。免费参与，猜中记入观象成绩。'], choices, [recent, activities]);
    case 'private-only':
      return bubble(ctx, '', [privateHint], [], []);
    case 'no-result':
      return bubble(ctx, '暂无记录', ['选一个大小，试试你的眼力。'], choices);
    case 'legacy-expired':
      return bubble(ctx, '旧确认已失效', ['万花坊现为免费观象。此确认未扣除灵石。'], [], [home]);
    case 'legacy-result': {
      const r = v.result!;
      const amount = (r.net ?? 0).toLocaleString('en-US');

      return bubble(ctx, '历史记录', [`玉骰停在 ${r.face} 点（${r.face >= 4 ? '大' : '小'}）。你当时选了${r.side}。`, `原灵石变动 ${r.won ? '+' : ''}${amount}。`], [], [home]);
    }
    case 'result': {
      const r = v.result!;
      const lines = [
        `玉骰停在 ${r.face} 点（${r.face >= 4 ? '大' : '小'}）。你选了${r.side}${r.won ? '，猜中了' : ''}。`,
        `累计猜中 ${r.correct ?? 0} 次。`,
        ...(r.praise ? [`「道友连着看准了 ${r.streak} 象，倒有几分眼力。」`] : r.won ? ['「这一象，道友看得准。」'] : [])
      ];

      return bubble(ctx, '观象结果', lines, choices);
    }
    default:
      return bubble(ctx, '观象', ['请返回万花坊查看当前玩法。'], [], [home]);
  }
}

export default onResponse(selects, async e => {
  const [message] = useMessage();
  const [, next] = useEvent();
  const platform = String(e.Platform ?? '').toLowerCase();
  const isPrivate = isPrivateEvent(e) && e.Target?.scope !== 'group' && (platform === 'qq' || platform === 'qq-bot');
  const ctx = { bid: e.UserId, isPrivate };

  if (!isWanhuafangEnabled()) {
    await message.send(bubble(ctx, '暂未开放', ['万花坊暂未开放。']));

    return;
  }
  if (!isPrivate) {
    await message.send(bubble(ctx, '', [privateHint], [], []));

    return;
  }
  const command = parseCommand(e.MessageText ?? '');

  if (!command) {
    await message.send(bubble(ctx, '观象', ['发送 /万花坊 查看当前玩法。'], [], [home]));

    return;
  }
  const pending = async () => {
    if (command.action !== 'guess') { return false; }
    await message.send(bubble(ctx, '正在核对', ['可查看最近一象的记录。'], [recent]));

    return true;
  };
  const loaded = await runRobotBusiness(e, 'wanhuafang.command', command, decodeView, next, undefined, undefined, pending);

  if (loaded.handled) { return; }
  const v = loaded.data;

  if (v.state === 'result' && v.result && !v.replayed) {
    try {
      const bytes = await rollBytes[v.result.face - 1].load();
      const receipts = await message.send({ format: Format.create().addImage(bytes) });

      if (receipts.length > 0 && receipts.every(receipt => receipt.code === ResultCode.Ok)) {
        await delay(1850);
      }
    } catch (error) {
      logger.warn('万花坊动图发送失败，继续发送文字结果', error);
    }
  }
  await message.send(render(v, ctx));
});
