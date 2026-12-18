import { runRobotBusiness } from '@src/response/robotBusiness';
import { parseQueryParams, parseRobotGlossaryView } from '@src/api/bot/glossary-robot-query';
import { useMessage } from '@src/utils/useMessage';
import { selects } from '@src/response/config';
import { buildBubble, type BubbleSection } from '@src/response/presentation';
import { isPrivateEvent } from '@src/utils/privateEvent';
import { onResponse, useEvent } from 'alemonjs';
import { glossaryBack, glossaryCategory, glossaryEdit, glossaryEntry, glossarySearch } from '../view';

export default onResponse(selects, async e => {
  const [message] = useMessage();
  const [, next] = useEvent();
  const { keyword, page, searchReference } = parseQueryParams(e.MessageText ?? '');
  const searching = Boolean(keyword ?? searchReference);
  const frame = { isPrivate: isPrivateEvent(e), bid: e.UserId, title: searching ? '词典 · 搜索' : '词典', bar: false as const };
  const back = searching ? glossaryBack : { label: '返回更多', command: '/更多' };
  const footer = [
    [glossarySearch, glossaryCategory],
    [...glossaryEdit, back]
  ];
  const failure = (expired = false) => message.send(
      buildBubble({
        ...frame,
        sections: [
          {
            lines: [expired ? '状态：搜索已失效，请重新输入关键词。' : '状态：词典暂时无法加载，请稍后再试。'],
            actions: !searching ? [{ label: '重试', command: `/词典 p${Number.isSafeInteger(page) && page > 0 ? page : 1}` }] : undefined
          }
        ],
        footer: [[glossarySearch, glossaryCategory], [back]]
      })
    );
  let loaded;

  try {
    loaded = await runRobotBusiness(
      e,
      'glossary.query',
      { keyword: keyword ?? '', category: '', page, ...(searchReference ? { searchReference } : {}) },
      value => parseRobotGlossaryView(value, searching ? 'search' : 'browse'),
      next,
      async reply => {
        await failure(reply.text === '搜索已失效，请重新输入关键词');
      }
    );
  } catch {
    await failure();

    return;
  }
  if (loaded.handled) { return; }

  const view = loaded.data;

  if (view.exact) {
    const entry = view.exact;
    const lines = [`分类：${entry.category}`, `释义：${entry.content}`, `作者：${entry.authorName}`];

    if (entry.editCount > 0) {
      lines.push(`编辑：${entry.editCount}次`);
      if (entry.lastEditorName) { lines.push(`最后编辑：${entry.lastEditorName}`); }
    }
    await message.send(
      buildBubble({
        ...frame,
        title: '词条详情',
        sections: [{ title: entry.keyword, lines }],
        footer: [
          [glossarySearch, { label: '查看所属分类', command: `/词典分类 ${entry.category}` }],
          [...glossaryEdit, glossaryBack]
        ]
      })
    );

    return;
  }

  const result = view.page!;
  const sections: BubbleSection[] = [];

  if (!searching) {
    sections.push({ plain: true, lines: ['最近词条'] });
  } else {
    sections.push({ plain: true, lines: [result.total > 0 ? `状态：找到 ${result.total} 条匹配词条。` : '状态：未找到匹配结果。'] });
  }
  if (result.entries.length === 0 && (!searching || result.total > 0)) {
    sections.push({ lines: [result.total > 0 ? '状态：本页暂无词条。' : '状态：词典暂无内容。'] });
  }
  if (searching && !view.searchReference && result.totalPages > 1) {
    sections.push({ lines: ['状态：搜索翻页暂不可用，请重新输入关键词。'] });
  }
  sections.push(...result.entries.map(glossaryEntry));
  await message.send(
    buildBubble({
      ...frame,
      sections,
      nav:
        result.totalPages > 1 && (!searching || view.searchReference)
          ? {
              current: result.currentPage,
              total: result.totalPages,
              count: result.total,
              command: searching ? `/词典 续查 ${view.searchReference} p{page}` : '/词典 p{page}',
              autoEnter: false
            }
          : undefined,
      footer
    })
  );
});
