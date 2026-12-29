import { useMessage } from '@src/utils/useMessage';
import { runRobotBusiness } from '@src/response/robotBusiness';
import { parseRobotMarketMessage } from '@src/api/bot/market-robot-query';
import { selects } from '@src/response/config';
import { FormatGui, createQuoteMarkdown } from '@src/utils/messageHelper';
import { Format, onResponse, useEvent } from 'alemonjs';

export function createShopEditor(kind: 'rename' | 'description') {
  const rename = kind === 'rename';
  const title = rename ? '命名店铺' : '店铺简介';
  const field = rename ? '店铺名称' : '店铺简介';
  const requirements = rename ? ['名称：2～12个字，不能重名或含特殊字符', '禁用字符：< > { } ( ) [ | ] / \\'] : ['简介：最多100个字，超出部分会被截去'];
  const back = { label: '返回我的小店', command: '/我的小店', autoEnter: false };

  return onResponse(selects, async e => {
    const [message] = useMessage();
    const [, next] = useEvent();
    const frame = { isPrivate: e.isPrivate ?? false, bid: e.UserId, title };
    const input = e.MessageText.trim()
      .match(rename ? /命名店铺\s+(.+)/ : /店铺简介\s+(.+)/)?.[1]
      ?.trim();
    const edit = { label: '重新编辑', command: '/' + title, autoEnter: false };
    const failure = async (reason: string) => {
      const text = reason.split('\n\n')[0];
      const rejected = text.includes('未通过审核');
      const invalid = /不能|至少|最多|已被使用|请输入/.test(text);
      const unavailable = text.includes('审核暂不可用');
      const state = rejected
        ? '审核拒绝'
        : invalid
          ? '输入无效'
          : unavailable
            ? '审核暂不可用'
            : input
              ? '结果待核对'
              : text.includes('尚未开店')
                ? '尚未开店'
                : '加载失败';
      const detail = state === '结果待核对' ? '请查看我的小店核对修改结果，避免重复提交。' : text;

      await message.send(
        FormatGui({
          ...frame,
          content: Format.createMarkdown()
            .addText('状态：' + state)
            .addNewline()
            .addText(detail),
          footer: [...(invalid || rejected || !input ? [edit] : []), back]
        })
      );
    };

    try {
      const result = await runRobotBusiness(
        e,
        rename ? 'player-shop.rename' : 'player-shop.description',
        input ? { [rename ? 'name' : 'description']: input } : { edit: true },
        value => {
          if (input) {
            const receipt = parseRobotMarketMessage(value);

            if (!receipt.message.trim()) {
              throw new Error('修改回执不完整');
            }

            return { message: receipt.message.split('\n\n')[0] };
          }
          const shop = value as { edit: string; shopId: number; name: string; description: string | null };

          if (
            shop?.edit !== field ||
            !Number.isSafeInteger(shop.shopId) ||
            shop.shopId < 1 ||
            typeof shop.name !== 'string' ||
            (shop.description !== null && typeof shop.description !== 'string')
          ) {
            throw new Error('编辑信息不完整');
          }

          return { shop };
        },
        next,
        reply => failure(reply.text)
      );

      if (result.handled) {
        return;
      }
      const content = Format.createMarkdown();

      if (result.data.shop) {
        const shop = result.data.shop;

        content.addText('状态：等待输入').addNewline();
        content.addBlockquote(createQuoteMarkdown(['当前名称：' + shop.name + ' #' + shop.shopId, '当前简介：' + (shop.description ?? '暂无简介')]));
        content.addBlockquote(createQuoteMarkdown([...requirements, '提交后需通过内容审核', '输入：/' + title + ' ' + (rename ? '新名称' : '新简介')]));
        await message.send(
          FormatGui({
            ...frame,
            content,
            footer: [
              { label: '填写' + field, command: '/' + title + ' ', autoEnter: false },
              { ...back, label: '取消并返回我的小店' }
            ]
          })
        );

        return;
      }
      content.addText('状态：修改成功').addNewline().addText(result.data.message);
      await message.send(FormatGui({ ...frame, content, footer: [edit, back] }));
    } catch {
      await failure('获取店铺信息失败，请稍后刷新。');
    }
  });
}
