import { platform } from '@alemonjs/qq-bot';
import { getAppConfigValue, useEvent, useMe, useMessage } from 'alemonjs';
import { buildBubble } from '@src/response/presentation';
import type { GuiButton } from '@src/utils/messageHelper';

export default async () => {
  const [ref, next] = useEvent();
  const event = ref.current;
  const match = /^(?:\/|#|＃)?(?:管理|权限|设置)(?:\s+(\d+))?\s*$/.exec(event.MessageText?.trim() ?? '');

  if (match && event.Platform === platform) {
    // 尝试提取出群QQ
    let groupQQ: string | null = null;

    if (match[1]) {
      groupQQ = match[1];
    }
    const [message] = useMessage();
    const isPrivate = (event as { isPrivate?: boolean }).isPrivate ?? false;
    const bid = event.UserId;
    let lines: string[];
    let keyboard: GuiButton[][] | undefined;

    if (groupQQ) {
      lines = ['⚠️ 仅限群主可操作', '权限一、群内消息（单选）', '权限二、群内主动发言（开关）'];

      const [me] = useMe();
      const share = await me.share();
      const url = share?.data?.url;

      if (url) {
        const obj = new URL(share?.data?.url);
        const botUin = obj.searchParams.get('robot_uin');
        const baseURL = 'https://club.vip.qq.com/transfer';
        const key = 'open_kuikly_info';
        const value = getAppConfigValue();
        const botUid = value?.botUid ?? 'u_mJL2pN6Q7SuYuDZ60wyi6w';
        const openKuiklyInfo = {
          page_name: 'ai_group_service_agreement_pop_page',
          groupCode: groupQQ,
          botUin: botUin,
          botUid: botUid,
          screen: 1
        };

        keyboard = [[{ label: '打开设置', command: `${baseURL}?${key}=${encodeURIComponent(JSON.stringify(openKuiklyInfo))}`, type: 'link' }]];
      }
    } else {
      lines = [
        '权限一、群内消息（单选）',
        '- 全部消息(推荐,完整版)',
        '- 仅@机器人(默认,单机版)',
        '权限二、群内主动发言（开关）',
        '> 请输入群号,获得当前群权限设置',
        '💡 @修仙模拟器 /设置 「群号」'
      ];
      keyboard = [[{ label: '点击输入群号', command: '设置 「群号」' }]];
    }

    void message.send(
      buildBubble({
        isPrivate,
        bid,
        title: '「修仙模拟器」权限设置',
        sections: [{ lines }],
        keyboard,
        bar: false
      })
    );
  } else {
    next();
  }
};
