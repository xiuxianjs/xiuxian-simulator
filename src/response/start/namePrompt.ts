import type { GameEvent } from '@src/types/event';
import { FormatGui } from '@src/utils/messageHelper';
import { Format } from 'alemonjs';
import { sendTeachingMessage } from '../onboarding/context';

// Both registration entry and matched-business welcome use the same bubble.
export async function sendRegistrationNamePrompt(event: GameEvent, title?: string): Promise<void> {
  const lines = [...(title ? ['状态：尚未踏入仙途'] : []), '请输入你的道号，往后道友们就这样称呼你。', '示例：/我是 初行'];

  await sendTeachingMessage(
    event,
    FormatGui({
      isPrivate: event.isPrivate ?? false,
      bid: event.UserId,
      title: title ?? '踏入仙途',
      content: Format.createMarkdown().addText(lines.join('\n')),
      bar: [{ label: '填写道号', command: '/我是 ', autoEnter: false }]
    }),
    [title ?? '踏入仙途', ...lines],
    undefined,
    'name'
  );
}
