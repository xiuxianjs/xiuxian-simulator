import { isWanhuafangEnabled } from '@src/utils/appConfig';
import roll1 from '@src/assets/images/wanhuafang/wanhuafang-roll-1.gif';
import roll2 from '@src/assets/images/wanhuafang/wanhuafang-roll-2.gif';
import roll3 from '@src/assets/images/wanhuafang/wanhuafang-roll-3.gif';
import roll4 from '@src/assets/images/wanhuafang/wanhuafang-roll-4.gif';
import roll5 from '@src/assets/images/wanhuafang/wanhuafang-roll-5.gif';
import roll6 from '@src/assets/images/wanhuafang/wanhuafang-roll-6.gif';
import { selects } from '@src/response/config';
import { buildBubble, confirmBubble, type BubbleAction } from '@src/response/presentation';
import { runRobotBusiness } from '@src/response/robotBusiness';
import { formatGameTime } from '@src/utils/gameTime';
import { StaticFileBytesCache } from '@src/utils/staticFileBytes';
import { isPrivateEvent } from '@src/utils/privateEvent';
import { useMessage } from '@src/utils/useMessage';
import { Format, ResultCode, logger, onResponse, useEvent } from 'alemonjs';
import { setTimeout as delay } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';

const rollBytes = [roll1, roll2, roll3, roll4, roll5, roll6].map(path => new StaticFileBytesCache(path.startsWith('file:') ? fileURLToPath(path) : path));
const amountPresets = [1_000, 5_000, 10_000];
const referencePattern = /^r1_[0-9a-z]+_wh_[0-9a-z]+_[0-9a-f]{24}$/;
const home = { label: '返回万花坊', command: '/万花坊' };
const activities = { label: '返回活动', command: '/我的活动' };
const recent = { label: '查看最近结果', command: '/万花坊 最近结果' };
const choices = [
  { label: '押大', command: '/万花坊 押大' },
  { label: '押小', command: '/万花坊 押小' }
];

type Command = { action: string; side?: string; amount?: string; reference?: string };
type Receipt = { side: string; face: number; won: boolean; return: number; net: number; streak: number; suspicion: boolean };
type View = {
  state: string;
  side?: string;
  reference?: string;
  stake?: number;
  return?: number;
  profit?: number;
  available: number;
  missing?: number;
  dailyLimit: number;
  earned: number;
  remaining: number;
  maxStake: number;
  minStake: number;
  resetAt: string;
  expiresAt?: string;
  result?: Receipt;
  replayed?: boolean;
  clockBlocked?: boolean;
};
const number = (value: number | undefined) => (value ?? 0).toLocaleString('en-US');

function parseWanhuafangCommand(message: string): Command | undefined {
  const [name, verb, arg, extra] = message
    .trim()
    .replace(/^[!！/#＃]/, '')
    .split(/\s+/);

  if (name !== '万花坊' || extra) {
    return;
  }
  if (!verb) {
    return { action: 'home' };
  }
  if (verb === '最近结果' && !arg) {
    return { action: 'recent' };
  }
  if (verb === '取消' && (!arg || referencePattern.test(arg))) {
    return { action: 'cancel', reference: arg };
  }
  if (verb === '确认' && arg && referencePattern.test(arg)) {
    return { action: 'confirm', reference: arg };
  }
  if (verb === '结果' && arg && referencePattern.test(arg)) {
    return { action: 'result', reference: arg };
  }
  if (verb === '自填' && (arg === '大' || arg === '小')) {
    return { action: 'select', side: arg };
  }
  if (verb === '押大' || verb === '押小') {
    const amount = arg && /^\d{1,3}(,\d{3})+$/.test(arg) ? arg.replaceAll(',', '') : arg;

    return { action: amount ? 'preview' : 'select', side: verb.slice(1), amount };
  }
}

function decodeView(data: unknown): View {
  const v = data as Partial<View> | null;

  if (!v || typeof v.state !== 'string' || !Number.isSafeInteger(v.remaining) || !Number.isSafeInteger(v.minStake) || typeof v.resetAt !== 'string') {
    throw new Error('万花坊响应不完整');
  }
  if ((v.state === 'preview' && (!v.reference || typeof v.expiresAt !== 'string')) || (v.reference && !referencePattern.test(v.reference))) {
    throw new Error('万花坊确认编号无效');
  }
  if (v.state === 'result' && (!v.result || !Number.isInteger(v.result.face) || v.result.face < 1 || v.result.face > 6)) {
    throw new Error('万花坊结果不完整');
  }

  return v as View;
}

const amountInput = (side: string): BubbleAction => ({ label: '自填金额', command: `/万花坊 自填 ${side}` });
const retry = (reference: string): BubbleAction => ({ label: '查本局结果', command: `/万花坊 结果 ${reference}` });

type Context = { bid?: string; isPrivate: boolean };

function render(v: View, ctx: Context, custom: boolean) {
  const left = `今日还能赢：${number(v.remaining)} 灵石`;
  const reset = `时间：北京时间 ${formatGameTime(v.resetAt, 'MM月DD日 HH:mm')} 可再入坊`;
  const chooseAgain = { label: '重选金额', command: `/万花坊 押${v.side === '小' ? '小' : '大'}` };
  const closed = !v.clockBlocked && v.maxStake < v.minStake;
  const closingLines =
    v.remaining === 0
      ? ['「道友今日手气太盛，坊里起了疑心。这一场先到这儿。」', `今日赢利已达 ${number(v.dailyLimit)} 灵石上限`, reset]
      : [left, '需要：至少 500 灵石赢利额度才能开局', reset];
  const bubble = (title: string, lines: string[], actions: BubbleAction[] = [], footer: BubbleAction[] = [home]) => {
    return buildBubble({ ...ctx, title: `万花坊 · ${title}`, sections: [{ lines, actions }], footer, bar: false });
  };

  switch (v.state) {
    case 'clock-unavailable':
      return bubble('暂不可开局', ['状态：万花坊日期正在核对，请稍后再试。'], [recent], [activities]);
    case 'home':
      return bubble(
        '掷灵骰',
        ['规则：1～3 点为小，4～6 点为大', '押额：每局 1,000～10,000 灵石', '返还：猜中返押额的 1.5 倍，含本金，向下取整'],
        choices,
        [activities]
      );
    case 'choose': {
      const side = v.side === '小' ? '小' : '大';
      const presets = amountPresets
        .filter(amount => amount <= v.maxStake)
        .map(amount => ({ label: `${number(amount)} 灵石`, command: `/万花坊 押${side} ${amount}` }));

      return bubble(
        `押${side} · 选金额`,
        [`押额：${number(v.minStake)}～${number(v.maxStake)} 整数灵石`, ...(custom ? [`操作：输入 /万花坊 押${side} 金额`] : [])],
        presets,
        custom ? [home] : [amountInput(side), home]
      );
    }
    case 'preview':
      return confirmBubble({
        ...ctx,
        title: `万花坊 · 确认押${v.side}`,
        target: [
          `返还：猜中返 ${number(v.return)} 灵石（含本金），净赚 ${number(v.profit)}`,
          `时间：北京时间 ${formatGameTime(v.expiresAt, 'HH:mm:ss')} 前确认`
        ],
        costs: [`费用：本局扣除 ${number(v.stake)} 灵石，猜错亏 ${number(v.stake)}`],
        actions: [{ label: '确认掷骰', command: `/万花坊 确认 ${v.reference}` }, chooseAgain],
        back: { label: '取消', command: `/万花坊 取消 ${v.reference}` }
      });
    case 'balance':
      return bubble(
        '本局未开始',
        [`需要：${number(v.stake)} 灵石 · 现有：${number(v.available)} · 还差：${number(v.missing)}`, '状态：本次未扣灵石'],
        [chooseAgain]
      );
    case 'above-max':
    case 'below-min':
    case 'invalid-integer':
      return bubble(
        '请重选押额',
        [`状态：${v.state === 'above-max' ? '超过单局上限 10,000 灵石' : v.state === 'below-min' ? '低于单局最低押额 1,000 灵石' : '押额须为整数'}`],
        [chooseAgain]
      );
    case 'quota':
      return bubble(
        '请重选金额',
        [left, `押额：本次 ${number(v.stake)}，猜中净赚 ${number(v.profit)}；当前最多可押 ${number(v.maxStake)} 灵石`, '状态：本次未扣灵石'],
        [chooseAgain]
      );
    case 'limit':
      return bubble(
        v.remaining === 0 ? '掌柜请你出坊' : '剩余赢利额度未达开局要求',
        closingLines,
        [recent],
        [activities]
      );
    case 'result': {
      const r = v.result!;
      const personalStory = r.suspicion && ctx.isPrivate;
      const title = closed && v.remaining === 0 ? '掌柜请你出坊' : personalStory ? '掌柜起疑' : `开出 ${r.face} 点（${r.face >= 4 ? '大' : '小'}）`;
      const lines = [
        `结果：开出 ${r.face} 点（${r.face >= 4 ? '大' : '小'}） · 你押了${r.side}，${r.won ? '猜中' : '猜错'}`,
        ...(personalStory ? [`连胜：${r.streak} 场`, '「道友这手气，连我都忍不住多看两眼。」'] : []),
        r.won ? `到账：${number(r.return)} 灵石 · 本局净赚 ${number(r.net)}` : `损失：本局亏 ${number(-r.net)} 灵石`,
        ...(closed ? closingLines : []),
        ...(v.clockBlocked ? ['状态：万花坊日期正在核对，请稍后再试。'] : [])
      ];
      const actions = closed || v.clockBlocked ? [recent] : [...choices];

      if (!ctx.isPrivate && r.suspicion && v.reference) {
        lines.push(`查看：私聊发送 /万花坊 结果 ${v.reference}`);
      }

      return bubble(title, lines, actions, [activities]);
    }
    case 'expired':
      return bubble('确认已失效', ['状态：请先核对本局结果，再重新预览。'], v.reference ? [retry(v.reference)] : [recent]);
    case 'no-result':
      return bubble('本局暂无结算记录', ['状态：可以稍后查询原局，或回到万花坊。']);
    default:
      return bubble('暂不可开局', ['状态：灵石暂无法完整结算，稍后再试。']);
  }
}

export default onResponse(selects, async e => {
  const command = parseWanhuafangCommand(e.MessageText ?? '');
  const [message] = useMessage();
  const [, next] = useEvent();
  const platform = String(e.Platform ?? '').toLowerCase();
  const isPrivate = isPrivateEvent(e) && e.Target?.scope !== 'group' && (platform === 'qq' || platform === 'qq-bot');
  const ctx = { bid: e.UserId, isPrivate };

  if (!isWanhuafangEnabled()) {
    await message.send(buildBubble({ ...ctx, title: '万花坊', sections: [{lines:['万花坊暂未开放。']}], footer:[activities], bar:false }));

    return;
  }
  if (!isPrivate) {
    await message.send(buildBubble({ ...ctx, title: '万花坊', sections: [{lines:['请私聊机器人发送 /万花坊 入坊。']}], bar:false }));

    return;
  }
  if (!command) {
    await message.send(
      buildBubble({
        ...ctx,
        title: '万花坊 · 请输入有效指令',
        sections: [{ lines: ['操作：输入 /万花坊，或输入 /万花坊 押大 5000。'] }],
        footer: [home],
        bar: false
      })
    );

    return;
  }
  const pending = async () => {
    if (command.action !== 'confirm' || !command.reference) {
      return false;
    }
    await message.send(
      buildBubble({
        ...ctx,
        title: '万花坊 · 正在核对本局',
        sections: [{ lines: ['状态：结果暂未返回，查询原局可核对点数和灵石变动。'], actions: [retry(command.reference)] }],
        footer: [activities],
        bar: false
      })
    );

    return true;
  };
  const loaded = await runRobotBusiness(e, 'wanhuafang.command', command, decodeView, next, undefined, undefined, pending);

  if (loaded.handled) {
    return;
  }
  const v = loaded.data;

  if (v.result && !v.replayed) {
    try {
      const bytes = await rollBytes[v.result.face - 1].load();
      const receipts = await message.send({ format: Format.create().addImage(bytes) });

      if (receipts.length > 0 && receipts.every(receipt => receipt.code === ResultCode.Ok)) {
        await delay(1850);
      }
    } catch (error) {
      logger.warn('万花坊动图发送失败，继续发送文字回执', error);
    }
  }
  await message.send(render(v, ctx, /\s自填\s/.test(e.MessageText ?? '')));
});
