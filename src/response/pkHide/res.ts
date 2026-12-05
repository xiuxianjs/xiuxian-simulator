import { onResponse, useEvent } from 'alemonjs';
import { selects } from '@src/response/config';
import { runRobotBusiness } from '@src/response/robotBusiness';
import { parsePKAssetKind, parsePKCommandInteger, parsePKHide, pkAssetLabels } from '@src/api/bot/pk-management';
import { buildBubble } from '@src/response/presentation';
import { getCommandBusinessErrorMessage } from '@src/utils/commandError';
import { isPrivateEvent } from '@src/utils/privateEvent';
import { useMessage } from '@src/utils/useMessage';

export default onResponse(selects, async e => {
  const [message] = useMessage();
  const [, next] = useEvent();
  const isPrivate = isPrivateEvent(e);
  const args = e.MessageText.replace(/^(!|！|\/|#|＃)?设置隐藏\s*/, '')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  const assetKind = parsePKAssetKind(args[0]);
  const assetId = parsePKCommandInteger(args[1]);
  const hasOrigin = args[2]?.startsWith('p') === true;
  const cursor = hasOrigin ? parsePKCommandInteger(args[2].slice(1)) : 0;
  const quantity = cursor !== null && args.length === (hasOrigin ? 4 : 3) ? parsePKCommandInteger(args[hasOrigin ? 3 : 2]) : null;
  const label = assetKind ? pkAssetLabels[assetKind] : '物品';
  const warehouse = `/洞府仓库 ${label} ${cursor ?? 0}`;
  const back = { label: '返回洞府', command: '/我的洞府', autoEnter: false };
  const send = async (title: string, lines: string[], warehouseLabel?: string, asset?: { title: string; id: number }) => {
    const footer = isPrivate && warehouseLabel ? [{ label: warehouseLabel, command: warehouse }, back] : [back];

    await message.send(buildBubble({ isPrivate, bid: e.UserId, title: `洞府仓库 · ${title}`, sections: [{ ...asset, lines }], footer }));
  };
  const refuse = (text: string) => send('数量变更失败', text.split('\n'), '刷新仓库');

  try {
    const result = await runRobotBusiness(
      e,
      'pvp.pk-hide',
      { private: isPrivate, assetKind: assetKind ?? '', assetId, quantity },
      (raw, uid) => {
        const data = parsePKHide(raw, uid);

        if (data.assetKind !== assetKind || data.assetId !== assetId || data.quantity !== quantity) {
          throw new Error('隐藏设置回执与请求不一致');
        }

        return data;
      },
      next,
      reply => refuse(reply.text),
      undefined,
      async error => {
        const reason = getCommandBusinessErrorMessage(error);

        if (!reason) {
          return false;
        }
        await refuse(reason);

        return true;
      }
    );

    if (result.handled) {
      return;
    }
    if (!isPrivate) {
      await send('仅限私聊', ['请私聊机器人发送 /洞府仓库。']);

      return;
    }
    const data = result.data;

    await send(
      '已更新',
      [`数量：已隐藏 ${data.quantity} 份`, `容量：已用 ${data.view.used}/${data.view.capacity} 格`],
      hasOrigin ? '返回原批次' : '返回仓库',
      { title: data.assetName ?? `${label}实例`, id: data.assetId }
    );
  } catch {
    await send('结果待核对', ['状态：暂未收到结果。刷新仓库可查看实际隐藏数量。'], '刷新仓库');
  }
});
