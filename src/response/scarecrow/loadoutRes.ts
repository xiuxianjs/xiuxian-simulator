import { isScarecrowKind, parseScarecrowLoadout, type ScarecrowKind, type ScarecrowOverride } from '@src/api/bot/scarecrow';
import { selects } from '@src/response/config';
import { buildBubble, type BubbleInput } from '@src/response/presentation';
import { runRobotBusiness } from '@src/response/robotBusiness';
import { formatDamage } from '@src/utils/formatHelper';
import { isPrivateEvent } from '@src/utils/privateEvent';
import { useMessage } from '@src/utils/useMessage';
import { onResponse, useEvent } from 'alemonjs';

const names: Record<ScarecrowKind, string> = { equipment: '装备', skill: '功法', artifact: '本命物' };
const kinds: ScarecrowKind[] = ['equipment', 'skill', 'artifact'];
const backHome = { label: '返回稻草人', command: '/稻草人' };
const backSettings = { label: '返回配装设置', command: '/稻草人 配装' };

function parseNumber(raw: string | undefined): number | undefined {
  if (!raw || !/^\d{1,16}$/.test(raw)) {
    return undefined;
  }
  const value = Number(raw);

  return Number.isSafeInteger(value) ? value : undefined;
}

function selectionText(item: ScarecrowOverride) {
  if (item.value === undefined) {
    return item.name;
  }

  return `${item.name}（${item.kind === 'skill' ? '熟练度' : '等级'} ${item.value}）`;
}

function categorySummary(items: ScarecrowOverride[], kind: ScarecrowKind) {
  const selected = items.filter(item => item.kind === kind);

  return selected.length ? selected.map(selectionText).join('、') : '沿用当前';
}

function parseLoadoutCommand(text: string) {
  const input = text.trim().replace(/^[!！/#＃]?\s*稻草人(?:\s+|$)/, '');
  const [action, kind, slotArg, idArg, valueArg, ...extra] = input ? input.split(/\s+/) : [];
  const slot = parseNumber(slotArg);

  if (!action || (action === '配装' && kind === undefined)) {
    return action ? ({ mode: 'settings' } as const) : ({ mode: 'home' } as const);
  }
  if (!isScarecrowKind(kind) || extra.length) {
    return;
  }
  if (action === '配装' && valueArg === undefined) {
    const page = idArg === undefined ? 1 : parseNumber(idArg);

    if (!page || (slot === undefined && slotArg !== undefined)) {
      return;
    }

    return slot ? ({ mode: 'candidates', kind, slot, page } as const) : ({ mode: 'category', kind, page } as const);
  }
  if (!slot) {
    return;
  }
  if (action === '沿用' && idArg === undefined) {
    return { mode: 'save', kind, slot, templateId: 0, value: undefined, inherit: true } as const;
  }
  if (action === '试用') {
    const templateId = parseNumber(idArg);
    const value = parseNumber(valueArg);

    if (templateId !== undefined && (valueArg === undefined || value !== undefined)) {
      return { mode: 'save', kind, slot, templateId, ...(value === undefined ? {} : { value }) } as const;
    }
  }

  return undefined;
}

export default onResponse(selects, async event => {
  const [message] = useMessage();
  const [, next] = useEvent();
  const context = { bid: event.UserId, isPrivate: isPrivateEvent(event) };
  const command = parseLoadoutCommand(event.MessageText ?? '');

  if (!command) {
    await message.send(
      buildBubble({
        ...context,
        title: '稻草人 · 配装设置',
        sections: [{ lines: ['状态：配装参数无效，可回到设置页重新选择。'] }],
        footer: [backSettings]
      })
    );

    return;
  }
  const { mode } = command;
  const operation = mode === 'save' ? 'scarecrow.loadout-save' : 'scarecrow.loadout-view';
  const args =
    mode === 'save'
      ? {
          kind: command.kind,
          slot: command.slot,
          templateId: command.templateId,
          ...(command.value === undefined ? {} : { value: command.value }),
          ...(command.inherit ? { inherit: true } : {})
        }
      : mode === 'category'
        ? { kind: command.kind, page: command.page }
        : mode === 'candidates'
          ? { kind: command.kind, slot: command.slot, page: command.page }
          : {};
  const result = await runRobotBusiness(event, operation, args, parseScarecrowLoadout, next, async reply => {
    await message.send(
      buildBubble({
        ...context,
        title: '稻草人',
        sections: [{ lines: [`状态：${reply.text}`] }],
        footer: [backSettings, backHome]
      })
    );
  });

  if (result.handled) {
    return;
  }
  const { target, overrides, slots, choices, page, total, maxValue } = result.data;
  let input: BubbleInput;

  if (mode === 'home') {
    input = {
      title: `稻草人 · ${target.realmName}`,
      sections: [
        {
          lines: [
            `生命：${formatDamage(target.hp)}`,
            `物防：${formatDamage(target.physicalDefense)} · 法防：${formatDamage(target.magicDefense)}`,
            `配装：${overrides.length ? `已覆盖 ${overrides.length} 个槽位，其余沿用当前` : '沿用当前'}`
          ],
          actions: [
            { label: '挑战', command: '/挑战稻草人' },
            { label: '配装挑战', command: '/稻草人配装挑战' },
            { label: '配装设置', command: '/稻草人 配装' }
          ]
        }
      ],
      footer: [{ label: '返回我的活动', command: '/我的活动' }]
    };
  } else if (mode === 'settings' || mode === 'save') {
    input = {
      title: '稻草人 · 配装设置',
      sections: [
        {
          lines: [...kinds.map(kind => `${names[kind]}：${categorySummary(overrides, kind)}`), '用途：系统模板可以直接试用'],
          actions: kinds.map(kind => ({ label: `设置${names[kind]}`, command: kind === 'artifact' ? '/稻草人 配装 artifact 1' : `/稻草人 配装 ${kind}` }))
        }
      ],
      footer: [backHome, { label: '配装挑战', command: '/稻草人配装挑战' }]
    };
  } else if (mode === 'category') {
    input = {
      title: `稻草人 · 设置${names[command.kind]}`,
      sections: slots.length
        ? slots.map(slot => {
            const selected = overrides.find(item => item.kind === command.kind && item.slot === slot.id);

            return {
              title: slot.name,
              lines: [`配装：${selected ? selectionText(selected) : '沿用当前'}`],
              actions: [{ label: '选择', command: `/稻草人 配装 ${command.kind} ${slot.id}` }]
            };
          })
        : [{ lines: ['状态：当前没有可配置的槽位。'] }],
      nav: { current: page, total, command: `/稻草人 配装 ${command.kind} 0 {page}` },
      footer: [backSettings]
    };
  } else {
    const { kind, slot } = command;
    const selected = overrides.find(item => item.kind === kind && item.slot === slot);
    const slotName = slots.find(item => item.id === slot)?.name ?? names[kind];
    const adjust =
      maxValue !== undefined && selected?.templateId
        ? [{ label: '输入数值', command: `/稻草人 试用 ${kind} ${slot} ${selected.templateId} `, autoEnter: false }]
        : [];

    input = {
      title: `稻草人 · ${slotName}`,
      sections: [
        {
          lines: [
            `配装：${selected ? selectionText(selected) : '沿用当前'}`,
            ...(maxValue === undefined ? [] : [`范围：${kind === 'skill' ? '熟练度' : '等级'} 0 至 ${maxValue}，选择后可调整`]),
            ...(!choices.length ? ['状态：当前没有可试用的模板。'] : [])
          ],
          actions: [
            { label: '沿用当前', command: `/稻草人 沿用 ${kind} ${slot}` },
            { label: '模拟空槽', command: `/稻草人 试用 ${kind} ${slot} 0` }
          ]
        },
        ...choices.map(item => ({
          title: item.name,
          id: item.id,
          lines: [],
          actions: [{ label: '试用', command: `/稻草人 试用 ${kind} ${slot} ${item.id}` }]
        }))
      ],
      nav: { current: page, total, command: `/稻草人 配装 ${kind} ${slot} {page}` },
      footer: [...adjust, { label: `返回${names[kind]}设置`, command: `/稻草人 配装 ${kind}` }]
    };
  }
  await message.send(buildBubble({ ...context, ...input }));
});
