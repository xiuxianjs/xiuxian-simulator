import { BackendAPIError } from '@src/api/bot/client';
import { displayCommandText, hasCommandPrefix, internalCommandText } from '@src/utils/commandPrefix';
import { parseRobotSkillBookBatchQuery, parseBackendSkillBookBatchDecompose } from '@src/api/bot/skill-book-batch-decompose';
import { runRobotBusiness } from '@src/response/robotBusiness';
import type { GameEvent } from '@src/types/event';
import { adviceRenderer } from '@src/response/feedbackRenderer';
import { withBusinessRecovery } from '@src/response/businessRecovery';
import { sendMiddlewareReply } from '@src/response/middlewareReply';
import { useMessage } from '@src/utils/useMessage';
/**
 * 一键分解功法指令处理器
 * 指令格式:
 *   /一键分解功法            → 展示选择提示与按钮
 *   /一键分解功法 全部        → 预览待分解内容，需确认
 *   /一键分解功法 <品级名>    → 预览待分解内容，需确认
 */
import { selects } from '@src/response/config';
import type { GuiButton } from '@src/utils/messageHelper';
import { buildBubble } from '@src/response/presentation/bubble';
import { onResponse, useSubscribe, useEvent } from 'alemonjs';

const response = onResponse(selects, async e => {
  const [message] = useMessage();
  const [subscribe] = useSubscribe(selects);
  const bid = e?.UserId;
  const [, parentNext] = useEvent();
  const isPrivate = e.isPrivate ?? e.name.startsWith('private.');

  const feedbackFor = (event: GameEvent, operation: 'skill-books.batch-decompose-query' | 'skill-books.batch-decompose') => adviceRenderer(reply => sendMiddlewareReply(event, withBusinessRecovery(operation, reply), 'footer'));
  const feedback = feedbackFor(e, 'skill-books.batch-decompose-query');

  try {
    const rawText = String(e.MessageText ?? '').trim();
    const argPart = rawText.replace(/^(!|！|\/|#|＃)?一键分解功法\s*/, '').trim();

    const result = await runRobotBusiness(
      e,
      'skill-books.batch-decompose-query',
      { gradeName: argPart, bindPreview: true },
      parseRobotSkillBookBatchQuery,
      parentNext,
      feedback
    );

    if (result.handled) {
      return;
    }
    const query = result.data;

    if (!query.options.success || query.options.totalCount < 1 || (query.mode === 'preview' && (!query.preview.success || query.preview.processCount < 1))) {
      throw new Error('功法分解预览响应不完整');
    }
    if (
      query.mode === 'preview' &&
      query.selectedGrade.id > 0 &&
      (!query.preview.gradeBreakdown.length || query.preview.gradeBreakdown.some(grade => grade.id !== query.selectedGrade.id))
    ) {
      await feedback({ title: '', heading: '', text: '分解预览与确认品级范围不一致，请核对背包与品级配置后重新预览。', buttons: [], advice: [] });

      return;
    }
    const { totalCount } = query.options;
    const sortedGrades = query.options.gradeBreakdown.map(g => ({ id: g.id, name: g.gradeName, level: g.level, count: g.count }));

    if (query.mode === 'choose') {
      const footerRows: GuiButton[][] = [];

      footerRows.push([{ label: `全部 (${totalCount}本)`, command: '/一键分解功法 全部' }]);
      for (let i = 0; i < sortedGrades.length; i += 3) {
        const slice = sortedGrades.slice(i, i + 3);

        footerRows.push(slice.map(g => ({ label: `${g.name} (${g.count}本)`, command: `/一键分解功法 ${g.name}` })));
      }

      void message.send(
        buildBubble({
          isPrivate,
          bid,
          title: '',
          sections: [{ lines: [{ bold: '一键分解功法' }, '选择分解范围，每次最多分解300本。', '💡 已锁定、已学习、使用中的功法不会被分解'] }],
          footer: footerRows
        })
      );

      return;
    }

    const selectedGrade = query.selectedGrade;
    const reference = query.reference;

    if (!reference || !/^r1_[a-z0-9]+_e_[a-z0-9]+_[a-f0-9]{24}$/.test(reference) || [...('/确认分解 ' + reference)].length > 80) {
      await feedback({
        title: '分解预览未完成',
        heading: '',
        text: '未取得原清单编号，请重新预览。',
        buttons: [{ label: '重新预览', command: '/一键分解功法' }],
        advice: []
      });

      return;
    }
    const previewResult = { data: { ...query.preview, estimatedItems: query.preview.estimatedItems.map(i => ({ name: i.name, amount: i.quantity })) } };

    const previewLines: (string | { bold: string })[] = [
      { bold: '⚠️ 分解确认' },
      `分解范围：${selectedGrade.name}`,
      `待分解总数：${previewResult.data.totalCount} 本`,
      `本次分解：${previewResult.data.processCount} 本；剩余：${previewResult.data.remainingCount} 本`,
      { bold: '范围内品级分布：' },
      ...previewResult.data.gradeBreakdown.map(gb => `• ${gb.gradeName} ×${gb.count}`),
      `预估总经验：${previewResult.data.totalExp}`
    ];

    if (previewResult.data.estimatedItems.length > 0) {
      previewLines.push({ bold: '预估获得：' }, ...previewResult.data.estimatedItems.map(ei => `• ${ei.name} x${ei.amount}`));
    }
    previewLines.push('范围：仅分解本次清单，清单变化需重新预览', `请在 60 秒内发送 ${displayCommandText('确认分解')} 或 ${displayCommandText('取消')}。`);

    const confirmFooter = [
      { label: '确认分解', command: '确认分解 ' + reference },
      { label: '取消', command: '取消' }
    ] satisfies GuiButton[];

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
          const executeFeedback = feedbackFor(event, 'skill-books.batch-decompose');
          const result = await runRobotBusiness(
            event,
            'skill-books.batch-decompose-confirm-reference',
            { reference },
            value => {
              const data = parseBackendSkillBookBatchDecompose(value);

              if (!data.success || data.decomposedCount < 1 || data.decomposedCount > 300) {
                throw new Error('功法分解结果无效');
              }

              return data;
            },
            () => {
              hookNext(true, true);
              subscribe.cancel(sub);
            },
            executeFeedback
          ).catch(async error => {
            if (error instanceof BackendAPIError && error.code === 'ROBOT_RECEIPT_UNAVAILABLE') {
              await sendMiddlewareReply(
                event,
                {
                  title: '功法分解',
                  heading: '',
                  text: error.message,
                  buttons: [{ label: '查看储物袋', command: '/储物袋 功法' }],
                  advice: []
                },
                'footer'
              );

              return { handled: true as const };
            }
            await executeFeedback({ title: '', heading: '', text: '功法分解结果未获完整确认，请先核对背包、经验材料与原回执。', buttons: [], advice: [] });

            return { handled: true as const };
          });

          if (result.handled) {
            return;
          }

          const okLines: string[] = ['✅ 分解成功', `分解范围：${selectedGrade.name}`];

          if (result.data.remainingCount > 0) {
            okLines.push(`数量过多，本次已分解${result.data.decomposedCount}本，剩余${result.data.remainingCount}本可分解。`);
          }
          okLines.push(`分解数量：${result.data.decomposedCount} 本`, `总计折算经验：${result.data.totalExp}`);
          if (result.data.items.length > 0) {
            okLines.push('获得功法残页：', ...result.data.items.map(item => `• ${item.name} x${item.quantity}`));
          }
          okLines[0] = okLines[0]!;

          const okFooter = [
            { label: '继续分解', command: `/一键分解功法 ${argPart}` },
            { label: '查看储物袋', command: '/储物袋 功法' }
          ];

          void msg.send(buildBubble({ isPrivate, bid, title: '', sections: [{ lines: [{ bold: '✅ 分解成功' }, ...okLines.slice(1)] }], footer: okFooter }));

          return;
        }

        if (choice === '取消') {
          clearTimeout(timeout);
          const cancelSections: import('@src/response/presentation/sections').BubbleSection[] = [{ lines: ['已取消分解操作'] }];
          const cancelAdvice = withBusinessRecovery('skill-books.batch-decompose-query', {
            title: '',
            heading: '',
            text: '已取消分解操作',
            buttons: [],
            advice: []
          }).advice;

          for (const tip of cancelAdvice) {
            cancelSections.push({ lines: [tip.description], actions: [{ label: tip.command.replace(/^\//, ''), command: tip.command }] });
          }
          cancelSections.push({ plain: true, lines: ['💡 可以先锁定不想分解的功法，再使用一键分解'] });

          void msg.send(buildBubble({ isPrivate, bid, title: '', sections: cancelSections, footer: [{ label: '分解预览', command: '/一键分解功法' }] }));

          return;
        }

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
        const timeoutAdvice = withBusinessRecovery('skill-books.batch-decompose-query', {
          title: '',
          heading: '',
          text: '确认超时',
          buttons: [],
          advice: []
        }).advice;

        for (const tip of timeoutAdvice) {
          timeoutSections.push({ lines: [tip.description], actions: [{ label: tip.command.replace(/^\//, ''), command: tip.command }] });
        }

        void message.send(buildBubble({ isPrivate, bid, title: '', sections: timeoutSections, footer: [{ label: '分解预览', command: '/一键分解功法' }] }));
      } catch {
        /* ignore */
      }
    }, 60 * 1000);
  } catch {
    await feedback({ title: '', heading: '', text: '功法分解预览未获完整确认，请先核对背包与分解范围。', buttons: [], advice: [] });
  }
});

export default response;
