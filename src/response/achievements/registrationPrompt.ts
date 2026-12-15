import { newcomerArrivalAction } from '@src/constants/newcomerGuide';
import { FormatGui } from '@src/utils/messageHelper';
import { Format } from 'alemonjs';

export function sendAchievementRegistrationPrompt(message: { send: (value: any) => unknown }, isPrivate: boolean, bid: string | undefined, title: string) {
  const md = Format.createMarkdown();

  md.addText('状态：尚未踏入仙途').addNewline();
  md.addText('路径：先完成引气入体，再查看成就进度与奖励。');

  return message.send(FormatGui({ isPrivate, bid, title, content: md, footer: [[newcomerArrivalAction]] }));
}
