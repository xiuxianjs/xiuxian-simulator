import { originSuffix } from '@src/response/detailOrigin';
import { formatGameTime } from '@src/utils/gameTime';
import type { BubbleAction } from '@src/response/presentation';
import type { EmailDisplayGood } from './findEmail/view';

const categoryLabels: Record<string, string> = {
  treasure_fragment: '宝物碎片',
  money: '货币',
  currency: '货币',
  lootbox: '礼盒',
  equipment: '装备',
  skill_book: '功法',
  skill: '功法',
  soul_artifact: '本命物',
  item: '道具',
  prop: '道具',
  material: '材料',
  recipe: '丹方',
  title: '称号'
};

export const backToMail = { label: '返回邮件列表', command: '/我的邮件' };
export const backToMore = { label: '返回更多', command: '/更多' };

type Email = {
  emailId: number;
  name: string | null;
  subtitle: string;
  time?: string;
  state: number;
  goodsList: EmailDisplayGood[];
  canClaim: boolean;
  canDelete: boolean;
};

export function emailText(value: string | null | undefined, fallback: string): string {
  return (value ?? '').trim().length === 0 ? fallback : (value ?? fallback);
}

function formatGoods(goods: EmailDisplayGood[]): string {
  if (!goods.length) {
    return '无';
  }

  return goods.map(item => `【${categoryLabels[item?.category ?? ''] ?? '物品'}】${emailText(item?.name, '神秘物品')} ×${item?.quantity ?? 1}`).join('、');
}

export function emailFacts(mail: Email) {
  const read = mail.state === 1 ? '未读' : mail.state === 2 || mail.state === 3 ? '已读' : mail.state === 4 ? '已删除' : '未知';
  const attachment = !mail.goodsList.length ? '无附件' : mail.state === 3 ? '已领取' : mail.canClaim ? '待领取' : '当前不可领取';

  return {
    title: emailText(mail.name, '未命名邮件'),
    id: mail.emailId,
    lines: [
      `阅读状态：${read}`,
      `时间：${formatGameTime(mail.time, 'YYYY-MM-DD HH:mm:ss', '时间未知')}`,
      `附件状态：${attachment}`,
      ...(mail.subtitle ? [`副标题：${mail.subtitle}`] : [])
    ],
    goods: formatGoods(mail.goodsList)
  };
}

export function emailActions(mail: Email, showDetail: boolean, page = 1): BubbleAction[] {
  if (showDetail) {
    return [{ label: '查看详情', command: `/查看邮件 ${mail.emailId}${originSuffix(page)}` }];
  }

  return [
    ...(mail.canClaim ? [{ label: '领取附件', command: `/领取邮件 ${mail.emailId}` }] : []),
    ...(mail.canDelete ? [{ label: '删除邮件', command: `/删除邮件 ${mail.emailId}` }] : [])
  ];
}
