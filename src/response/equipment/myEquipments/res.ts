import { appendMiddlewareAdvice, appendMiddlewareBlocks } from '@src/response/middlewareReply';
import { adviceRenderer } from '@src/response/feedbackRenderer';
import { equipmentRecoveryTips } from '@src/response/equipmentRecovery';
import { useMessage } from '@src/utils/useMessage';
import { recoveryEffectText } from '@src/api/schemas/resource-recovery';
import { parseBackendEquipped } from '@src/api/bot/equipped-queries';
import { runRobotBusiness } from '@src/response/robotBusiness';
import { selects } from '@src/response/config';
import { formatSetEffectLine } from '@src/response/equipment/setEffectFormat';
import { FormatGui } from '@src/utils/messageHelper';
import { buildBubble } from '@src/response/presentation/bubble';
import { Format, logger, onResponse, useEvent } from 'alemonjs';
/**
 * 我的装备指令
 * 显示玩家所有部位的装备概览
 */
export default onResponse(selects, async e => {
  const [message] = useMessage();
  const bid = e?.UserId;
  const [, next] = useEvent();
  const isPrivate = e.isPrivate ?? false;

  try {
    const result = await runRobotBusiness(
      e,
      'equipment.equipped',
      {},
      parseBackendEquipped,
      next,
      adviceRenderer(async reply => {
        const md = Format.createMarkdown();

        md.addText(reply.text);
        if (reply.quote) {
          md.addBlockquote(Format.createMarkdown().addText(reply.quote));
        }
        appendMiddlewareBlocks(
          md,
          reply.blocks?.filter(block => block.text !== reply.text || block.inlineButtons?.length)
        );
        appendMiddlewareAdvice(md, reply.advice);
        await message.send(FormatGui({ isPrivate, bid, title: '', content: md, footer: reply.buttons.length ? reply.buttons : undefined }));
      })
    );

    if (result.handled) {
      return;
    }
    const data = result.data;
    const equippedSlots = data.slots;
    const playerName = data.playerName === '' ? '未知玩家' : (data.playerName ?? '未知玩家');

    const sections: { title?: string; lines: (string | { bold: string })[]; actions?: { label: string; command: string }[]; plain?: boolean }[] = [];
    const tipSections = (tips: ReturnType<typeof equipmentRecoveryTips>) => {
      return tips.map(tip => ({
        lines: [tip.description],
        actions: [{ label: tip.command.replace(/^\//, ''), command: tip.command }]
      }));
    };

    if (equippedSlots.length === 0) {
      sections.push({ plain: true, lines: ['暂无装备类型数据'] });
      sections.push(...tipSections(equipmentRecoveryTips('equipment.equipped', '暂无装备类型数据')));
    } else {
      equippedSlots.forEach(slot => {
        const { type, item: equippedItem } = slot;
        const lineText = equippedItem ? `${type.name}：${equippedItem.equipment.name}` : `${type.name}：未装备`;

        sections.push({
          lines: [lineText],
          ...(equippedItem
            ? {
                actions: [
                  { label: '详情', command: `/我的${type.name}` },
                  { label: '卸下', command: `/卸下 ${type.name}` }
                ]
              }
            : {})
        });
      });
    }

    if (data.sets.length > 0) {
      sections.push({ title: '套装效果', lines: [] });
      for (const setInfo of data.sets) {
        const effText = setInfo.effects.map(e => formatSetEffectLine(e.effect, e.active)).join('\n');
        const lines: string[] = [`${setInfo.name ?? '未知套装'}（${setInfo.count}件）：`, ...effText.split('\n')];

        if (setInfo.recoveryEffects?.length) {
          lines.push('资源恢复固有效果', ...setInfo.recoveryEffects.flatMap(effect => [recoveryEffectText(effect), effect.conditionText]));
        }
        sections.push({ lines });
      }
    }

    void message.send(
      buildBubble({
        isPrivate,
        bid,
        title: `${playerName}的装备`,
        sections,
        footer: [
          { label: '属性面板', command: '/属性面板' },
          { label: '一键装备', command: '/一键装备' },
          { label: '升级装备', command: '/升级装备' },
          { label: '精炼装备', command: '/精炼装备' },
          { label: '一键分解预览', command: '/一键分解装备' },
          ...(data.canUseFifthLayerFeature ? [{ label: '模板', command: '/战斗模板' }] : []),
          { label: '储物袋', command: '/我的储物袋 装备' }
        ]
      })
    );
  } catch (error) {
    logger.error('获取装备信息失败:', error);
    const md = Format.createMarkdown();

    md.addText('获取装备信息失败，请稍后重试');
    appendMiddlewareAdvice(md, equipmentRecoveryTips('equipment.equipped', '获取装备信息失败，请稍后重试'));

    void message.send(FormatGui({ isPrivate, bid, title: '', content: md }));
  }
});
