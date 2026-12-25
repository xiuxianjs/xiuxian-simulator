import { settledExperienceEffectLines } from '../experienceBonus';
import { checkEncounterAfterPanel } from '@src/response/onlineEncounter/afterPanel';
import { useMessage } from '@src/utils/useMessage';
/**
 * 秘境扫荡指令
 * 指令格式：/扫荡秘境 秘境名称  或  /扫荡秘境 秘境名称 5  或  /扫荡秘境 秘境名称 10
 * 已成功通关的秘境可扫荡，跳过战斗直接发奖
 */
import { runRobotBusiness } from '@src/response/robotBusiness';
import { dungeonSweepArguments, parseRobotDungeonSweep, parseRobotDungeonFreeSweep } from '@src/api/bot/dungeon-sweep-robot-query';
import type { RobotMiddlewareReply } from '@src/api/bot/middleware-entry';
import { selects } from '@src/response/config';
import { FormatGui } from '@src/utils/messageHelper';
import { Format, onResponse, useEvent } from 'alemonjs';
import { withBusinessRecovery } from '@src/response/businessRecovery';
import { appendMiddlewareAdvice } from '@src/response/middlewareReply';
import { appendCompactTreasureEffects } from '@src/response/treasureEffects';
import { buildBubble, section } from '@src/response/presentation';
import { freeSweepSections } from './freeView';
import { spiritPetBatchAction } from './view';

export default onResponse(selects, async e => {
  const [message] = useMessage();
  const bid = e?.UserId;
  const isPrivate = e.isPrivate ?? false;
  const raw = (e.MessageText || '').trim();
  const cleaned = raw.replace(/^(!|！|\/|#|＃)?\s*/, '');

  const [, next] = useEvent();
  const free = cleaned === '扫荡免费秘境';
  const sendFailure = async (reply: Pick<RobotMiddlewareReply, 'text' | 'buttons'>) => {
    const md = Format.createMarkdown().addText(reply.text);

    await message.send(
      FormatGui({ isPrivate, bid, title: free ? '秘境免费扫荡' : '秘境扫荡', content: md, footer: reply.buttons.length ? reply.buttons : undefined })
    );
  };

  if (cleaned === '扫荡免费秘境') {
    const loaded = await runRobotBusiness(e, 'dungeon.sweep-free', {}, parseRobotDungeonFreeSweep, next, sendFailure).catch(async () => {
      await sendFailure({
        text: '秘境扫荡结果暂不可确认，请查看秘境。',
        buttons: [{ label: '查看秘境', command: '/查看秘境' }]
      });

      return { handled: true as const };
    });

    if (loaded.handled) {
      return;
    }
    const data = loaded.data;
    const sections = freeSweepSections(data);

    if (!data.skippedDungeons.length) {
      sections.push({ lines: ['下一步：可再次结算。'], actions: [{ label: '再次结算', command: '/扫荡免费秘境' }] });
    }
    const footer = [{ label: '返回秘境', command: '/查看秘境' }];

    const sent = message.send(buildBubble({ isPrivate, bid, title: '秘境免费扫荡', sections, footer }));

    if (data.totalTimes > 0) {
      await checkEncounterAfterPanel(e, 'dungeon-sweep', message, sent);
    } else {
      void sent;
    }

    return;
  }

  const sweepArgs = dungeonSweepArguments(e.MessageText || '');
  const loaded = await runRobotBusiness(e, 'dungeon.sweep', sweepArgs, parseRobotDungeonSweep, next, sendFailure).catch(async () => {
    await sendFailure({ text: '秘境扫荡结果暂不可确认，请查看秘境进度。', buttons: [{ label: '查看秘境进度', command: '/查看秘境' }] });

    return { handled: true as const };
  });

  if (loaded.handled || loaded.data.outcome === 'no_match') {
    return;
  }
  const { data: d, dungeonId } = loaded.data;
  const partial = typeof sweepArgs.times === 'number' && d.times < sweepArgs.times;

  // 构建结算展示
  const contentMd = Format.createMarkdown();

  contentMd.addText(`${d.dungeonName} × ${d.times} · 精力 -${d.totalSpiritCost}`);
  contentMd
    .addNewline()
    .addText(
      [
        `修为：${d.totalExp}`,
        ...settledExperienceEffectLines(d.experienceBonusText)
      ].join('\n')
    );
  if (d.mentalTalismanSaved) {
    contentMd.addNewline().addText(`符箓节省精力 ${d.mentalTalismanSaved} 点`);
  }
  contentMd.addNewline();

  if (d.totalCurrencyText) {
    contentMd.addText(d.totalCurrencyText);
    contentMd.addNewline();
  }

  if (d.totalItemsText) {
    contentMd.addText('掉落：');
    contentMd.addText(d.totalItemsText);
    contentMd.addNewline();
  }

  if (d.spiritPetBatch) {
    contentMd.addText(`灵宠事件：本批命中 ${d.spiritPetBatch.count} 只 · 收取期限见事件页`).addNewline();
  }
  appendCompactTreasureEffects(contentMd, d.treasureEffects);
  contentMd.addNewline();
  contentMd.addNewline();
  if (partial) {
    contentMd.addText(`本次实际完成 ${d.times}/${sweepArgs.times} 次，以上为已结算的实际消耗与奖励。`);
    appendMiddlewareAdvice(
      contentMd,
      withBusinessRecovery('dungeon.sweep', {
        title: '',
        heading: '',
        text: '本次扫荡未完成全部请求次数',
        buttons: [],
        advice: []
      }).advice
    );
  }

  const nextActions = [
    ...(d.spiritPetBatch ? [spiritPetBatchAction(d.spiritPetBatch)] : []),
    ...(!partial && dungeonId && [1, 5, 10].includes(d.times) ? [{ label: '继续扫荡', command: `/扫荡秘境 #${dungeonId} ${d.times}` }] : [])
  ];

  if (nextActions.length) {
    contentMd.addNewline().addBlockquote(section({ lines: ['下一步：选择要执行的操作。'], actions: nextActions }));
  }
  const sent = message.send(
    FormatGui({
      isPrivate,
      bid,
      title: '秘境扫荡',
      header: [{ label: '副本', command: '/查看主线' }],
      content: contentMd,
      footer: [{ label: '返回秘境', command: '/查看秘境' }]
    })
  );

  if (d.times > 0) {
    await checkEncounterAfterPanel(e, 'dungeon-sweep', message, sent);
  } else {
    void sent;
  }
});
