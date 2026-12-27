import type { GameEvent } from '@src/types/event';
import type { RobotMiddlewareReply } from '@src/api/bot/middleware-entry';
import { addOptions, createQuoteMarkdown, FormatGui, type GuiButton, type InlineLinkResolver } from '@src/utils/messageHelper';
import { useMessage } from '@src/utils/useMessage';
import { Format, type FormatMarkDown } from 'alemonjs';
import { activeFeatureText, mentionsRetiredFeature } from './retiredFeatures';
import { appendTreasureEffects } from './treasureEffects';
import { confirmBubble } from './presentation';

export function presentMiddlewareReply(reply: RobotMiddlewareReply, preserveReason = false): RobotMiddlewareReply {
  // Failure reasons are authoritative facts, not suggestions to open retired features.
  const presentText = preserveReason ? (value: string) => value.replaceAll('活动充值相关信息', '充值相关信息') : activeFeatureText;
  const keepButton = (button: { command: string; label: string }) => !mentionsRetiredFeature(button.command) && !mentionsRetiredFeature(button.label);

  return {
    ...reply,
    title: activeFeatureText(reply.title),
    heading: activeFeatureText(reply.heading),
    text: presentText(reply.text),
    ...(reply.quote === undefined ? {} : { quote: presentText(reply.quote) }),
    ...(reply.rawLines === undefined ? {} : { rawLines: reply.rawLines.map(presentText).filter(Boolean) }),
    ...(reply.blocks === undefined
      ? {}
      : {
          blocks: reply.blocks
            .map(block => ({
              ...block,
              text: presentText(block.text),
              ...(block.inlineButtons === undefined ? {} : { inlineButtons: block.inlineButtons.filter(keepButton) }),
              ...(block.rows === undefined
                ? {}
                : { rows: block.rows.map(row => ({ ...row, text: presentText(row.text), inlineButtons: row.inlineButtons?.filter(keepButton) })) })
            }))
            .filter(block => block.text)
        }),
    buttons: reply.buttons.filter(keepButton),
    advice: reply.advice.filter(item => !mentionsRetiredFeature(item.command) && !mentionsRetiredFeature(item.description))
  };
}

export function appendMiddlewareAdvice(md: FormatMarkDown, advice: RobotMiddlewareReply['advice'] = [], autoEnter?: boolean): void {
  for (const tip of advice) {
    // 恢复建议可能包含费用、资格或结果未知的边界，保留原文，只收起重复的教程标题。
    md.addNewline().addBlockquote(createQuoteMarkdown([tip.description], [{ label: tip.command.replace(/^\//, ''), command: tip.command, autoEnter }]));
  }
}

export function appendMiddlewareBlocks(md: FormatMarkDown, blocks: RobotMiddlewareReply['blocks'] = [], resolveLink?: InlineLinkResolver): void {
  for (const block of blocks) {
    if (block.quoted && block.rows?.length) {
      const quote = Format.createMarkdown();

      block.rows.forEach((row, index) => {
        if (index > 0) {
          quote.addNewline();
        }
        if (row.bold) {
          quote.addBold(row.text);
        } else if (row.text) {
          quote.addText(row.text);
        }
        if (row.inlineButtons?.length) {
          addOptions(quote, row.inlineButtons, resolveLink, false);
        }
      });
      md.addBlockquote(quote);
    } else if (block.quoted) {
      md.addBlockquote(createQuoteMarkdown(block.text.split('\n'), block.inlineButtons ?? [], resolveLink));
    } else {
      md.addText(block.text);
      if (block.inlineButtons?.length) {
        addOptions(md, block.inlineButtons, resolveLink);
      } else {
        md.addNewline();
      }
    }
  }
}

// Footer mode keeps receipt actions alongside the existing global navigation.
export async function sendMiddlewareReply(
  event: GameEvent,
  reply: RobotMiddlewareReply,
  useDefaultBar: boolean | 'footer' | 'footer-only' | 'keyboard' = false,
  preserveReason = false,
  resolveLink?: InlineLinkResolver,
  header?: GuiButton[],
  renderTreasureEffects = appendTreasureEffects
): Promise<void> {
  reply = presentMiddlewareReply(reply, preserveReason);
  const [message] = useMessage(event);

  if (reply.experienceOverflow) {
    const overflow = reply.experienceOverflow;

    await message.send(
      confirmBubble({
        isPrivate: event.isPrivate ?? event.name.startsWith('private.'),
        bid: event.UserId,
        title: overflow.title,
        target: overflow.targetLines,
        costs: overflow.costLines ?? [],
        risks: overflow.riskLines,
        actions: overflow.actions,
        back: { label: overflow.backLabel ?? '返回', command: overflow.backCommand ?? '/我' }
      })
    );

    return;
  }
  const md = Format.createMarkdown();

  if (reply.rawLines) {
    reply.rawLines.forEach((line, index) => {
      if (index > 0) {
        md.addNewline();
      }
      md.addText(line);
    });
    renderTreasureEffects(md, reply.treasureEffects);
    await message.send({ format: Format.create().addMarkdown(md) });

    return;
  }

  if (reply.heading) {
    md.addBold(reply.heading);
    md.addNewline();
  }
  // Some legacy feedback supplies the same content as both text and blocks.
  if (
    !reply.blocks?.length ||
    (reply.blocks.map(block => block.text).join('') !== reply.text &&
      reply.blocks
        .filter(block => !block.quoted)
        .map(block => block.text)
        .join('') !== reply.text)
  ) {
    md.addText(reply.text);
  }
  if (reply.quote) {
    md.addNewline().addBlockquote(Format.createMarkdown().addText(reply.quote));
  }
  appendMiddlewareBlocks(md, reply.blocks, resolveLink);
  renderTreasureEffects(md, reply.treasureEffects);
  appendMiddlewareAdvice(md, reply.advice);
  // Legacy servers also send page actions as buttons. Standard nav renders
  // those actions itself; retain only the module actions in the footer.
  const pageCommands = reply.nav
    ? new Set([reply.nav.command.replace('{page}', String(reply.nav.current - 1)), reply.nav.command.replace('{page}', String(reply.nav.current + 1))])
    : new Set<string>();
  const footer = reply.buttons.filter(button => !pageCommands.has(button.command));

  await message.send(
    FormatGui({
      isPrivate: event.isPrivate ?? event.name.startsWith('private.'),
      bid: event.UserId,
      title: reply.title,
      header,
      content: md,
      nav: reply.nav,
      ...(useDefaultBar === 'keyboard'
        ? { keyboard: footer.map(button => ({ ...button, autoEnter: true })) }
        : useDefaultBar === 'footer' || useDefaultBar === 'footer-only'
          ? { footer: footer.length ? footer : undefined, bar: useDefaultBar === 'footer-only' ? false : undefined }
          : { bar: reply.buttons.length ? reply.buttons : useDefaultBar ? undefined : false })
    })
  );
}
