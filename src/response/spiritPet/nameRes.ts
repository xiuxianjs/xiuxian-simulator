import { onResponse } from 'alemonjs';
import { selects } from '@src/response/config';
import { errorBubble } from '@src/response/presentation';
import { useMessage } from '@src/utils/useMessage';

export default onResponse(selects, async event => {
  const [message] = useMessage();

  await message.send(errorBubble({
    isPrivate: event.isPrivate ?? false, bar: false,
    bid: event.UserId,
    title: '灵宠命名',
    reason: '灵宠命名暂未开放',
    footer: [{ label: '返回灵宠山', command: '/灵宠山' }]
  }));
});
