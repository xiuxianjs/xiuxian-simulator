import { displayCommandText, hasCommandPrefix, internalCommandText } from '@src/utils/commandPrefix';
import { appendMiddlewareAdvice, appendMiddlewareBlocks } from '@src/response/middlewareReply';
import { adviceRenderer } from '@src/response/feedbackRenderer';
import { equipmentRecoveryTips } from '@src/response/equipmentRecovery';
import { parseRobotEquipmentBatchQuery, parseBackendEquipmentBatchDecompose } from '@src/api/bot/equipment-batch-decompose';
import { runRobotBusiness } from '@src/response/robotBusiness';
import type { RobotMiddlewareReply } from '@src/api/bot/middleware-entry';
import { useMessage } from '@src/utils/useMessage';
/**
 * 一键分解装备指令处理器
 * 指令格式:
 *   /一键分解装备            → 展示品级选择面板
 *   /一键分解装备 全部        → 预览待分解内容，需确认
 *   /一键分解装备 <品级名>    → 预览待分解内容，需确认
 */
import { selects } from '@src/response/config';
import type { GuiButton } from '@src/utils/messageHelper';
import { FormatGui } from '@src/utils/messageHelper';
import { buildBubble } from '@src/response/presentation/bubble';
import { Format, logger, onResponse, useSubscribe, useEvent } from 'alemonjs';

const COMMAND_KEYWORD = '一键分解装备';

/** 确认超时时间（毫秒） */
const CONFIRM_TIMEOUT_MS = 60 * 1000;

/** 分解明细最大展示条数 */
const MAX_DETAIL_DISPLAY = 20;

const response = onResponse(selects, async e => {
  const [message] = useMessage();
  const [subscribe] = useSubscribe(selects);
  const bid = e?.UserId;
  const [, parentNext] = useEvent();
  const isPrivate = e.isPrivate ?? false;

  const feedback = adviceRenderer(async (reply: RobotMiddlewareReply) => {
    const [msg] = useMessage();
    const md = Format.createMarkdown();

    const plainBlocks = (reply.blocks ?? []).filter(block => !block.quoted && !block.inlineButtons?.length);

    if (!plainBlocks.length || plainBlocks.map(block => block.text).join('') !== reply.text) {
      md.addText(reply.text);
    }
    for (const block of plainBlocks) {
      if (/^\n+$/.test(block.text)) {
        for (const _ of block.text) {
          md.addNewline();
        }
      } else {
        md.addText(block.text);
      }
    }
    if (reply.quote) {
      md.addBlockquote(Format.createMarkdown().addText(reply.quote));
    }
    const extraBlocks = reply.blocks?.filter(block => block.quoted || block.inlineButtons?.length) ?? [];

    appendMiddlewareBlocks(md, extraBlocks);
    appendMiddlewareAdvice(md, reply.advice);
    const footer: GuiButton[][] = [];

    if (reply.buttons.length) {
      footer.push(reply.buttons.slice(0, 1));
      for (let i = 1; i < reply.buttons.length; i += 3) {
        footer.push(reply.buttons.slice(i, i + 3));
      }
    }
    await msg.send(FormatGui({ isPrivate, bid, title: '', content: md, footer }));
  });

  try {
    const rawText = String(e.MessageText ?? '').trim();
    const argPart = rawText.replace(/^(!|！|\/|#|＃)?一键分解装备\s*/, '').trim();

    const result = await runRobotBusiness(
      e,
      'equipment.batch-decompose-query',
      { gradeName: argPart, bindPreview: true },
      parseRobotEquipmentBatchQuery,
      parentNext,
      feedback
    );

    if (result.handled) {
      return;
    }
    const query = result.data;
    const { totalCount } = query.options;
    const sortedGrades = query.options.gradeBreakdown.map(g => ({ id: g.id, name: g.gradeName, level: g.level, count: g.count }));

    if (query.mode === 'choose') {
      const footerRows: GuiButton[][] = [];

      footerRows.push([{ label: `全部 (${totalCount}件)`, command: `/${COMMAND_KEYWORD} 全部` }]);
      for (let i = 0; i < sortedGrades.length; i += 3) {
        const slice = sortedGrades.slice(i, i + 3);

        footerRows.push(slice.map(g => ({ label: `${g.name} (${g.count}件)`, command: `/${COMMAND_KEYWORD} ${g.name}` })));
      }

      void message.send(
        buildBubble({
          isPrivate,
          bid,
          title: '',
          sections: [{ lines: [{ bold: COMMAND_KEYWORD }, '选择分解范围，每次最多分解300件。', '💡 批量分解跳过已升级或精炼、已穿戴和已锁定的装备'] }],
          footer: footerRows
        })
      );

      return;
    }

    const selectedGrade = query.selectedGrade;
    const reference = query.reference;

    if (!reference || !/^r1_[a-z0-9]+_d_[a-z0-9]+_[a-f0-9]{24}$/.test(reference) || [...('/确认分解 ' + reference)].length > 80) {
      await feedback({
        title: '分解预览未完成',
        heading: '',
        text: '未取得原清单编号，请重新预览。',
        buttons: [{ label: '重新预览', command: '/一键分解装备' }],
        advice: []
      });

      return;
    }
    const previewResult = { data: query.preview };

    /** 构建预览信息 */
    const previewLines: (string | { bold: string })[] = [
      { bold: '⚠️ 分解确认' },
      `分解范围：${selectedGrade.name}`,
      `待分解总数：${previewResult.data.totalCount} 件`,
      `本次分解：${previewResult.data.processCount} 件；剩余：${previewResult.data.remainingCount} 件`
    ];

    if (previewResult.data.protectedCount) {
      previewLines.push(`保护：已跳过 ${previewResult.data.protectedCount} 件升级或精炼装备`);
    }
    previewLines.push(
      { bold: '范围内品级分布：' },
      ...previewResult.data.gradeBreakdown.map(gb => `• ${gb.gradeName} ×${gb.count}`),
      `📦 预估获得 矿石精华 ×${previewResult.data.totalYield}`,
      '范围：仅分解本次清单，跳过升级或精炼装备，清单变化需重新预览'
    );

    const confirmFooter = [
      { label: '确认分解', command: '确认分解 ' + reference },
      { label: '取消', command: '取消' }
    ] satisfies GuiButton[];

    previewLines.push(`请在 60 秒内发送 ${displayCommandText('确认分解')} 或 ${displayCommandText('取消')}。`);
    void message.send(buildBubble({ isPrivate, bid, title: '', sections: [{ lines: previewLines }], footer: [confirmFooter] }));
    // 进入订阅等待确认
    const sub = subscribe.mount(
      async (event, next) => {
        const [msg] = useMessage();

        if (!hasCommandPrefix(event.MessageText)) {
          next();

          return;
        }
        const choice = internalCommandText(event.MessageText).trim().replace(/^\//, '');

        if (choice === '确认分解' || choice === '确认分解 ' + reference) {
          clearTimeout(timeout);

          const [, hookNext] = useEvent();
          const result = await runRobotBusiness(
            event,
            'equipment.batch-decompose-confirm-reference',
            { reference },
            parseBackendEquipmentBatchDecompose,
            () => {
              // Subscription next() alone only reactivates it. Continue directly
              // to response routing so the existing outer res consumes __res.
              hookNext(true, true);
              // Continue reactivates the subscription before routing onward.
              subscribe.cancel(sub);
            },
            feedback
          ).catch(async () => {
            const text = '分解结果未获完整确认，请先核对当前装备与产出';

            await feedback({ title: '', heading: '', text, buttons: [], advice: equipmentRecoveryTips('equipment.batch-decompose', text) });

            return { handled: true as const };
          });

          if (result.handled) {
            return;
          }

          /** 构建分解成功信息 */
          const okLines: (string | { bold: string })[] = [
            { bold: '✅ 分解成功' },
            `分解范围：${selectedGrade.name}`,
            `分解数量：${result.data.decomposedCount} 件`
          ];

          if (result.data.remainingCount > 0) {
            okLines.push(`数量过多，本次已分解${result.data.decomposedCount}件，剩余${result.data.remainingCount}件可分解。`);
          }
          const showDetails = result.data.details.slice(0, MAX_DETAIL_DISPLAY);

          okLines.push(
            { bold: '分解明细' },
            ...showDetails.map(detail => `• ${detail.name}(${detail.grade}) → 矿石精华 ×${detail.yield}`),
            ...(result.data.details.length > MAX_DETAIL_DISPLAY ? [`...等共 ${result.data.details.length} 件装备`] : []),
            `📦 共获得 矿石精华 ×${result.data.totalYield}`
          );

          const okFooter = [
            { label: '继续分解', command: `/${COMMAND_KEYWORD} ${argPart}` },
            { label: '查看储物袋', command: '/我的储物袋 装备' }
          ];

          void msg.send(buildBubble({ isPrivate, bid, title: '', sections: [{ lines: okLines }], footer: okFooter }));

          return;
        }

        if (choice === '取消') {
          clearTimeout(timeout);
          const cancelSections: import('@src/response/presentation/sections').BubbleSection[] = [{ lines: ['已取消分解操作'] }];

          for (const tip of equipmentRecoveryTips('equipment.batch-decompose-query', '已取消分解')) {
            cancelSections.push({ lines: [tip.description], actions: [{ label: tip.command.replace(/^\//, ''), command: tip.command }] });
          }
          cancelSections.push({ plain: true, lines: ['💡 可以先锁定不想分解的装备，再使用一键分解'] });

          void msg.send(
            buildBubble({
              isPrivate,
              bid,
              title: '',
              sections: cancelSections,
              footer: [{ label: `/${COMMAND_KEYWORD}`, command: `/${COMMAND_KEYWORD}` }]
            })
          );

          return;
        }

        /** 提示回复确认或取消 */
        const hintFooter = [
          { label: '确认分解', command: '确认分解 ' + reference },
          { label: '取消', command: '取消' }
        ];

        void msg.send(
          buildBubble({
            isPrivate,
            bid,
            title: '',
            sections: [{ plain: true, lines: [`请回复【${displayCommandText('确认分解')}】或【${displayCommandText('取消')}】`] }],
            footer: [hintFooter]
          })
        );
        next();
      },
      ['UserId']
    );

    const timeout = setTimeout(() => {
      try {
        subscribe.cancel(sub);
        const timeoutSections: import('@src/response/presentation/sections').BubbleSection[] = [{ lines: ['⏰ 确认超时，分解操作已自动取消'] }];

        for (const tip of equipmentRecoveryTips('equipment.batch-decompose-query', '确认超时')) {
          timeoutSections.push({ lines: [tip.description], actions: [{ label: tip.command.replace(/^\//, ''), command: tip.command }] });
        }

        void message.send(
          buildBubble({
            isPrivate,
            bid,
            title: '',
            sections: timeoutSections,
            footer: [{ label: `/${COMMAND_KEYWORD}`, command: `/${COMMAND_KEYWORD}` }]
          })
        );
      } catch {
        /* ignore */
      }
    }, CONFIRM_TIMEOUT_MS);
  } catch (error) {
    logger.error('一键分解装备失败:', error);
    const md = Format.createMarkdown();

    md.addText('一键分解装备失败，请稍后再试或联系运营。');
    appendMiddlewareAdvice(md, equipmentRecoveryTips('equipment.batch-decompose-query', '结果未确认'));

    void message.send(FormatGui({ isPrivate, bid, title: '', content: md }));
  }
});

export default response;
