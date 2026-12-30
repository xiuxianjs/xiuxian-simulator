import { routine, partOfRoutine } from './routine';
import { errands, errandsBubble } from './errands';
import { parseTabKey } from './parseTab';
import { commandText } from '@src/utils/commandPrefix';
import { markdownButtonLabel } from '@src/utils/buttonLabel';
import { sendTaskPanelSubscriptionReminder } from './subscriptionReminder';
import { measureTransportStage } from '@src/utils/transportTiming';
import { useMessage } from '@src/utils/useMessage';
/**
 * 任务面板指令入口
 * 展示任务面板文本与操作按钮
 */
import { parseRobotTaskPanel } from '@src/api/bot/task-panel-view';
import type { TaskPanelItemView } from '@src/api/schemas/task-panel-view';
import { selects } from '@src/response/config';
import { runRobotBusiness } from '@src/response/robotBusiness';
import { TAB_REGISTRY } from '@src/response/taskPanel/constants';
import { FormatGui } from '@src/utils/messageHelper';
import { Format, logger, onResponse, useEvent } from 'alemonjs';

/**
 * 构建 QQ 端文本消息
 * @param tabName Tab 名称
 * @param items 条目列表
 * @returns Format Markdown 对象
 */
const addTabNavigation = (md: ReturnType<typeof Format.createMarkdown>, tabs: Array<{ label: string; selected?: boolean; command: string }>) => {
  for (let index = 0; index < tabs.length; index += 3) {
    const row = tabs.slice(index, index + 3);

    row.forEach((tab, rowIndex) => {
      if (rowIndex > 0) {
        md.addText(' ');
      }
      md.addButton(markdownButtonLabel(tab.label, tab.selected), { data: commandText(tab.command), autoEnter: false });
    });
    md.addNewline();
  }
  md.addNewline();
};

const buildQQContent = (
  tabName: string,
  items: TaskPanelItemView[],
  tabs: Array<{ label: string; selected?: boolean; command: string }>
): ReturnType<typeof Format.createMarkdown> => {
  const md = Format.createMarkdown();

  addTabNavigation(md, tabs);
  md.addText(tabName);
  md.addNewline();
  md.addNewline();

  if (items.length === 0) {
    md.addText('本页暂无待办');

    return md;
  }

  const statusIcon: Record<string, string> = {
    ACTIONABLE: '●',
    IN_PROGRESS: '●',
    COMPLETED: '✓',
    UNAVAILABLE: '○',
    ERROR: '▲'
  };

  let routineShown = false;

  for (const item of items) {
    const icon = statusIcon[item.status] ?? '○';

    const itemMd = Format.createMarkdown().addText(`${icon} ${item.label} — ${item.statusText}`);

    if (item.command && partOfRoutine(item.command)) {
      if (!routineShown) {
        itemMd.addNewline().addButton(markdownButtonLabel(routine.label), { data: commandText(routine.command) });
        routineShown = true;
      }
    } else if (item.command) {
      itemMd.addNewline();
      itemMd.addButton(markdownButtonLabel(item.actionLabel ?? item.label), { data: commandText(item.command) });
      for (const option of item.options ?? []) {
        itemMd.addText(' ');
        itemMd.addButton(markdownButtonLabel(option.label), { data: commandText(option.command) });
      }
    }
    md.addBlockquote(itemMd);
  }

  return md;
};

const response = onResponse(selects, (e, next) => measureTransportStage(
    'route.task-panel',
    async () => {
      if (e.__res) {
        const [, parentNext] = useEvent();

        parentNext();

        return;
      }
      const text = String(e.MessageText ?? '')
        .trim()
        .replace(/^(!|！|\/|#|＃)\s*/, '');

      /** 匹配 "任务面板" 或 "修仙面板" 开头的指令 */
      const panelMatch = text.match(/^(?:任务面板|修仙面板|我的任务)(?:\s+(.+))?$/);

      if (!panelMatch) {
        next();

        return;
      }

      const bid = e.UserId;
      const [message] = useMessage();
      const isPrivate = e.isPrivate ?? false;
      const [, parentNext] = useEvent();
      const tab = panelMatch[1]?.trim() ?? '';
      const pending = tab.match(/^待办(?:\s+(\d+))?$/);
      const page = Number(pending?.[1] ?? 1);
      const known = TAB_REGISTRY.find(item => item.key === parseTabKey(tab));
      const refresh = pending
        ? Number.isSafeInteger(page) && page > 1
          ? `${errands.command} ${page}`
          : errands.command
        : known
          ? `/任务面板 ${known.name}`
          : '/任务面板';
      const failure = async (reason: string) => {
        const md = Format.createMarkdown().addText(reason);

        await message.send(
          FormatGui({
            isPrivate,
            bid,
            title: '任务面板',
            content: md,
            footer: [{ label: '重新查看', command: refresh }, pending ? { label: '返回任务面板', command: '/任务面板' } : { label: '返回主页', command: '/我' }]
          })
        );
      };
      const response = await runRobotBusiness(
        e,
        'task-panel.view',
        pending ? { tab: '待办', bubbleOnly: true } : { tab },
        parseRobotTaskPanel,
        parentNext,
        reply => failure(reply.text)
      ).catch(async error => {
        logger.error('任务面板查询失败:', error);
        await failure('任务进度暂未获取，请刷新核对。');

        return { handled: true as const };
      });

      if (response.handled) {
        return;
      }
      if (pending && response.data.errands) {
        await message.send(errandsBubble(response.data, page, { bid, isPrivate }));

        return;
      }
      const { tabs, defaultTabKey, requestedTab } = response.data;
      const parsedKey = requestedTab || null;

      /** 过滤不可见的 Tab（visible !== false 的保留） */
      const hiddenTabKeys = new Set<string>(tabs.filter(t => t.visible === false).map(t => t.tabKey));
      const visibleTabRegistry = TAB_REGISTRY.filter(tab => tabs.some(row => row.tabKey === tab.key) && !hiddenTabKeys.has(tab.key));

      /** 解析目标 Tab（未匹配到则使用动态首 Tab） */
      let targetTabKey = parsedKey ?? defaultTabKey;

      /** 如果目标 Tab 被隐藏，回退到第一个可见 Tab */
      const targetTab = tabs.find(t => t.tabKey === targetTabKey);

      if (!targetTab || targetTab.visible === false) {
        const firstVisibleTab = tabs.find(t => t.visible !== false);

        targetTabKey = firstVisibleTab?.tabKey ?? '';
      }

      const currentTab = tabs.find(t => t.tabKey === targetTabKey && t.visible !== false);

      if (!currentTab) {
        const md = Format.createMarkdown();

        md.addText('当前没有开放的任务分类。');

        void message.send(FormatGui({ isPrivate, bid, title: '任务面板', content: md }));

        return;
      }

      /** 过滤可见条目 */
      const visibleItems = currentTab.items.filter(item => item.visible);

      {
        /** QQ 端：文本消息 */
        const tabButtons = visibleTabRegistry.map(tab => {
          const name = tabs.find(row => row.tabKey === tab.key)?.tabName ?? tab.name;

          return { label: name, selected: tab.key === currentTab.tabKey, command: `/任务面板 ${tab.commandAlias[0]}` };
        });
        const md = buildQQContent(currentTab.tabName, visibleItems, tabButtons);

        await message.send(
          FormatGui({
            isPrivate,
            bid,
            title: '任务面板',
            content: md,
            footer: pending ? [{ label: '返回任务面板', command: '/任务面板' }] : [errands]
          })
        );
        await sendTaskPanelSubscriptionReminder(e);
      }
    },
    e
  )
);

export default response;
