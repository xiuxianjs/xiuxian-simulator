import SpringScroll from '@src/img/views/SpringScroll';
import { renderComponentIsHtmlToBuffer } from 'jsxp';
import { Format, ResultCode, onResponse, useEvent } from 'alemonjs';
import { selects } from '@src/response/config';
import { runRobotBusiness } from '@src/response/robotBusiness';
import { buildBubble, type BubbleAction, type BubbleSection } from '@src/response/presentation';
import { useMessage } from '@src/utils/useMessage';
import { isPrivateEvent } from '@src/utils/privateEvent';
import { openingImages, type OpeningPlace } from './openingImages';
import { koiImages, type KoiArt } from './koiImages';

type Panel = { fair?: BubbleAction[]; welcome?: BubbleAction; koi?: KoiArt; opening?: OpeningPlace; art?: 'report'|'painting'|'street'; lamps?: number; title: string; lines: string[]; buttons: BubbleAction[]; header?: BubbleAction[]; back: string; week?: number; weeks?: number };

const original = new Set([
  '/半月活动 商店', '/半月活动 商店 灵晶', '/半月活动 商店 道晶', '/半月活动 商店 仙玉', '/我的装备', '/半月活动 任务', '/我的优惠券', '/我的活动', '/新人狂欢', '/回归活动',
  '/上古遗珍', '/宗门活动', '/签到', '/垂钓', '/垂钓 鱼谱', '/商店', '/我的奇遇', '/我的灵宠', '/我的灵田', '/我的锻造', '/炼丹',
  '/秘境列表', '/妖塔', '/宗门活动 押镖', '/背包', '/背包 礼盒', '/礼包码 X2027', '/我的邮件'
]);
const validAction = (command: string) => typeof command === 'string' && [...command].length <= 80 &&
  (original.has(command) ||
  /^\/新春 (?:接火|添火) [123] [a-f0-9]{24}$/u.test(command) ||
  /^\/新春 (?:开街寻宝|吉签|领年货|灯火礼|领灯火礼|开街礼|传火)$/u.test(command) ||
  /^\/新春(?: (?:锦鲤|鲤卡|传笺|补笺|收竿礼|灯谱|存谱|装点|同门|回执|灯谜|年画|落款|年报|存图|接力|邀约|署名邀约|九灯|年货|补齐|取消提醒|年街|图鉴|福利|节俗|旧事|参与|留灯|排演|选礼|预览)(?: \d{1,2}){0,2})?$/u.test(command) ||
 /^\/新春 (?:确认|购买|提醒|发帖|承接) r1_[a-z0-9]+_ny[si]?_[a-z0-9]+_[a-f0-9]{24}$/u.test(command) ||
 /^\/新春 (?:接笺|接帖|署名接帖|撤帖|再猜) [a-f0-9]{24}$/u.test(command));

const safeText = (s: string) => typeof s === 'string' && s.length <= 300 && !/[\r\n<>@[\]{}]/u.test(s);

function parsePanel(value: unknown): Panel {
  const row = value as Panel;

  if (!row || !safeText(row.title) || !Array.isArray(row.lines) || !row.lines.every(safeText) ||
      !validAction(row.back) || !Array.isArray(row.buttons) || row.buttons.length > 9 ||
      (row.fair !== undefined && (!Array.isArray(row.fair) || row.fair.length !== 3 ||
        !row.fair.every((b, i) => b && safeText(b.label) && b.command === ['/新春 开街寻宝', '/新春 吉签', '/新春 灯火礼'][i]))) ||
      (row.welcome !== undefined && (!row.welcome || !safeText(row.welcome.label) || row.welcome.command !== '/新春 开街礼')) ||
      (row.header !== undefined && (!Array.isArray(row.header) || row.header.length > 3)) ||
      ![...(row.header ?? []), ...row.buttons].every(b => b && safeText(b.label) && validAction(b.command))) {
    return { title: '仙岁长歌', lines: ['说明：新春菜单已更新，请返回重新查看。'], buttons: [], back: '/新春' };
  }

  if (row.opening && (typeof row.opening !== 'string' || !Object.hasOwn(openingImages, row.opening))) {
    return { ...row, opening: undefined };
  }

  return row;
}

// Keep a single quote. Separate tasks from progress, not every row of buttons.
function springLayout({ fair = [], koi, opening, title, welcome, lines: inputLines, header = [], buttons, back }: Panel): BubbleSection {
  const text: BubbleSection['lines'] = [];
  const lineActions: BubbleAction[][] = [];
  const row = (line: BubbleSection['lines'][number], actions: BubbleAction[] = []) => {
    text.push(line);
    lineActions.push(actions);
  };
  const menu = (actions: BubbleAction[], width = 3) => {
    for (let i = 0;i < actions.length;i += width) {
      row('', actions.slice(i, i + width));
    }
  };

  const gift = welcome && inputLines.find(line => line.startsWith('见面礼：'));
  const lines = gift ? inputLines.filter(line => line !== gift) : inputLines;
  const rewardRow = (line: string) => {
    const pills = /^((?:见面礼|奖励)：.+)、(精力丹×\d+、元力丹×\d+)$/u.exec(line);

    if (pills) {
      row(pills[1]);
      row('丹药：' + pills[2]);
    } else {
      row(line);
    }
  };
  const showGift = () => {
    if (welcome) {
      row('');
      if (gift) {
        rewardRow(gift);
      }
      menu([welcome]);
    }
  };

  if ((opening || koi) && back === '/我的活动') {
    for (const line of lines) {
      if (/^(周礼|进度|预告|归渡)：/u.test(line)) {
        row('');
      }
      row(/^(本服|今日|归渡|本周加赠)：/u.test(line) ? { bold: line } : line);
      if (line.startsWith('今日：')) {
        menu(header);
        showGift();
        if (fair.length) {
          row('');
          if (opening) {
            row('备年：集年货，抽吉签，三地亮灯领礼');
          }
          menu(fair);
        }
      }
    }
    row('');
    menu(buttons);
  } else if (back === '/我的活动' && header.length) {
    const today = /^(时间|今日|今日已办)：/u;
    const progress = /^(进度|下一份|周礼|本周加赠)：/u;
    const pending = /^(九灯可点|已点齐本期灯)/u;

    for (const line of lines.filter(l => today.test(l))) {
      row(line.startsWith('时间：') ? line : { bold: line });
    }
    menu(header);
    showGift();
    row('');
    for (const line of lines.filter(l => progress.test(l))) {
      const reward = /^(周礼：.+)、(精力丹和元力丹各.+)$/u.exec(line);

      if (reward) {
        row(reward[1]);
        row('丹药：' + reward[2]);
      } else if (line.startsWith('下一份：') || line.startsWith('本周加赠：')) {
        row({ bold: line });
      } else {
        row(line);
      }
    }
    row('');
    for (const line of lines.filter(l => pending.test(l))) {
      const deadline = / · (\d{2}\.\d{2}) 截止$/u.exec(line);

      row({ bold: deadline ? line.slice(0, deadline.index) : line });
      if (deadline) {
        row('期限：' + deadline[1] + ' 结束前可补办');
      }
    }
    menu(fair);
    menu(buttons);
    for (const line of lines.filter(l => !today.test(l) && !progress.test(l) && !pending.test(l))) {
      row(line);
    }
  } else if (title === '开街寻宝 · 集年货' || title === '三地灯火 · 达标礼' || title.startsWith('开街吉签 · ')) {
    for (const line of lines) {
      if (/^(年货：|到账：|第五重：)/u.test(line)) {
        row('');
      }
      row(/^(年货：|到账：|可领|签运：|今日宜：|已应签)/u.test(line) ? { bold: line } : line);
    }
    row('');
    menu(header);
    menu(buttons);
  } else if (title === '新春福利') {
    const extra = [...header, ...buttons];

    showGift();

    for (const line of lines) {
      const index = extra.findIndex(b => b.command.startsWith('/新春 选礼 ') && line.startsWith(b.label + '：'));

      if (index < 0) {
        row(line);
      } else {
        const [gift] = extra.splice(index, 1);

        row('状态：' + line.slice(gift.label.length + 1), [gift]);
      }
    }
    if (extra.length) {
      row('');
      menu(extra, 2);
    }
  } else {
    for (const line of lines) {
      rewardRow(line);
    }
    showGift();
    if (lines.length && (header.length || buttons.length)) {
      row('');
    }
    menu([...header, ...buttons], title === '节日历' || title === '年街接力簿' ? 2 : 3);
  }

  return { lines: text, lineActions };
}

export default onResponse(selects, async event => {
  const [, next] = useEvent();

  if (!/^[!！/#＃]?新春(?:\s|$)/u.test(event.MessageText.trim())) {
    return next();
  }
  const [message] = useMessage();
  const base = { bid: event.UserId, isPrivate: isPrivateEvent(event) };
  const loaded = await runRobotBusiness(event, 'activity.spring', {}, parsePanel, next, async reply => {
    await message.send(buildBubble({ ...base, title: '仙岁长歌', sections: [{ lines: ['说明：' + reply.text] }], footer: [{ label: '返回新春', command: '/新春' }] }));
  }).catch(async () => {
    await message.send(buildBubble({ ...base, title: '仙岁长歌', sections: [{ lines: ['说明：结果暂未确认，请返回查看进度。'] }], footer: [{ label: '返回新春', command: '/新春' }] }));

    return { handled: true as const };
  });

  if (loaded.handled) {
    return;
  }
  const { title, lines, back, week, weeks, art, lamps } = loaded.data;

  if (art === 'report' || art === 'painting' || art === 'street') {
    try {
      const image = await renderComponentIsHtmlToBuffer(SpringScroll, { data: { art, lines, lamps: lamps ?? 0 } }, { selector: '#root' });

      if (Buffer.isBuffer(image)) {
        const receipts = await message.send({ format: Format.create().addImage(image) });

        if (receipts.length && receipts.every(r => r.code === ResultCode.Ok)) { return; }
      }
    } catch {
      // Use the same conversation for the text fallback.
    }
  }
  const { koi, opening } = loaded.data;
  const banner = typeof koi === 'string' && Object.hasOwn(koiImages, koi) ? koiImages[koi] :
    opening ? { url: openingImages[opening], width: 1000, height: 500 } : undefined;
  const bubble = (image?: { url: string; width: number; height: number }) => buildBubble({
    ...base, title, image, sections: [springLayout(loaded.data)],
    nav: week && weeks && weeks > 1 ? { current: week, total: weeks, command: '/新春 图鉴 {page}' } : undefined,
    footer: [{ label: back === '/我的活动' ? '返回活动' : '返回', command: back }]
  });

  if (banner) {
    try {
      const receipts = await message.send(bubble(banner));

      if (receipts.some(r => r.code === ResultCode.Ok)) { return; }
    } catch {
      // Offline or image transport unavailable. Keep every action in one text bubble.
    }
  }
  await message.send(bubble());
});
