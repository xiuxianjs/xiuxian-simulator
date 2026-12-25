import { useMessage } from '@src/utils/useMessage';
import { runRobotBusiness } from '@src/response/robotBusiness';
import { parseProfessionRobotTools, professionToolSwitchInput } from '@src/api/bot/profession-robot-tools';
import { selects } from '@src/response/config';
import { FormatGui } from '@src/utils/messageHelper';
import { Format, logger, onResponse, useEvent } from 'alemonjs';
import { buildBubble } from '@src/response/presentation/bubble';

const switchFooter = (typeName?: string | null) => {
  const forge = /炼器|锻造/.test(typeName ?? '');

  return forge ? [{ label: '返回炼器', command: '/我的锻造' }] : [{ label: '我的天工', command: '/炼丹 天工' }];
};

/**
 * 替换职业工具指令
 * 用于切换火焰、丹炉、炼器台等天工工具
 */
export default onResponse(selects, async e => {
  const [message] = useMessage();
  const bid = e?.UserId;
  const isPrivate = e.isPrivate ?? false;

  try {
    const [, next] = useEvent();
    const response = await runRobotBusiness(
      e,
      'profession.replace-tool',
      professionToolSwitchInput(e.MessageText),
      parseProfessionRobotTools,
      next,
      async reply => {
        await message.send(FormatGui({ isPrivate, bid, title: reply.title, content: Format.createMarkdown().addText(reply.text) }));
      }
    );

    if (response.handled) {
      return;
    }
    const result = response.data;

    if (result.code === 'LIST') {
      const sections: { title?: string; lines: (string | { bold: string })[]; actions?: { label: string; command: string }[] }[] = [];
      const { activeType, page, totalPages, types } = result.data;
      const groups = new Map<string, Array<(typeof result.data.tools)[number]>>();

      for (const tool of result.data.tools) {
        const list = groups.get(tool.typeName) ?? [];

        list.push(tool);
        groups.set(tool.typeName, list);
      }

      if (result.data.tools.length === 0) {
        sections.push({ lines: ['当前没有可切换的天工工具'] });
        const advice = [
          {
            command: '/储物袋 天工',
            description: '核对已装备、锁定状态、工具分类和装备条件，再选择当前可用工具'
          }
        ];

        for (const tip of advice) {
          sections.push({
            lines: [tip.description],
            actions: [{ label: tip.command.replace(/^\//, ''), command: tip.command }]
          });
        }
      } else {
        sections.push({ lines: [result.data.tools.some(tool => !tool.canReplace) ? '持有天工' : '可切换天工'] });

        for (const [typeName, tools] of groups) {
          sections.push({ lines: [`【${typeName}】`] });

          for (const tool of tools) {
            const lines: string[] = [`【${tool.id}】${tool.name}-${tool.grade}`];

            if (tool.forgeRequirement) {
              const { realm, level } = tool.forgeRequirement;

              lines.push(realm && level !== null ? `装备条件：${realm}、锻造 ${level} 级` : '装备条件：暂不可用');
            }
            sections.push({
              lines,
              actions: [...(tool.canReplace ? [{ label: '切换', command: `/替换 ${tool.id}` }] : []), { label: '详情', command: `/物品详情 ${tool.name}` }]
            });
          }
        }
      }

      const header: { label: string; command: string; selected?: boolean; autoEnter?: boolean }[] = types.map(typeName => ({
        label: typeName,
        selected: typeName === activeType,
        command: `/替换 列表 1 ${typeName}`,
        autoEnter: false
      }));
      const nav =
        page > 1 || totalPages > 1
          ? { current: page, total: totalPages, command: `/替换 列表 {page}${activeType ? ` ${activeType}` : ''}`, autoEnter: false }
          : undefined;

      void message.send(buildBubble({ isPrivate, bid, title: '切换天工', header, sections, nav, footer: switchFooter(activeType) }));

      return;
    }

    if (result.code === 'OK') {
      const lines = [`✅ ${result.data.message}`];

      if (result.data.equipment) {
        lines.push(`装备名称：${result.data.equipment.name}`, `品级：${result.data.equipment.gradeName}`, `类型：${result.data.equipment.typeName}`);
      }

      void message.send(
        buildBubble({
          isPrivate,
          bid,
          title: '切换天工',
          sections: [{ lines }],
          footer: switchFooter(result.data.equipment?.typeName)
        })
      );
    } else {
      const md = Format.createMarkdown();

      md.addText('替换职业工具失败，请稍后重试');

      void message.send(FormatGui({ isPrivate, bid, title: '', content: md }));
    }
  } catch (error) {
    logger.error('替换职业工具失败:', error);
    const md = Format.createMarkdown();

    md.addText('替换职业工具失败，请稍后重试');

    void message.send(FormatGui({ isPrivate, bid, title: '', content: md }));
  }
});
