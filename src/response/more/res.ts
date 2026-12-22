import { trackFeatureWithIdentity } from '../mwFeatureTrack';
import { randomBytes } from 'node:crypto';
import { parseBackendNavigation } from '@src/api/bot/navigation';
import App, { MORE_CATEGORIES, MORE_PAGE_SIZE, parseMoreNavigation } from '@src/response-apps/more/app';
import { COMMAND_CATALOG } from '@src/response-apps/more/commandCatalog';
import { selects } from '@src/response/config';
import { buildBubble, section, type BubbleSection } from '@src/response/presentation';
import { runRobotBusiness } from '@src/response/robotBusiness';
import { getAppConfig, getOfficialGroupButton } from '@src/utils/appConfig';
import { commandText, displayCommandText } from '@src/utils/commandPrefix';
import { markdownButtonLabel } from '@src/utils/buttonLabel';
import { FormatGui, type GuiFooter } from '@src/utils/messageHelper';
import { useMessage } from '@src/utils/useMessage';
import { isPrivateEvent } from '@src/utils/privateEvent';
import { Format, getConfig, onResponse, useEvent } from 'alemonjs';

const COMMAND_TABLE_ENTRY = '/指令大全';
const SEARCH_ENTRY = '/指令搜索';
const TABLE_PAGE_SIZE = 10;
const ROOT_PAGE_SIZE = 5;
const SEARCH_TTL_MS = 10 * 60 * 1000;
const SEARCH_LIMIT = 500;
const searchButton = { label: '指令搜索', command: SEARCH_ENTRY, autoEnter: false };
const backToTable = { label: '返回指令表', command: COMMAND_TABLE_ENTRY };

type SearchSnapshot = { scope: string; expires: number; entries: typeof COMMAND_CATALOG };
// Only public catalog rows are retained. The raw query is never stored or used in buttons.
const searchesByConfig = new WeakMap<ReturnType<typeof getConfig>, Map<string, SearchSnapshot>>();

function visibleCommandCatalog() {
  return getAppConfig().backend?.channel_mode === true ? COMMAND_CATALOG : COMMAND_CATALOG.filter(([, , , , worldServerOnly]) => !worldServerOnly);
}

function catalogPage(isPrivate: boolean, bid: string, scope: string | undefined, requestedPage: number) {
  const title = '指令大全';
  const backToMore = { label: '返回更多', command: '/更多' };
  const catalog = visibleCommandCatalog();
  const catalogCategories = [...new Set(catalog.map(([category]) => category))];
  const category = catalogCategories.find(name => name === scope);

  if (scope && !category && !/^\d+$/.test(scope)) {
    const count = catalogCategories.length;
    const total = Math.ceil(count / MORE_PAGE_SIZE);
    const current = scope === '分类' ? Math.min(requestedPage, total) : 1;
    const start = (current - 1) * MORE_PAGE_SIZE;
    const sections: BubbleSection[] = catalogCategories.slice(start, start + MORE_PAGE_SIZE).map(name => ({
      title: name,
      lines: [`数量：${catalog.filter(([group]) => group === name).length} 项指令说明`],
      actions: [{ label: '查看分类', command: `${COMMAND_TABLE_ENTRY} ${name}`, autoEnter: false }]
    }));

    if (scope !== '分类') {
      sections.unshift({ lines: ['状态：未找到该分类，请从下方选择。'] });
    }

    return buildBubble({
      isPrivate,
      bid,
      title: '指令大全 · 分类',
      sections,
      nav: { current, total, count, command: `${COMMAND_TABLE_ENTRY} 分类 {page}`, autoEnter: false },
      footer: [[searchButton], [backToTable, backToMore]]
    });
  }

  const entries = category ? catalog.filter(([name]) => name === category) : catalog;
  const numericPage = Number(scope);
  const page = category ? requestedPage : Number.isSafeInteger(numericPage) && numericPage > 0 ? numericPage : 1;

  const categoryIndex = category ? catalogCategories.indexOf(category) : 0;
  const categoryStart = Math.max(0, Math.min(categoryIndex - 1, catalogCategories.length - 3));
  const categoryButtons = catalogCategories.slice(categoryStart, categoryStart + 3).map(name => ({
    label: name,
    selected: name === category,
    command: `${COMMAND_TABLE_ENTRY} ${name} 1`
  }));

  return commandTable({
    isPrivate,
    bid,
    title: category ? `${title} · ${category}` : title,
    entries,
    page,
    pageSize: category ? MORE_PAGE_SIZE : TABLE_PAGE_SIZE,
    command: `${COMMAND_TABLE_ENTRY}${category ? ` ${category}` : ''} {page}`,
    categoryButtons: [{ label: '全部', selected: !category, command: `${COMMAND_TABLE_ENTRY} 1` }, ...categoryButtons],
    footer: [[{ label: '更多分类', command: `${COMMAND_TABLE_ENTRY} 分类` }, searchButton], [backToMore]]
  });
}

function commandTable({
  isPrivate,
  bid,
  title,
  entries,
  page,
  pageSize,
  command,
  footer,
  categoryButtons = [],
  search = false
}: {
  isPrivate: boolean;
  bid: string;
  title: string;
  entries: typeof COMMAND_CATALOG;
  page: number;
  pageSize: number;
  command: string;
  footer: GuiFooter;
  categoryButtons?: { label: string; command: string; selected: boolean }[];
  search?: boolean;
}) {
  const count = entries.length;
  const total = Math.max(1, Math.ceil(count / pageSize));
  const current = Math.min(page, total);
  const start = (current - 1) * pageSize;
  const md = Format.createMarkdown();

  for (const row of [categoryButtons.slice(0, 2), categoryButtons.slice(2)]) {
    if (row.length) {
      for (const button of row) {
        md.addButton(markdownButtonLabel(button.label, button.selected), { data: commandText(button.command), autoEnter: false });
        md.addText(' ');
      }
      md.addNewline();
    }
  }
  if (search) {
    md.addText(`状态：找到 ${count} 项匹配指令。`).addNewline();
  }
  for (const [name, commands, parameters, description] of entries.slice(start, start + pageSize)) {
    md.addBlockquote(
      section({
        title: commands.map(command => displayCommandText(command)).join('、'),
        lines: [`分类：${name}`, `用途：${description}`, `参数：${parameters ?? '无需参数'}`]
      })
    ).addNewline();
  }

  return FormatGui({
    isPrivate,
    bid,
    title,
    content: md,
    nav: total > 1 ? { current, total, count, command, autoEnter: false } : undefined,
    footer
  });
}

type SearchSelection = Extract<ReturnType<typeof parseMoreNavigation>, { search: string }>;
type SearchEvent = { UserId: string; isPrivate?: boolean; IsPrivate?: boolean; name?: string; Platform?: string; BotId?: string; ChannelId?: string };

function searchPage(event: SearchEvent, selection: SearchSelection) {
  const isPrivate = isPrivateEvent(event);
  const bid = event.UserId;
  const scope = JSON.stringify([event.Platform, event.BotId, event.ChannelId, bid, isPrivate]);
  const config = getConfig();
  let searches = searchesByConfig.get(config);

  if (!searches) {
    searches = new Map();
    searchesByConfig.set(config, searches);
  }

  const title = '指令搜索';
  const footer = [[searchButton], [backToTable, { label: '返回更多', command: '/更多' }]];
  const notice = (text: string) => buildBubble({ isPrivate, bid, title, sections: [{ lines: [text] }], footer });
  const now = Date.now();
  let entries: typeof COMMAND_CATALOG;
  let reference: string | undefined;

  if (selection.search === 'page') {
    reference = selection.reference;
    const snapshot = reference ? searches.get(reference) : undefined;

    if (snapshot?.scope !== scope || snapshot.expires <= now) {
      return notice(`状态：搜索结果已失效。请重新发送 ${displayCommandText(SEARCH_ENTRY)} 关键词。`);
    }
    entries = snapshot.entries;
  } else {
    const keyword = selection.keyword.normalize('NFKC').toLowerCase();

    if (!keyword || [...keyword].length > 80) {
      return notice(`说明：发送 ${displayCommandText(SEARCH_ENTRY)} 关键词，可查找功能类型或用途。关键词最多 80 个字符。`);
    }

    const terms = keyword.split(/\s+/);

    entries = visibleCommandCatalog().filter(([category, , , description]) => terms.every(term => category.normalize('NFKC').toLowerCase().includes(term) || description.normalize('NFKC').toLowerCase().includes(term))
    );

    if (!entries.length) {
      return notice('状态：没有找到匹配的指令，可以换个更短的关键词。');
    }

    if (entries.length > TABLE_PAGE_SIZE) {
      for (const [id, snapshot] of searches) {
        if (snapshot.expires <= now) {
          searches.delete(id);
        }
      }

      if (searches.size >= SEARCH_LIMIT) {
        const oldest = searches.keys().next();

        if (!oldest.done) {
          searches.delete(oldest.value);
        }
      }

      do {
        reference = randomBytes(12).toString('hex');
      } while (searches.has(reference));

      searches.set(reference, { scope, expires: now + SEARCH_TTL_MS, entries });
    }
  }

  return commandTable({
    isPrivate,
    bid,
    title,
    entries,
    page: selection.search === 'page' ? selection.page : 1,
    pageSize: TABLE_PAGE_SIZE,
    command: reference ? `/指令搜索翻页 ${reference} {page}` : '',
    footer,
    search: true
  });
}

export default onResponse(selects, async e => {
  const [message] = useMessage();
  const bid = e.UserId;
  const selection = parseMoreNavigation(e.MessageText ?? '');
  const isPrivate = isPrivateEvent(e);

  if ('search' in selection && selection.search) {
    await message.send(searchPage(e, selection));
    trackFeatureWithIdentity(e, true);

    return;
  }

  if (selection.catalog) {
    await message.send(catalogPage(isPrivate, bid, selection.scope, selection.page));
    trackFeatureWithIdentity(e, true);

    return;
  }

  const [, parentNext] = useEvent();
  const retryCategory = MORE_CATEGORIES.find(item => item.name === selection.category);
  const retryCommand = retryCategory ? `/更多 ${retryCategory.name} ${selection.page}` : `/更多 分类 ${selection.page}`;
  const backToProfile = { label: '返回资料', command: '/我的资料' };
  const sendFailure = () => message.send(
      buildBubble({
        isPrivate,
        bid,
        title: '仙途百事',
        sections: [{ lines: ['状态：导航加载失败，请稍后重试。'] }],
        footer: [
          [
            { label: '重试', command: retryCommand },
            { label: '指令大全', command: COMMAND_TABLE_ENTRY }
          ],
          [backToProfile]
        ]
      })
    );
  let access;

  try {
    const result = await runRobotBusiness(e, 'navigation.more', {}, parseBackendNavigation, parentNext, async () => {
      await sendFailure();
    });

    if (result.handled) {
      return;
    }
    access = result.data;
  } catch {
    await sendFailure();

    return;
  }
  const visibleCommands = access.registered ? [...access.moreVisibleCommands, ...access.foldVisibleCommands] : access.moreVisibleCommands;
  const { categories } = App(visibleCommands).data;
  const category = categories.find(item => item.name === selection.category);
  const md = Format.createMarkdown();
  const roots = categories.filter(item => !item.parent);

  const addEntry = (label: string, description: string, command: string) => {
    md.addBlockquote(
      section({
        title: label,
        lines: [`说明：${description}`],
        actions: [{ label: command.startsWith('/更多 ') || command === COMMAND_TABLE_ENTRY ? '查看目录' : '打开', command, autoEnter: false }]
      })
    ).addNewline();
  };

  if (!category) {
    if (selection.category) {
      md.addText('状态：该分类暂不可用，请从下方选择。');
      md.addNewline();
    }
    const entries = [
      { label: '指令大全', description: '按玩法查找指令和参数', command: COMMAND_TABLE_ENTRY },
      ...roots.map(item => ({ label: item.displayName ?? item.name, description: item.description, command: `/更多 ${item.name}` }))
    ];
    const total = Math.max(1, Math.ceil(entries.length / ROOT_PAGE_SIZE));
    const current = selection.category ? 1 : Math.min(selection.page, total);

    for (const item of entries.slice((current - 1) * ROOT_PAGE_SIZE, current * ROOT_PAGE_SIZE)) {
      addEntry(item.label, item.description, item.command);
    }
    if (roots.length === 0) {
      md.addText('状态：暂无已开放的玩法分类。');
    }
    const { url } = getOfficialGroupButton();

    await message.send(
      FormatGui({
        isPrivate,
        bid,
        title: '仙途百事',
        header: [
          { label: '安全中心', command: '/安全中心' },
          { label: '登录', command: '/登录' }
        ],
        content: md,
        nav: total > 1 ? { current, total, command: '/更多 分类 {page}', autoEnter: false } : undefined,
        footer: [
          [
            { label: '我的设置', command: '/我的设置' },
            { label: '任务设置', command: '/任务设置' }
          ],
          [backToProfile]
        ],
        includePinnedGroup: false,
        keyboard: [
          ...(url ? [{ label: '加入群聊', command: url, type: 'link' as const }] : []),
          { label: '加入频道', command: 'https://pd.qq.com/s/b5peky32q', type: 'link' }
        ]
      })
    );
  } else {
    const total = Math.max(1, Math.ceil(category.entries.length / MORE_PAGE_SIZE));
    const current = Math.min(selection.page, total);
    const parent = categories.find(item => item.name === category.parent);
    const rootPage = Math.floor((roots.findIndex(item => item.name === (parent?.name ?? category.name)) + 1) / ROOT_PAGE_SIZE) + 1;

    for (const entry of category.entries.slice((current - 1) * MORE_PAGE_SIZE, current * MORE_PAGE_SIZE)) {
      addEntry(entry.label, entry.description, entry.command);
    }
    void message.send(
      FormatGui({
        isPrivate,
        bid,
        title: category.displayName ?? category.name,
        content: md,
        header: categories
          .filter(item => category.parent && item.parent === category.parent && item.name !== category.name)
          .map(item => ({ label: item.displayName ?? item.name, command: `/更多 ${item.name}` })),
        footer: [
          parent
            ? {
                label: `返回${parent.displayName ?? parent.name}`,
                command: `/更多 ${parent.name}`
              }
            : { label: '返回更多', command: rootPage > 1 ? `/更多 分类 ${rootPage}` : '/更多' }
        ],
        nav: total > 1 ? { current, total, command: `/更多 ${category.name} {page}`, autoEnter: false } : undefined
      })
    );
  }
});
