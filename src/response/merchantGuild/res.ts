import { onResponse, useEvent } from 'alemonjs';
import { selects } from '@src/response/config';
import { buildBubble, type BubbleAction } from '@src/response/presentation';
import { runRobotBusiness } from '@src/response/robotBusiness';
import { isPrivateEvent } from '@src/utils/privateEvent';
import { useMessage } from '@src/utils/useMessage';

type PageNav = { current: number; hasNext: boolean; command: string };
type PageEntry = { title: string; id: number; lines: string[]; button: BubbleAction };
type ShopSearch = PageNav & { offers: PageEntry[] };
type Page = { title: string; lines: string[]; buttons: BubbleAction[]; shopSearch?: ShopSearch; entries?: PageEntry[]; nav?: PageNav; inputs?: BubbleAction[] };

const isPageEntry = (entry: PageEntry) => entry && typeof entry.title === 'string' && Number.isSafeInteger(entry.id) &&
  Array.isArray(entry.lines) && entry.lines.every(line => typeof line === 'string') &&
  typeof entry.button?.label === 'string' && typeof entry.button?.command === 'string';
const ref = /^r1_[0-9a-z]+_mg_[0-9a-z]+_[0-9a-f]{24}$/;
const searchRef = /^r1_[0-9a-z]+_mgs_[0-9a-z]+_[0-9a-f]{24}$/;

function decode(value: unknown): Page {
  const page = value as Partial<Page> | null;

  if (
    !page ||
    typeof page.title !== 'string' ||
    !Array.isArray(page.lines) ||
    !page.lines.every(line => typeof line === 'string') ||
    !Array.isArray(page.buttons) ||
    !page.buttons.every(b => b && typeof b.label === 'string' && typeof b.command === 'string') ||
    (page.inputs !== undefined && (!Array.isArray(page.inputs) || !page.inputs.every(b => b && typeof b.label === 'string' && typeof b.command === 'string')))
  ) {
    throw new Error('商会回执格式有误');
  }

  const { shopSearch, nav, entries } = page;

  if (nav && (!Number.isSafeInteger(nav.current) || typeof nav.hasNext !== 'boolean' || typeof nav.command !== 'string')) {
    throw new Error('商会分页格式有误');
  }
  if (entries !== undefined && (!Array.isArray(entries) || !entries.every(isPageEntry))) {
    throw new Error('商会列表格式有误');
  }
  if (
    shopSearch &&
    (!Number.isSafeInteger(shopSearch.current) ||
      typeof shopSearch.hasNext !== 'boolean' ||
      typeof shopSearch.command !== 'string' ||
      !Array.isArray(shopSearch.offers) ||
      !shopSearch.offers.every(isPageEntry))
  ) {
    throw new Error('商铺搜索回执格式有误');
  }

  return page as Page;
}

export default onResponse(selects, async e => {
  const [, next] = useEvent();
  const [message] = useMessage();
  const [name, verb, ...params] = (e.MessageText ?? '')
    .trim()
    .replace(/^[!！/#＃]/, '')
    .split(/\s+/u);

  if (name !== '商会' && name !== '商铺' && name !== '证券所') {
    return next();
  }
  const ctx = { bid: e.UserId, isPrivate: isPrivateEvent(e) };
  const numeric = params.map(value => (/^[1-9][0-9]*$/.test(value) ? Number(value) : NaN));
  const [guildId, objectId, quantity, unitPrice] = numeric;
  const pageToken = /^第([1-9][0-9]{0,3})页$/;
  let args: Record<string, unknown> | undefined;

  if (!verb) {
    args = { action: name === '证券所' ? 'exchange' : name === '商铺' ? 'shops' : 'home' };
  } else if (name === '商会' && verb === '创办') {
    args = { action: 'create', ...(params.length ? { name: params.join(' ') } : {}) };
  } else if (name === '商会' && verb === '预约' && params.length >= 1 && Number.isSafeInteger(guildId)) {
    args = { action: 'formation-reserve', amount: guildId, ...(params.length > 1 ? { name: params.slice(1).join(' ') } : {}) };
  } else if (name === '商会' && verb === '我的筹备' && params.length === 0) {
    args = { action: 'formation-list' };
  } else if (name === '商会' && verb === '筹备' && params.length === 1 && Number.isSafeInteger(guildId)) {
    args = { action: 'formation-view', objectId: guildId };
  } else if (name === '商会' && verb === '邀请入伙' && params.length === 2 && numeric.every(Number.isSafeInteger)) {
    args = { action: 'formation-invite', objectId: guildId, guildId: objectId };
  } else if (name === '商会' && verb === '入伙' && (params.length === 1 || params.length === 2) && numeric.every(Number.isSafeInteger)) {
    args = { action: 'formation-fund', objectId: guildId, ...(objectId ? { amount: objectId } : {}) };
  } else if (name === '商会' && verb === '退出筹备' && params.length === 1 && Number.isSafeInteger(guildId)) {
    args = { action: 'formation-withdraw', objectId: guildId };
  } else if (name === '商会' && verb === '我的备货' && params.length === 0) {
    args = { action: 'source-stock' };
  } else if (name === '商会' && (verb === '备货' || verb === '取回备货') && params.length === 1 && Number.isSafeInteger(guildId)) {
    args = { action: verb === '备货' ? 'source-preview' : 'source-reclaim', objectId: guildId };
  } else if (name === '商会' && verb === '确认备货' && params.length === 1 && /^r1_[0-9a-z]+_mgx_[0-9a-z]+_[0-9a-f]{24}$/.test(params[0])) {
    args = { action: 'source-confirm', reference: params[0] };
  } else if (name === '商会' && verb === '确认取回' && params.length === 1 && /^r1_[0-9a-z]+_mgz_[0-9a-z]+_[0-9a-f]{24}$/.test(params[0])) {
    args = { action: 'source-reclaim-confirm', reference: params[0] };
  } else if (name === '商会' && verb === '确认' && params.length === 1 && ref.test(params[0])) {
    args = { action: 'confirm', reference: params[0] };
  } else if (name === '证券所' && params.length === 0 && /^第[1-9][0-9]{0,3}页$/.test(verb)) {
    args = { action: 'exchange', page: Number(verb.slice(1, -1)) };
  } else if (name === '证券所' && params.length <= 1 && numeric.every(Number.isSafeInteger) && Number.isSafeInteger(Number(verb)) && /^[1-9][0-9]*$/.test(verb)) {
    args = { action: 'quote', guildId: Number(verb), ...(guildId ? { objectId: guildId } : {}) };
  } else if (name === '商铺' && Number.isSafeInteger(Number(verb)) && /^[1-9][0-9]*$/.test(verb) &&
    (!params.length || (params.length === 1 && pageToken.test(params[0])))) {
    args = { action: 'counter', guildId: Number(verb), ...(params.length ? { page: Number(params[0].slice(1, -1)) } : {}) };
  } else if (name === '商会' && verb === '仓库' && Number.isSafeInteger(guildId) &&
    (params.length === 1 || (params.length === 2 && pageToken.test(params[1])))) {
    args = { action: 'warehouse', guildId, ...(params.length === 2 ? { page: Number(params[1].slice(1, -1)) } : {}) };
  } else if (name === '商铺' && verb === '搜货') {
    const searchPage = pageToken.exec(params[0] ?? '');
    const page = searchPage ? Number(searchPage[1]) : 1;
    const query = (searchPage ? params.slice(1) : params).join(' ');

    args = searchPage && searchRef.test(query) ? { action: 'search-shops', reference: query, page } : { action: 'search-shops', query, page };
  } else if (name === '商铺' && numeric.every(Number.isSafeInteger) && verb === '订货' && params.length === 4) {
    args = { action: 'place-preorder', guildId, objectId, quantity, unitPrice };
  } else if (name === '商铺' && numeric.every(Number.isSafeInteger) && verb === '我的订货' && params.length === 1) {
    args = { action: 'my-preorders', guildId };
  } else if (name === '商铺' && numeric.every(Number.isSafeInteger) && verb === '撤订货' && params.length === 2) {
    args = { action: 'cancel-preorder', guildId, objectId };
  } else if (name === '商铺' && verb === '订单') {
    if (params.length === 1 && ref.test(params[0])) {
      args = { action: 'retail-orders', reference: params[0] };
    } else if (Number.isSafeInteger(guildId)) {
      const pageToken = /^第([1-9][0-9]{0,3})页$/.exec(params[1] ?? '');

      if (params.length === 1) { args = { action: 'retail-orders', guildId }; }
      if (params.length === 2 && pageToken) { args = { action: 'retail-orders', guildId, page: Number(pageToken[1]) }; }
      if (params.length === 2 && Number.isSafeInteger(objectId)) { args = { action: 'retail-orders', guildId, objectId }; }
    }
  } else if (name === '商铺' && verb === '退货' && params.length === 3 && numeric.every(Number.isSafeInteger)) {
    args = { action: 'retail-refund', guildId, objectId, quantity };
  } else if (name === '商铺' && verb === '购买' && params.length === 3 && numeric.every(Number.isSafeInteger)) {
    args = { action: 'buy-lot', guildId, objectId, quantity };
  } else if (name === '商会' && verb === '限购' && numeric.slice(0, 2).every(Number.isSafeInteger)) {
    const periods: Record<string, string> = { 日: 'day', 周: 'week', 月: 'month', 不限: 'unlimited' };
    const period = Object.hasOwn(periods, params[2]) ? periods[params[2]] : undefined;

    if (period === 'unlimited' && params.length === 3) {
      args = { action: 'shop-limit', guildId, objectId, period, quantity: 0 };
    }
    if (period && period !== 'unlimited' && params.length === 4 && Number.isSafeInteger(unitPrice)) {
      args = { action: 'shop-limit', guildId, objectId, period, quantity: unitPrice };
    }
  } else if (name === '商会' && verb === '邀请岗位' && numeric.slice(0, 2).every(Number.isSafeInteger)) {
    if (params.length === 3 && params[2] === '掌柜') {
      args = { action: 'invite-role', guildId, objectId, period: 'keeper' };
    }
    if (params.length === 4 && ['采购员', '采购兼掌柜'].includes(params[2]) && Number.isSafeInteger(unitPrice)) {
      args = { action: 'invite-role', guildId, objectId, period: params[2] === '采购员' ? 'purchaser' : 'operator', unitPrice };
    }
  } else if (name === '商会' && verb === '结账' && params.length === 3) {
    const amounts = params.slice(1).map(value => (/^(0|[1-9][0-9]*)$/.test(value) ? Number(value) : NaN));

    if (Number.isSafeInteger(guildId) && amounts.every(Number.isSafeInteger)) {
      args = { action: 'close-books', guildId, amount: amounts[0], reserveCash: amounts[1] };
    }
  } else if (name === '商会' && verb === '提议发行' && (params.length === 5 || params.length === 6)) {
    const purpose = params[4] === '采购' ? 'procurement' : params[4] === '履约' ? 'fulfillment' : undefined;

    if (purpose && numeric.slice(0, 4).every(Number.isSafeInteger) && (params.length === 5 || Number.isSafeInteger(numeric[5]))) {
      args = { action: 'propose-issue', guildId, quantity: objectId, unitPrice: quantity, amount: unitPrice, period: purpose, ...(params.length === 6 ? { objectId: numeric[5] } : {}) };
    }
  } else if (name === '商会' && verb === '表决发行' && params.length === 3 && numeric.slice(0, 2).every(Number.isSafeInteger)) {
    const vote = params[2] === '同意' ? 'yes' : params[2] === '反对' ? 'no' : undefined;

    if (vote) {
      args = { action: 'vote-issue', guildId, objectId, period: vote };
    }
  } else if (name === '商会' && verb === '提议处置' && params.length === 2 && Number.isSafeInteger(guildId)) {
    const kind = params[1] === '退市' ? 'delist' : params[1] === '结业' ? 'dissolve' : undefined;

    if (kind) {
      args = { action: 'propose-resolution', guildId, period: kind };
    }
  } else if (name === '商会' && verb === '表决处置' && params.length === 3 && numeric.slice(0, 2).every(Number.isSafeInteger)) {
    const vote = params[2] === '同意' ? 'yes' : params[2] === '反对' ? 'no' : undefined;

    if (vote) {
      args = { action: 'vote-resolution', guildId, objectId, period: vote };
    }
  } else if (name === '商会' && verb === '公告' && Number.isSafeInteger(guildId)) {
    if (params[1] === '开张' && params.length === 2) {
      args = { action: 'announcement', guildId, period: 'opening' };
    }
    if (params.length === 3 && Number.isSafeInteger(numeric[2])) {
      const periods: Record<string, string> = { 发行: 'issue', 结账: 'settlement', 退市: 'delisting', 结业: 'liquidation' };
      const period = Object.hasOwn(periods, params[1]) ? periods[params[1]] : undefined;

      if (period) {
        args = { action: 'announcement', guildId, period, objectId: numeric[2] };
      }
    }
  } else if (name === '商会' && (verb === '复核报价' || verb === '复核工钱') && params.length === 3 && numeric.slice(0, 2).every(Number.isSafeInteger)) {
    const vote = params[2] === '同意' ? 'yes' : params[2] === '反对' ? 'no' : undefined;

    if (vote) { args = { action: verb === '复核报价' ? 'review-supply' : 'vote-wage', guildId, objectId, period: vote }; }
  } else if (name === '商会' && numeric.every(Number.isSafeInteger)) {
    if (verb === '提议换届' && params.length === 2) { args = { action: 'propose-resolution', guildId, objectId, period: 'elect' }; }
    if (verb === '接任会长' && params.length === 2) { args = { action: 'accept-manager', guildId, objectId }; }
    if (verb === '关闭换届' && params.length === 2) { args = { action: 'cancel-election', guildId, objectId }; }
    if (verb === '处置' && params.length === 1) {
      args = { action: 'resolutions', guildId };
    }
    if (verb === '停盘' && params.length === 1) {
      args = { action: 'pause-market', guildId };
    }
    if (verb === '复牌' && params.length === 1) {
      args = { action: 'resume-market', guildId };
    }
    if (verb === '结案处置' && params.length === 2) {
      args = { action: 'apply-resolution', guildId, objectId };
    }
    if (verb === '完成退市' && params.length === 2) {
      args = { action: 'finish-delisting', guildId, objectId };
    }
    if (verb === '核销库存' && params.length === 2) {
      args = { action: 'writeoff-lot', guildId, objectId };
    }
    if (verb === '清算回执' && params.length === 2) {
      args = { action: 'liquidation-receipt', guildId, objectId };
    }
    if (verb === '结业清算' && params.length === 2) {
      args = { action: 'liquidate-guild', guildId, objectId };
    }
    if (verb === '行情' && params.length === 1) {
      args = { action: 'quote', guildId };
    }
    if (verb === '填委托' && params.length === 2) {
      args = { action: 'trade-ticket', guildId, objectId };
    }
    if (verb === '委托' && (params.length === 1 || params.length === 2)) {
      args = { action: 'my-trade', guildId, ...(objectId ? { objectId } : {}) };
    }
    if (verb === '开市' && params.length === 1) {
      args = { action: 'open-round', guildId };
    }
    if ((verb === '买股' || verb === '卖股') && params.length === 4) {
      args = { action: 'trade-order', guildId, objectId, quantity, unitPrice, period: verb === '买股' ? 'buy' : 'sell' };
    }
    if (verb === '撤单' && params.length === 2) {
      args = { action: 'cancel-trade', guildId, objectId };
    }
    if (verb === '挂牌' && params.length === 1) {
      args = { action: 'list-guild', guildId };
    }
    if (verb === '发行' && (params.length === 1 || params.length === 2)) {
      args = { action: 'issues', guildId, ...(params.length === 2 ? { objectId } : {}) };
    }
    if (verb === '结案表决' && params.length === 2) {
      args = { action: 'open-issue', guildId, objectId };
    }
    if (verb === '认购' && params.length === 3) {
      args = { action: 'subscribe-issue', guildId, objectId, quantity };
    }
    if (verb === '撤回认购' && params.length === 2) {
      args = { action: 'cancel-subscription', guildId, objectId };
    }
    if (verb === '结案发行' && params.length === 2) {
      args = { action: 'settle-issue', guildId, objectId };
    }
    if (verb === '接受岗位' && params.length === 1) {
      args = { action: 'accept-role', guildId };
    }
    if (verb === '退出岗位' && params.length === 1) {
      args = { action: 'resign-role', guildId };
    }
    if (verb === '撤回岗位' && params.length === 2) {
      args = { action: 'revoke-role', guildId, objectId };
    }
    if (verb === '公账' && params.length === 1) {
      args = { action: 'cash-view', guildId };
    }
    if (verb === '商报' && params.length === 1) {
      args = { action: 'report', guildId };
    }
    if (verb === '分红' && (params.length === 1 || params.length === 2)) {
      args = { action: 'dividends', guildId, ...(params.length === 2 ? { objectId } : {}) };
    }
    if (verb === '岗位' && params.length === 1) {
      args = { action: 'staff', guildId };
    }
    if (verb === '用款' && (params.length === 2 || (params.length === 3 && quantity <= 9999))) {
      args = { action: 'issue-funding', guildId, objectId, ...(quantity ? { page: quantity } : {}) };
    }
    if (verb === '专项求购' && params.length === 5) {
      args = { action: 'procure', guildId, fundingIssueId: objectId, objectId: quantity, quantity: unitPrice, unitPrice: numeric[4] };
    }
    if (verb === '供货报价' && (params.length === 3 || params.length === 4)) {
      args = { action: 'offer-supply', guildId, objectId, quantity, ...(params.length === 4 ? { lotId: unitPrice } : {}) };
    }
    if (verb === '查看报价' && params.length === 2) { args = { action: 'supply-offers', guildId, objectId }; }
    if (verb === '交割报价' && params.length === 2) { args = { action: 'deliver-offer', guildId, objectId }; }
    if (verb === '撤回报价' && params.length === 2) { args = { action: 'withdraw-offer', guildId, objectId }; }
    if (verb === '工作回执' && params.length === 1) { args = { action: 'wage-work', guildId }; }
    if (verb === '工钱' && params.length === 1) { args = { action: 'wages', guildId }; }
    if (verb === '约定工钱' && params.length === 3) { args = { action: 'propose-wage', guildId, objectId, amount: quantity }; }
    if (verb === '领取工钱' && params.length === 2) { args = { action: 'claim-wage', guildId, objectId }; }
    if (verb === '撤回工钱' && params.length === 2) { args = { action: 'cancel-wage', guildId, objectId }; }
    if (verb === '订货单' && params.length === 1) { args = { action: 'preorders', guildId }; }
    if (verb === '接订货' && params.length === 2) { args = { action: 'accept-preorder', guildId, objectId }; }
    if (verb === '撤订货' && params.length === 2) { args = { action: 'cancel-preorder', guildId, objectId }; }
    if (verb === '交订货' && params.length === 4) {
      args = { action: 'deliver-preorder', guildId, objectId, lotId: quantity, quantity: unitPrice };
    }
    if (verb === '履约求购' && (params.length === 5 || params.length === 6)) {
      args = { action: 'procure', guildId, customerOrderId: objectId, objectId: quantity, quantity: unitPrice, unitPrice: numeric[4], ...(params.length === 6 ? { fundingIssueId: numeric[5] } : {}) };
    }
    if (verb === '放货' && params.length === 4) {
      args = { action: 'open-lot', guildId, objectId, quantity, unitPrice };
    }
    if (verb === '撤架' && params.length === 3) {
      args = { action: 'withdraw-lot', guildId, objectId, quantity };
    }
    if (verb === '求购' && (params.length === 1 || params.length === 2)) {
      args = { action: 'orders', guildId, ...(objectId ? { objectId } : {}) };
    }
    if (verb === '供货回执' && (params.length === 2 || (params.length === 3 && quantity <= 9999))) {
      args = { action: 'supplier-receipts', guildId, objectId, ...(quantity ? { page: quantity } : {}) };
    }
    if (verb === '交班' && (params.length === 1 || (params.length === 2 && objectId <= 9999))) {
      args = { action: 'procurement-handover', guildId, ...(objectId ? { page: objectId } : {}) };
    }
    if (verb === '发布求购' && params.length === 4) {
      args = { action: 'procure', guildId, objectId, quantity, unitPrice };
    }
    if (verb === '供货' && (params.length === 3 || params.length === 4)) {
      args = { action: 'supply', guildId, objectId, quantity, ...(params.length === 4 ? { lotId: unitPrice } : {}) };
    }
    if (verb === '撤回求购' && params.length === 2) {
      args = { action: 'cancel-order', guildId, objectId };
    }
  }
  if (!args) {
    await message.send(
      buildBubble({
        ...ctx,
        title: '商会',
        sections: [
          {
            lines: [
              '发送 /商会 查看经营入口。',
              '/商会 创办',
              '/商会 预约 金额 [商号]',
              '/商会 我的筹备',
              '/商会 入伙 筹备编号 [金额]',
              '/商会 邀请入伙 筹备编号 玩家UID',
              '/商会 退出筹备 筹备编号',
              '/商会 求购 商会编号（可附求购编号）',
              '/商会 供货回执 商会编号 求购编号',
              '/商会 交班 商会编号',
              '/商会 备货 宗门商店栏位',
              '/商会 我的备货',
              '/商会 取回备货 批次编号',
              '/商会 发布求购 商会编号 物品编号 数量 单价',
              '/商会 供货 商会编号 求购编号 数量 [备货批次]',
              '/商会 供货报价 商会编号 求购编号 数量 [备货批次]',
              '/商会 查看报价 商会编号 求购编号',
              '/商会 复核报价 商会编号 报价编号 同意或反对',
              '/商会 交割报价 商会编号 报价编号',
              '/商会 撤回报价 商会编号 报价编号',
              '/商会 撤回求购 商会编号 求购编号',
              '/商会 仓库 商会编号',
              '/商会 岗位 商会编号',
              '/商会 公告 商会编号 开张',
              '/商会 公告 商会编号 发行、结账、退市或结业 对应编号',
              '/商会 工作回执 商会编号',
              '/商会 工钱 商会编号',
              '/商会 约定工钱 商会编号 工作回执编号 金额',
              '/商会 复核工钱 商会编号 工钱编号 同意或反对',
              '/商会 领取工钱 商会编号 工钱编号',
              '/商会 撤回工钱 商会编号 工钱编号',
              '/商会 商报 商会编号',
              '/商会 公账 商会编号',
              '/商会 结账 商会编号 分红总额 周转留存',
              '/商会 分红 商会编号',
              '/商会 挂牌 商会编号',
              '/商会 发行 商会编号',
              '/商会 提议发行 商会编号 股数 单价 最低股数 采购或履约 [物品编号]',
              '/商会 专项求购 商会编号 议案编号 物品编号 数量 单价',
              '/商会 用款 商会编号 议案编号（可附页码）',
              '/商会 表决发行 商会编号 议案编号 同意或反对',
              '/商会 结案表决 商会编号 议案编号',
              '/商会 认购 商会编号 议案编号 股数',
              '/商会 撤回认购 商会编号 议案编号',
              '/商会 结案发行 商会编号 议案编号',
              '/商会 开市 商会编号',
              '/商会 行情 商会编号',
              '/商会 填委托 商会编号 窗口编号',
              '/商会 买股 商会编号 窗口编号 股数 最高单价',
              '/商会 卖股 商会编号 窗口编号 股数 最低单价',
              '/商会 撤单 商会编号 窗口编号',
              '/商会 委托 商会编号（可附窗口编号）',
              '/商会 处置 商会编号',
              '/商会 提议换届 商会编号 候选人UID',
              '/商会 接任会长 商会编号 议案编号',
              '/商会 关闭换届 商会编号 议案编号',
              '/商会 停盘 商会编号 /商会 复牌 商会编号',
              '/商会 提议处置 商会编号 退市或结业',
              '/商会 表决处置 商会编号 议案编号 同意或反对',
              '/商会 结案处置 商会编号 议案编号',
              '/商会 完成退市 商会编号 议案编号',
              '/商会 核销库存 商会编号 批次编号',
              '/商会 结业清算 商会编号 议案编号',
              '/商会 清算回执 商会编号 议案编号',
              '/商会 邀请岗位 商会编号 玩家UID 掌柜',
              '/商会 邀请岗位 商会编号 玩家UID 采购员或采购兼掌柜 预算',
              '/商会 接受岗位 商会编号',
              '/商会 退出岗位 商会编号',
              '/商会 撤回岗位 商会编号 玩家UID',
              '/商会 放货 商会编号 批次编号 数量 单价',
              '/商会 撤架 商会编号 批次编号 数量',
              '/商会 限购 商会编号 物品编号 日／周／月 数量，或指定不限',
              '/商铺 商会编号',
              '/商铺 搜货 商品名或编号',
              '/商铺 购买 商会编号 批次编号 数量',
              '/商铺 订货 商会编号 物品编号 数量 单价',
              '/商铺 我的订货 商会编号',
              '/商会 订货单 商会编号',
              '/商会 接订货 商会编号 订货编号',
              '/商会 交订货 商会编号 订货编号 批次编号 数量',
              '/商铺 撤订货 商会编号 订货编号',
              '/商会 履约求购 商会编号 订货编号 物品编号 数量 单价 [发行编号]',
              '/商铺 订单 商会编号（可附成交或退款编号）',
              '/商铺 退货 商会编号 成交编号 数量'
            ]
          }
        ],
        footer: [{ label: '返回商会', command: '/商会' }]
      })
    );

    return;
  }
  if (!ctx.isPrivate && typeof args.action === 'string') {
    if (args.action === 'create' || args.action.startsWith('formation-')) {
      await message.send(buildBubble({
        ...ctx,
        title: '商会筹备',
        sections: [{ lines: ['请私聊机器人发送 /商会 创办 或 /商会 我的筹备，查看出资、邀请和回执。'] }],
        footer: [{ label: '返回商会', command: '/商会' }]
      }));
      return;
    }
    const privateReadTitles: Record<string, string> = {
      'source-stock': '我的备货',
      staff: '商会经营岗位',
      'wage-work': '商会工作回执',
      wages: '商会岗位工钱',
      preorders: '待履约订货',
      'my-preorders': '我的订货'
    };
    const title = privateReadTitles[args.action];

    if (title) {
      const command = ['/' + name, verb, ...params].join(' ');

      await message.send(
        buildBubble({
          ...ctx,
          title,
          sections: [{ lines: [`私聊机器人发送 ${command}，查看${title}。`] }],
          footer: args.action === 'my-preorders'
            ? [{ label: '返回商铺', command: `/商铺 ${guildId}` }]
            : [{ label: '返回商会', command: '/商会' }]
        })
      );

      return;
    }
  }
  if (args.action === 'cash-view' && !ctx.isPrivate) {
    await message.send(
      buildBubble({
        ...ctx,
        title: '商会公账',
        sections: [{ lines: [`会长可私聊机器人发送 /商会 公账 ${guildId}，查看余额和可用预算。`] }],
        footer: [{ label: '返回商会', command: '/商会' }]
      })
    );

    return;
  }
  if ((args.action === 'supplier-receipts' || args.action === 'procurement-handover') && !ctx.isPrivate) {
    const supply = args.action === 'supplier-receipts';
    const command = `/商会 ${supply ? '供货回执' : '交班'} ${params.join(' ')}`;

    await message.send(
      buildBubble({
        ...ctx,
        title: supply ? '本人供货回执' : '商会交班',
        sections: [{ lines: [`私聊机器人发送 ${command}，查看${supply ? '本人已结货款' : '交班待办'}。`] }],
        footer: [{ label: '返回求购', command: `/商会 求购 ${guildId}${supply ? ` ${objectId}` : ''}` }]
      })
    );

    return;
  }
  if (args.action === 'retail-orders' && !ctx.isPrivate) {
    const target = args.reference ?? (args.page ? `${guildId} 第${args.page}页` : [guildId, objectId || undefined].filter(Boolean).join(' '));

    await message.send(
      buildBubble({
        ...ctx,
        title: '我的商铺订单',
        sections: [{ lines: [`私聊机器人发送 /商铺 订单 ${target}，查看本人回执。`] }],
        footer: [{ label: '返回商铺', command: Number.isSafeInteger(guildId) ? `/商铺 ${guildId}` : '/商铺' }]
      })
    );

    return;
  }
  if (args.action === 'trade-ticket' && !ctx.isPrivate) {
    await message.send(
      buildBubble({
        ...ctx,
        title: '填写股份委托',
        sections: [{ lines: [`私聊机器人发送 /商会 填委托 ${guildId} ${objectId}，查看本人可用灵晶和股份。`] }],
        footer: [{ label: '返回本轮', command: `/证券所 ${guildId} ${objectId}` }]
      })
    );

    return;
  }
  if (args.action === 'warehouse' && !ctx.isPrivate) {
    await message.send(
      buildBubble({
        ...ctx,
        title: '商会仓库',
        sections: [{ lines: [`私聊机器人发送 /商会 仓库 ${guildId}，查看仓库实存和商品准入。`] }],
        footer: [{ label: '返回商铺', command: `/商铺 ${guildId}` }]
      })
    );

    return;
  }
  if (args.action === 'my-trade' && !ctx.isPrivate) {
    const suffix = objectId ? ` ${objectId}` : '';

    await message.send(
      buildBubble({
        ...ctx,
        title: '我的股份委托',
        sections: [{ lines: [`私聊机器人发送 /商会 委托 ${guildId}${suffix}，查看本人委托和结算回执。`] }],
        footer: [{ label: objectId ? '返回本轮' : '返回行情', command: `/证券所 ${guildId}${suffix}` }]
      })
    );

    return;
  }
  if (args.action === 'liquidation-receipt' && !ctx.isPrivate) {
    await message.send(
      buildBubble({
        ...ctx,
        title: '商会清算回执',
        sections: [{ lines: [`私聊机器人发送 /商会 清算回执 ${guildId} ${objectId}，查看本人实收和注销股数。`] }],
        footer: [{ label: '返回公告', command: `/商会 公告 ${guildId} 结业 ${objectId}` }]
      })
    );

    return;
  }
  if ((args.action === 'dividends' || (args.action === 'issues' && args.objectId)) && !ctx.isPrivate) {
    const dividend = args.action === 'dividends';
    const suffix = args.objectId ? ` ${objectId}` : '';
    const command = `/商会 ${dividend ? '分红' : '发行'} ${guildId}${suffix}`;
    const detail = dividend ? '本人登记股数和实收金额' : '原议案与本人认购结果';

    await message.send(
      buildBubble({
        ...ctx,
        title: dividend ? '商会分红回执' : '商会发行详情',
        sections: [{ lines: [`私聊机器人发送 ${command}，查看${detail}。`] }],
        footer: args.objectId
          ? [{ label: '返回公告', command: `/商会 公告 ${guildId} ${dividend ? '结账' : '发行'} ${objectId}` }]
          : [{ label: '返回商会', command: '/商会' }]
      })
    );

    return;
  }
  const result = await runRobotBusiness(e, 'merchant.command', args, decode, next);

  if (result.handled) {
    return;
  }
  const { title, lines, buttons, shopSearch } = result.data;
  const nav = result.data.nav ?? shopSearch;
  const entries = result.data.entries ?? shopSearch?.offers ?? [];
  const isFooter = (button: BubbleAction) => ['返回商会', '返回筹备', '返回预约创办', '返回商铺', '返回仓库', '返回行情', '返回公告', '返回发行公告', '返回订单', '返回原单', '返回求购', '返回原求购', '返回本轮', '返回证券所'].includes(button.label);
  const isHeaderEntry = (button: BubbleAction) => button.command === '/商铺 搜货' || (args.action === 'quote' && button.label === '查看商报');
  const pageActions = [
    ...buttons.filter(b => !isFooter(b) && !isHeaderEntry(b)),
    ...(result.data.inputs ?? []).map(input => ({ ...input, autoEnter: false }))
  ];

  await message.send(
    buildBubble({
      ...ctx,
      title,
      header: buttons.filter(isHeaderEntry),
      sections: [
        ...(lines.length || pageActions.length ? [{ lines, actions: pageActions }] : []),
        ...entries.map(({ title: offerTitle, id, lines: offerLines, button }) => ({
          title: offerTitle,
          id,
          lines: offerLines,
          actions: [button]
        }))
      ],
      nav: nav?.command && (nav.current > 1 || nav.hasNext) ? { current: nav.current, hasNext: nav.hasNext, command: nav.command } : undefined,
      footer: buttons.filter(isFooter)
    })
  );
});
