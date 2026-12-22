import { commandText } from '@src/utils/commandPrefix';
import { markdownButtonLabel } from '@src/utils/buttonLabel';
import { detailRecoveryTips } from '@src/response/detailRecovery';
import { parseItemDetail } from '@src/api/bot/item-detail-queries';
import { loadFinalBusiness } from '@src/response/finalBusiness';
import { useEvent } from 'alemonjs';
import { useMessage } from '@src/utils/useMessage';
import App from '@src/response-apps/itemDetail/app';
import { selects } from '@src/response/config';
import type { EncyclopediaDetailFacts } from '@src/api/schemas/encyclopedia';
import type { BubbleSection } from '@src/response/presentation/sections';
import { buildBubble } from '@src/response/presentation/bubble';
import { onResponse } from 'alemonjs';

/** 物品详情指令：通过名称查看物品/装备模板/功法模板信息 */

// ==================== 常量 ====================

const COMMAND_PREFIX = /^(!|！|\/|#|＃)?物品详情\s*/;

// ==================== 主指令 ====================

function detailViewSections(facts: EncyclopediaDetailFacts): BubbleSection[] {
  const sections: BubbleSection[] = [];
  let plainLines: string[] = [];
  const flush = () => {
    if (plainLines.length) {
      sections.push({ plain: true, lines: [...plainLines] });
      plainLines = [];
    }
  };

  for (const block of facts.view) {
    switch (block.kind) {
      case 'text':
        plainLines.push(block.text ?? '');
        break;
      case 'newline':
        break;
      case 'quote':
        flush();
        sections.push({ lines: (block.text ?? '').split('\n') });
        break;
      case 'source':
        flush();
        sections.push({ lines: [block.text ?? ''], ...(block.command ? { actions: [{ label: '前往', command: block.command }] } : {}) });
        break;
    }
  }
  flush();

  return sections;
}
export default onResponse(selects, async e => {
  const [, next] = useEvent();
  const [message] = useMessage();
  const bid = e?.UserId;
  const isPrivate = e.isPrivate ?? false;
  const raw = (e.MessageText ?? '').trim().replace(COMMAND_PREFIX, '').trim();

  const input = raw;
  const match = input.match(/^(道具|材料|物品|装备|天工|功法)\s+(\d+)$/);
  const categories: Record<string, 'item' | 'equipment' | 'profession_tool' | 'skill_book'> = {
    道具: 'item',
    材料: 'item',
    物品: 'item',
    装备: 'equipment',
    天工: 'profession_tool',
    功法: 'skill_book'
  };
  const query = match ? { category: categories[match[1]], entryId: Number(match[2]) } : { name: input };
  const business = await loadFinalBusiness(e, next, 'items.detail', query, value => parseItemDetail(value, query));

  if (business.handled) {
    return;
  }
  const uid = e.uid as number;
  const result = await App({ load: business.load, bid, uid, rawInput: raw });

  const tipSections = (tips: ReturnType<typeof detailRecoveryTips>) => {
    return tips.map(tip => ({ lines: [tip.description], actions: [{ label: tip.command.replace(/^\//, ''), command: tip.command }] }));
  };

  if (result.code === 'NO_INPUT') {
    const sections = [
      { plain: true, lines: ['请输入物品名称'], actions: [{ label: markdownButtonLabel('储物袋'), command: commandText('储物袋') }] },
      ...tipSections(detailRecoveryTips('items.detail', '缺少参数'))
    ];

    void message.send(buildBubble({ isPrivate, bid, title: '物品详情', sections }));

    return;
  }
  if (result.code === 'LOAD_FAILED') {
    const sections = [{ plain: true, lines: [result.data.message] }, ...tipSections(detailRecoveryTips('items.detail', '查询失败'))];

    void message.send(buildBubble({ isPrivate, bid, title: '物品详情', sections }));

    return;
  }
  const { itemRow, equipRow, professionToolRow, sbRow, facts } = result.data;
  let sections: import('@src/response/presentation/sections').BubbleSection[];

  if (itemRow) {
    sections = detailViewSections(facts.item);
  } else if (equipRow) {
    sections = detailViewSections(facts.equipment);
  } else if (professionToolRow) {
    sections = detailViewSections(facts.profession_tool);
  } else if (sbRow) {
    sections = detailViewSections(facts.skill_book);
  } else {
    sections = [
      { plain: true, lines: [match ? `未找到${match[1]}模板（编号 ${match[2]}）` : '未找到匹配结果', '请检查名称是否正确'] },
      ...tipSections(detailRecoveryTips('items.detail', '未找到模板'))
    ];
  }

  if (result.data.matches.length > 1) {
    const labels = { item: '物品', equipment: '装备', profession_tool: '天工', skill_book: '功法' } as const;

    sections.push({ plain: true, lines: ['存在跨分类同名模板，可按分类查看：'] });
    for (const entry of result.data.matches) {
      sections.push({
        lines: [`${labels[entry.category]}：${entry.name}（模板编号 ${entry.id}），此处查询模板信息，不代表本人持有该实例`],
        actions: [{ label: `/物品详情 ${labels[entry.category]} ${entry.id}`.slice(1), command: `/物品详情 ${labels[entry.category]} ${entry.id}` }]
      });
    }
  }

  void message.send(buildBubble({ isPrivate, bid, title: '物品详情', sections }));
});
