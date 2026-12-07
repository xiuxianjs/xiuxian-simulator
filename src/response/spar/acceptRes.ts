import { Format, onResponse } from 'alemonjs';
import { selects } from '@src/response/config';
import { FormatGui } from '@src/utils/messageHelper';
import { useMessage } from '@src/utils/useMessage';

export default onResponse(selects, async event => {
  const [message] = useMessage();

  await message.send(
    FormatGui({
      isPrivate: event.isPrivate ?? false,
      bid: event.UserId,
      title: '比试',
      content: Format.createMarkdown().addText('指定对手即可发起比试。'),
      footer: [
        { label: '比试', command: '/比试' },
        { label: '队伍比试', command: '/队伍比试' }
      ]
    })
  );
});
