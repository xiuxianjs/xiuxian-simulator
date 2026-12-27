import { useMessage } from '@src/utils/useMessage';
import { runRobotBusiness } from '@src/response/robotBusiness';
import { parseStorylineChapterChestClaim } from '@src/api/bot/storyline-chest-claim';
import { selects } from '@src/response/config';
import { addOptions, FormatGui } from '@src/utils/messageHelper';
import { Format, logger, onResponse, useEvent } from 'alemonjs';
import { buildBubble } from '@src/response/presentation/bubble';
import { withBusinessRecovery } from '@src/response/businessRecovery';

/**
 * 领取宝箱指令
 * /领取宝箱 {章节} {宝箱序号}  → 领取指定宝箱
 * /领取宝箱 {章节}             → 一键领取该章所有可领取宝箱
 */
export default onResponse(selects, async e => {
  const [message] = useMessage();
  const bid = e?.UserId;
  const [, parentNext] = useEvent();

  try {
    const response = await runRobotBusiness(
      e,
      'storyline.chests-claim',
      { input: e.MessageText },
      value => {
        if (value && typeof value === 'object' && 'outcome' in value && value.outcome === 'ignored') {
          return { ignored: true as const };
        }

        return { ignored: false as const, data: parseStorylineChapterChestClaim(value) };
      },
      parentNext,
      async reply => {
        const md = Format.createMarkdown();

        if (reply.blocks?.length) {
          for (const block of reply.blocks) {
            md.addText(block.text);
            if (block.inlineButtons?.length) {
              addOptions(md, block.inlineButtons);
            } else if (block.newline) {
              md.addNewline();
            }
          }
        } else {
          md.addText(reply.text);
        }
        await message.send(FormatGui({ isPrivate: e.isPrivate ?? false, bid, title: reply.title, header: reply.buttons, content: md }));
      }
    );

    if (response.handled || response.data.ignored) {
      return;
    }
    const result = { data: response.data.data };
    const chapterNumber = result.data.chapterNumber;
    const sections: { lines: string[]; actions?: { label: string; command: string }[] }[] = [];

    if (result.data.success) {
      sections.push({
        lines: [`🎁 ${result.data.message}`, ...result.data.claimedIndexes.map(idx => `✅ 宝箱${idx} 已领取`)]
      });
    } else {
      sections.push({ lines: [result.data.message] });
      const advice = withBusinessRecovery('storyline.chests-claim', {
        title: '',
        heading: '',
        text: result.data.message,
        buttons: [],
        advice: []
      }).advice;

      for (const tip of advice) {
        sections.push({
          lines: [tip.description],
          actions: [{ label: tip.command.replace(/^\//, ''), command: tip.command }]
        });
      }
    }
    if (result.data.chests.length > 0) {
      sections.push({ lines: [`第${chapterNumber}章宝箱状态`] });

      for (const chest of result.data.chests) {
        if (chest.claimed) {
          sections.push({ lines: [`🎁(${chest.requiredStars}⭐)：灵晶×${chest.reward} ✅`] });
        } else if (chest.unlocked) {
          sections.push({ lines: [`🎁(${chest.requiredStars}⭐)：灵晶×${chest.reward} 🔓`] });
        } else {
          sections.push({ lines: [`🎁(${chest.requiredStars}⭐)：灵晶×${chest.reward} 🔒`] });
        }
      }
    }

    void message.send(
      buildBubble({
        isPrivate: e.isPrivate ?? false,
        bid,
        title: `第${chapterNumber}章宝箱`,
        header: [
          { label: '返回', command: `/查看主线 ${chapterNumber}` },
          { label: '副本', command: '/副本列表' }
        ],
        sections,
        footer: result.data.chests.some(chest => chest.unlocked && !chest.claimed) ? [{ label: '一键领取本章', command: `/领取宝箱 ${chapterNumber}` }] : []
      })
    );
  } catch (_error) {
    logger.error('领取宝箱失败:', _error);

    const errMd = Format.createMarkdown();

    errMd.addText('❌ 领取宝箱失败，请稍后重试');

    void message.send(
      FormatGui({
        isPrivate: e.isPrivate ?? false,
        bid,
        title: '宝箱',
        header: [{ label: '返回', command: '/副本列表' }],
        content: errMd
      })
    );
  }
});
