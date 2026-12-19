import { MATERIAL_BAG_GROUPS, PROP_BAG_GROUPS } from '@src/constants/inventoryBagGroups';
import { commandText } from '@src/utils/commandPrefix';
import { markdownButtonLabel } from '@src/utils/buttonLabel';
/**
 * 储物袋通用 tab 导航组件
 * 一级分类使用底部按钮（footer），二级子类使用内联 markdown 按钮
 */
import type { GuiButton } from '@src/utils/messageHelper';
import type { FormatMarkDown } from 'alemonjs';

export const bagSearchButton: GuiButton = { label: '搜索', command: '/储物袋 搜索 ', autoEnter: false };

/** 一级分类定义；鱼实例复用统一储物袋入口，另走渔获实例页。 */
const PRIMARY_TABS_ROW1: GuiButton[] = [
  { label: '道具', command: '/储物袋 道具 丹药' },
  { label: '材料', command: '/储物袋 材料 草药' },
  { label: '装备', command: '/储物袋 装备' },
  { label: '渔获', command: '/储物袋 渔获', autoEnter: false }
];

const PRIMARY_TABS_ROW2: GuiButton[] = [
  { label: '天工', command: '/储物袋 天工' },
  { label: '功法', command: '/储物袋 功法' },
  { label: '本命', command: '/储物袋 本命' },
  { label: '礼盒', command: '/储物袋 礼盒' }
];

/**
 * 创建一级分类按钮（放在 FormatGui 的 footer 中）
 * 一级分类分两行，每行4个，页脚另有主页入口。
 */
export function createPrimaryTabsBar(selected?: string): GuiButton[][] {
  return [[...(selected ? [] : [bagSearchButton, { label: '物品回收', command: '/回收' }]), { label: '返回我的主页', command: '/我' }]];
}

export function renderPrimaryTabs(md: FormatMarkDown, selected?: string) {
  [PRIMARY_TABS_ROW1, PRIMARY_TABS_ROW2].forEach(row => {
    row.forEach((tab, index) => {
      if (index > 0) {
        md.addText(' ');
      }
      md.addButton(markdownButtonLabel(tab.label, selected !== undefined && tab.label === selected), {
        data: commandText(tab.command ?? ''),
        autoEnter: false
      });
    });
    md.addNewline();
  });
  md.addNewline();
}

/**
 * 将二级子类 tabs 渲染为内联 markdown 按钮
 * @param md FormatMarkDown 对象
 * @param tabs 二级 tab 列表
 */
export function renderSubTabs(md: FormatMarkDown, tabs: Array<{ label: string; command: string }>, selected?: string) {
  for (const tab of tabs) {
    md.addButton(markdownButtonLabel(tab.label, tab.label === selected), { data: commandText(tab.command), autoEnter: false });
    md.addText(' ');
  }
  md.addNewline();
}

export const PROP_SUB_TABS = ['丹药', '礼物', ...PROP_BAG_GROUPS.map(([, label]) => label)].map(label => ({
  label,
  command: `/储物袋 道具 ${label}`
}));

export const MATERIAL_SUB_TABS = ['草药', ...MATERIAL_BAG_GROUPS.map(([, label]) => label)].map(label => ({
  label,
  command: `/储物袋 材料 ${label}`
}));

export function renderInventoryTabs(md: FormatMarkDown, category: 'prop' | 'material', selected: string) {
  const tabs = category === 'prop' ? PROP_SUB_TABS : MATERIAL_SUB_TABS;
  const firstRow = category === 'prop' ? 4 : 3;

  renderSubTabs(md, tabs.slice(0, firstRow), selected);
  renderSubTabs(md, tabs.slice(firstRow), selected);
}

/** 功法二级 tabs */
export const SKILL_SUB_TABS = [
  { label: '全部', command: '/储物袋 功法' },
  { label: '战技', command: '/储物袋 功法 战技' },
  { label: '神通', command: '/储物袋 功法 神通' },
  { label: '被动技', command: '/储物袋 功法 被动技' }
];
