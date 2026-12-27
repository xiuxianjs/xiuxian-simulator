import { markdownButtonLabel } from '@src/utils/buttonLabel';
import { selectedInstance } from './instance';
import { giftStateLines } from '../giftState';
import { appendMiddlewareAdvice, appendMiddlewareBlocks } from '@src/response/middlewareReply';
import { adviceRenderer } from '@src/response/feedbackRenderer';
import { equipmentRecoveryTips } from '@src/response/equipmentRecovery';
import { useMessage } from '@src/utils/useMessage';
/**
 * 装备分类处理器
 * 路由:
 *   /储物袋 装备 - 显示装备类型按钮（动态）
 *   /储物袋 装备 武器 - 显示武器列表
 *   /储物袋 装备 武器 2 - 显示武器第2页
 *
 * 注意：装备仍使用 userEquipments 表，暂未迁移到 userItems
 */

import { EMPTY_STRING, ZERO_VALUE as EMPTY_TOTAL } from '@src/constants';
import { runRobotBusiness } from '@src/response/robotBusiness';
import { parseRobotStorageEquipment } from '@src/api/bot/queries';
import { selects } from '@src/response/config';
import { FormatGui } from '@src/utils/messageHelper';
import { section } from '@src/response/presentation/sections';
import { Format, logger, onResponse, useEvent } from 'alemonjs';
import { renderPrimaryTabs, renderSubTabs } from '../tabs';
import { equipmentItemActions, equipmentPageActions } from '../capabilities';

const response = onResponse(selects, async e => {
  const [message] = useMessage();
  const bid = e?.UserId;
  const isPrivate = e.isPrivate ?? false;

  try {
    const choose = /\s分类\s*$/.test(e.MessageText);
    const args = (e.MessageText ?? EMPTY_STRING)
      .replace(/\s+(?:分类|详情\s+[1-9]\d*)\s*$/, '')
      .replace(/\s+操作(?=\s|$)/, '')
      .replace(/^(!|！|\/|#|＃)?(我的)?(储物袋|背包)\s+装备\s*/, EMPTY_STRING)
      .trim()
      .split(/\s+/)
      .filter(Boolean);
    const [, parentNext] = useEvent();
    const response = await runRobotBusiness(
      e,
      'storage.equipment',
      { args, compact: true },
      parseRobotStorageEquipment,
      parentNext,
      adviceRenderer(async reply => {
        const md = Format.createMarkdown().addText(reply.text);

        if (reply.quote) {
          md.addBlockquote(Format.createMarkdown().addText(reply.quote));
        }
        appendMiddlewareBlocks(
          md,
          reply.blocks?.filter(block => block.text !== reply.text || block.inlineButtons?.length)
        );
        appendMiddlewareAdvice(md, reply.advice);

        await message.send(
          FormatGui({
            isPrivate,
            bid,
            header: [
              { label: '装备分类', command: '/储物袋 装备 分类' },
              { label: '返回', command: '/储物袋' }
            ],
            content: md,
            footer: reply.buttons.length ? reply.buttons : undefined
          })
        );
      })
    );

    if (response.handled) {
      return;
    }
    const result = { data: response.data };
    const page = response.data.page;
    const equipmentType = response.data.requestedType;

    const baseCommand = equipmentType ? `/储物袋 装备 ${equipmentType}` : '/储物袋 装备';

    if (/\s+操作(?:\s|$)/.test(e.MessageText ?? '')) {
      const md = Format.createMarkdown().addText('选择批量操作；分解前会展示本批收益并要求确认，每次最多300件。');

      if (equipmentPageActions(result.data.capabilities).length === 0) {
        md.addNewline().addText('当前没有可用批量入口');
        appendMiddlewareAdvice(md, equipmentRecoveryTips('storage.equipment', '暂无批量操作'));
      }

      void message.send(
        FormatGui({
          isPrivate,
          bid,
          title: '装备 · 批量处理',
          content: md,
          footer: [...equipmentPageActions(result.data.capabilities), { label: '返回装备', command: baseCommand }]
        })
      );

      return;
    }

    const { types, activeType, total, totalPages, items } = result.data;
    const md = Format.createMarkdown();

    if (choose) {
      renderPrimaryTabs(md, '装备');
      renderSubTabs(
        md,
        types.map(t => ({ label: t, command: '/储物袋 装备 ' + t })),
        activeType ?? undefined
      );
      await message.send(
        FormatGui({
          isPrivate,
          bid,
          title: '装备分类',
          content: md,
          footer: [
            { label: '我的装备', command: '/我的装备' },
            { label: '返回储物袋', command: '/储物袋' }
          ]
        })
      );

      return;
    }
    const current = '/储物袋 装备 ' + activeType + ' ' + page;
    const item = selectedInstance(items, e.MessageText);

    if (item !== undefined) {
      if (item) {
        const ops = equipmentItemActions({ ...item, capabilities: item.capabilities.filter(c => ['lock', 'unlock', 'decompose'].includes(c.kind)) });

        if (item.canUpgrade) { ops.push({ label: '精炼', command: '/精炼装备 ' + item.id }); }
        const [catalog] = equipmentItemActions({ ...item, capabilities: item.capabilities.filter(c => c.kind === 'viewDetail') });

        md.addBlockquote(
          section({
            title: item.displayName,
            id: item.id,
            lines: ['品级：' + item.displayGrade + ' · ' + item.displayEquipmentType, ...giftStateLines(item.giftState), ...item.attributeParts],
            actions: ops
          })
        );
        if (catalog) { md.addNewline().addButton(markdownButtonLabel('图鉴'), { data: catalog.command }); }
      } else { md.addText('装备已移动或列表已变化，请返回重新选择'); }
      await message.send(FormatGui({ isPrivate, bid, title: '装备详情', content: md, footer: [{ label: '返回装备', command: current }] }));

      return;
    }
    if (!activeType) {
      md.addText('暂无装备类型');
      appendMiddlewareAdvice(md, equipmentRecoveryTips('storage.equipment', '暂无装备类型'));

      void message.send(
        FormatGui({
          isPrivate,
          bid,
          title: '',
          header: [
            { label: '装备分类', command: '/储物袋 装备 分类' },
            { label: '返回', command: '/储物袋' }
          ],
          content: md
        })
      );

      return;
    }

    // 如果总数为0，显示暂无物品
    if (total === EMPTY_TOTAL) {
      md.addText('该类型暂无装备');
      appendMiddlewareAdvice(md, equipmentRecoveryTips('storage.equipment', '该类型暂无装备'));

      void message.send(
        FormatGui({
          isPrivate,
          bid,
          title: '',
          header: [
            { label: '装备分类', command: '/储物袋 装备 分类' },
            { label: '返回', command: '/储物袋' }
          ],
          content: md
        })
      );

      return;
    }

    if (items.length === 0) {
      md.addText(`本页暂无装备，当前分类共 ${total} 件`);
      appendMiddlewareAdvice(md, equipmentRecoveryTips('storage.equipment', '当前页无记录'));
    }

    let hasUnavailableItem = false;

    // 格式化装备显示，添加快捷按钮和属性
    items.forEach(item => {
      const lines = [`品级：${item.displayGrade} · 类型：${item.displayEquipmentType}`];

      lines.push(...giftStateLines(item.giftState));
      for (let i = 0; i < item.attributeParts.length; i += 2) {
        lines.push(item.attributeParts.slice(i, i + 2).join(' · '));
      }
      const actions = equipmentItemActions({ ...item, capabilities: item.capabilities.filter(c => c.kind === 'equip') });

      if (item.canUpgrade) { actions.push({ label: '升级', command: '/升级装备 ' + item.id }); }
      if (item.capabilities.some(c => c.kind === 'viewDetail')) { actions.push({ label: '详情', command: current + ' 详情 ' + item.id }); }
      if (!actions.length) {
        lines.push('· 当前没有可用操作');
        hasUnavailableItem = true;
      }
      md.addBlockquote(section({ title: item.displayName, id: item.id, lines, actions }));
      md.addNewline();
    });

    if (hasUnavailableItem) {
      appendMiddlewareAdvice(md, equipmentRecoveryTips('storage.equipment', '暂无可用操作'));
    }

    // 操作按钮放入 bar

    void message.send(
      FormatGui({
        isPrivate,
        bid,
        title: '储物袋 · ' + activeType,
        header: [
          { label: '装备分类', command: '/储物袋 装备 分类' },
          { label: '回收', command: '/回收 装备' }
        ],
        content: md,
        nav: {
          current: page,
          total: totalPages,
          command: `/储物袋 装备 ${activeType} {page}`
        },
        footer: [{ label: '批量处理', command: `${baseCommand} 操作` }]
      })
    );
  } catch (error) {
    logger.error('装备分类处理失败:', error);
    const md = Format.createMarkdown();

    md.addText('查询装备失败，请稍后重试');
    appendMiddlewareAdvice(md, equipmentRecoveryTips('storage.equipment', '查询失败'));

    void message.send(
      FormatGui({
        isPrivate,
        bid,
        header: [
          { label: '装备分类', command: '/储物袋 装备 分类' },
          { label: '返回', command: '/储物袋' }
        ],
        content: md
      })
    );
  }
});

export default response;
