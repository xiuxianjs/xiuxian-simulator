import { bloodlineArguments, bloodlineList } from './bloodlineFilter';
import { onResponse, useEvent } from 'alemonjs';
import { number, record, text } from '@src/api/schemas/ranking-values';
import { selects } from '@src/response/config';
import { runRobotBusiness } from '@src/response/robotBusiness';
import { errorBubble, listBubble, resultBubble } from '@src/response/presentation';
import { useMessage } from '@src/utils/useMessage';
import { firstPetGuidance, ownedPetList, petAvailability, petOwnerRealm } from './guidance';
import { spiritPetBloodlineName } from './statPresentation';
import { petLifeText } from './petLife';
import { showPendingSpiritPets, spiritPetAdmissionCommand } from './admission';
import { parseSpiritPetProfession, spiritPetExpansionButton, spiritPetProfessionButton } from './professionRes';

function parsePasturePet(value: unknown, picker: boolean) {
  const pet = record(value);

  return {
    id: number(pet.id),
    name: text(pet.displayName),
    realmName: typeof pet.realmName === 'string' ? pet.realmName : '',
    bloodline: number(pet.bloodline),
    power: typeof pet.power === 'number' && Number.isSafeInteger(pet.power) && pet.power >= 0 ? pet.power : undefined,
    life: picker ? '' : petLifeText(number(pet.remainingSeconds)),
    canSelect: pet.canSelect === true,
    needsOwnerRealm: pet.needsOwnerRealm === true,
    battleBlockReason: typeof pet.battleBlockReason === 'string' ? pet.battleBlockReason : ''
  };
}

function parsePasture(input: unknown) {
  const data = record(input);
  const paging = data.page === undefined ? undefined : {
    current: number(data.page),
    total: number(data.pages),
    count: number(data.total),
    selectedName: typeof data.selectedName === 'string' ? data.selectedName : ''
  };

  if (paging && (paging.current < 1 || paging.current > paging.total || paging.count < 0 || !Array.isArray(data.pets))) {
    throw new Error('战宠分页响应不完整');
  }
  const profession = data.profession === undefined ? undefined : parseSpiritPetProfession(data.profession);
  const canExpand = typeof data.canExpand === 'boolean' ? data.canExpand :
    profession ? profession.nextExpansion?.unlocked === true : typeof data.nextExpansionExperience === 'number' && data.nextExpansionExperience > 0;

  return {
    level: paging ? 0 : number(data.level),
    capacity: paging ? 0 : number(data.capacity),
    occupied: paging ? 0 : number(data.occupied),
    selected: data.selectedPetId === undefined ? undefined : number(data.selectedPetId),
    active: data.selectedActive === true,
    selectionBlockReason: typeof data.selectionBlockReason === 'string' ? data.selectionBlockReason : '',
    pets: Array.isArray(data.pets) ? data.pets.map(pet => parsePasturePet(pet, !!paging)) : [],
    availability: petAvailability(data.availability),
    petCareCapacity: typeof data.petCareCapacity === 'number' ? data.petCareCapacity : 0,
    canExpand,
    paging
  };
}

function parseSelection(input: unknown) {
  const data = record(input);
  const selected = data.pasture === undefined && data.selection !== undefined ? undefined : parsePasture(data.pasture).selected;
  const change = data.selection === undefined ? {} : record(data.selection);
  const previous = change.previous === undefined ? undefined : record(change.previous);
  const current = change.current === undefined ? undefined : record(change.current);
  const petLine = (subject: Record<string, unknown>) => `${typeof subject.name === 'string' ? subject.name : '灵宠'} #${number(subject.id)}`;
  const lines = [
    ...(previous && previous.id !== current?.id ? [`原出战：${petLine(previous)}`] : []),
    current ? `当前出战：${petLine(current)}` : selected ? `已指定灵宠 #${selected} 出战。` : '已取消灵宠出战。'
  ];

  if (Array.isArray(change.inactiveLoadout)) {
    for (const input of change.inactiveLoadout.map(record)) {
      const name = typeof input.name === 'string' && input.name ? input.name : '资产';
      const slot = typeof input.slotName === 'string' && input.slotName ? `${input.slotName} · ` : '';
      const requirement = typeof input.requiredRealm === 'string' && input.requiredRealm ? ` · 需要${input.requiredRealm}` : '';

      lines.push(`暂未生效：${slot}${name} #${number(input.assetId)}${requirement}`);
    }
  }
  if (Array.isArray(change.sets)) {
    for (const set of change.sets.map(record)) {
      const inactive = Array.isArray(set.effects) ? set.effects.map(record).filter(effect => effect.active === false) : [];

      if (inactive.length) {
        const thresholds = inactive.map(effect => number(record(effect.effect).pieces)).join('、');
        const name = typeof set.name === 'string' && set.name ? set.name : '套装';

        lines.push(`套装：${name} · 生效 ${number(set.count)} 件 · ${thresholds} 件效果暂未生效`);
      }
    }
  }
  if (previous && !current) {
    lines.push('配装保存在出战位。');
  }

  return { lines, restoreId: change.canRestore === true && previous ? number(previous.id) : undefined };
}

export default onResponse(selects, async event => {
  const [, next] = useEvent();
  const [message] = useMessage();
  const command = event.MessageText.trim().replace(/^[/!！#＃]/, '');
  const target = { isPrivate: event.isPrivate ?? false, bid: event.UserId, bar: false as const };
  const battlePanel = { label: '返回灵宠面板', command: '/灵宠面板' };
  const pasture = { label: '返回灵宠山', command: '/灵宠山' };

  const admission = /^(?:灵宠山|牧场|灵宠牧场)\s+(新增|替换)(?:\s+灵宠\s+([1-9]\d*))?(?:\s+([凡灵珍奇神]))?(?:\s+([1-9]\d*))?(?:\s+(筛选))?$/.exec(command);
  const mode = admission?.[1];

  if (mode === '新增' || mode === '替换') {
    const focus = Number(admission?.[2] ?? 0);
    const page = Number(admission?.[4] ?? 1);

    if (Number.isSafeInteger(focus) && Number.isSafeInteger(page)) {
      await showPendingSpiritPets(event, next, mode, page, focus, admission?.[3], !!admission?.[5]);

      return;
    }
  }
  if (/^(?:灵宠山|牧场|灵宠牧场)\s+(?:新增|替换)(?:\s|$)/.test(command)) {
    await message.send(errorBubble({ ...target, title: '待加入灵宠', reason: '可从灵宠山选择「加入灵宠」或「替换饲养位」。', footer: [pasture] }));

    return;
  }

  if (command.startsWith('灵宠出战')) {
    const select = /^灵宠出战\s+(取消|\d+)(?:\s+(比试))?$/.exec(command);
    const petId = select?.[1] === '取消' ? 0 : Number(select?.[1]);
    const spar = select?.[2] === '比试' ? ' 比试' : '';

    if (!Number.isSafeInteger(petId)) {
      await message.send(
        errorBubble({
          ...target,
          title: '灵宠出战',
          reason: '使用 /灵宠出战 取消 或 /灵宠出战 灵宠编号。',
          footer: [battlePanel]
        })
      );

      return;
    }
    const changed = await runRobotBusiness(event, 'spirit-pet.select', { bubbleOnly: true, petId }, parseSelection, next);

    if (changed.handled) {
      return;
    }

    await message.send(
      resultBubble({
        ...target,
        title: '灵宠出战',
        status: 'done',
        lines: changed.data.lines,
        actions: changed.data.restoreId ? [{ label: '切回原灵宠', command: `/灵宠出战 ${changed.data.restoreId}${spar}` }] : [],
        footer: [battlePanel, ...(spar ? [{ label: '前往队伍比试', command: '/队伍比试' }] : [])]
      })
    );

    return;
  }

  const selection = /^选择战宠(?:\s+(比试))?(?:\s+([凡灵珍奇神]))?(?:\s+([1-9]\d*))?(?:\s+(筛选))?$/.exec(command);
  const page = Number(selection?.[3] ?? 1);

  if (command.startsWith('选择战宠') && (!selection || !Number.isSafeInteger(page))) {
    await message.send(errorBubble({ ...target, title: '选择战宠', reason: '可从灵宠面板打开战宠列表。', footer: [battlePanel] }));

    return;
  }
  const request = selection ? { pageOnly: true, page, ...bloodlineArguments(selection[2] ?? '') } : { pageOnly: true };
  const result = await runRobotBusiness(event, 'spirit-pet.pasture', request, parsePasture, next);

  if (result.handled) {
    return;
  }

  const { level, occupied, capacity, selected, active, selectionBlockReason, canExpand, paging, pets, availability } = result.data;
  const combatLines = (pet: ReturnType<typeof parsePasturePet>) => [
    `${pet.realmName ? `境界：${pet.realmName} · ` : '血脉：'}${spiritPetBloodlineName(pet.bloodline)}`,
    ...(pet.power === undefined ? [] : [`${pet.id === selected && active ? '战力' : '预计战力'}：${pet.power.toLocaleString('zh-CN')}`])
  ];
  const join = { label: '加入灵宠', command: spiritPetAdmissionCommand('新增') };
  const empty =
    availability && !availability.pending
      ? availability.listed
        ? { lines: ['状态：暂无已入山灵宠', '建议：已上架的灵宠可下架后入山。'], actions: [{ label: '我的上架', command: '/我的上架' }] }
        : firstPetGuidance()
      : { lines: ['状态：暂无已入山灵宠', '建议：从待加入列表选一只加入灵宠山。'], actions: [join] };

  if (selection) {
    const spar = selection[1] ? ' 比试' : '';
    const grade = selection[2] ?? '';
    const base = `/选择战宠${spar}`;
    const candidates = !paging && grade ? pets.filter(pet => spiritPetBloodlineName(pet.bloodline) === grade) : pets;
    const pageSize = 4;
    const count = paging?.count ?? candidates.length;
    const total = paging?.total ?? Math.max(1, Math.ceil(count / pageSize));
    const current = paging?.current ?? Math.min(page, total);
    const visible = paging ? candidates : candidates.slice((current - 1) * pageSize, current * pageSize);
    const selectedName = paging?.selectedName ?? pets.find(pet => pet.id === selected)?.name;
    const currentLabel = selectedName ? `${selectedName} #${selected}` : '空置';

    await message.send(
      bloodlineList({
        ...target,
        title: '选择战宠',
        sections: [
          { lines: [`当前出战：${currentLabel}`, ...(selectionBlockReason ? [`原因：${selectionBlockReason}`] : [])] },
          ...visible.map(pet => ({
            title: pet.name,
            id: pet.id,
            lines: [
              ...combatLines(pet),
              `状态：${pet.id === selected ? (active ? '出战中' : '暂缓出战') : pet.canSelect ? '可出战' : '暂不可出战'}`,
              ...(pet.battleBlockReason ? [`原因：${pet.battleBlockReason}`] : [])
            ],
            actions:
              pet.id !== selected && pet.canSelect && !selectionBlockReason
                ? [{ label: '设为出战', command: `/灵宠出战 ${pet.id}${spar}` }]
                : pet.needsOwnerRealm
                  ? [petOwnerRealm]
                  : []
          })),
          ...(candidates.length ? [] : [grade ? { lines: [`灵宠山暂无${grade}血脉灵宠`] } : empty])
        ],
        nav: total > 1 ? { current, total, count, command: `${base}${grade ? ` ${grade}` : ''} {page}` } : undefined,
        footer: [...(spar && selected && !selectionBlockReason ? [{ label: '取消出战', command: '/灵宠出战 取消 比试' }] : []), battlePanel]
      }, { base, grade, page: current, menu: !!selection[4] })
    );

    return;
  }

  await message.send(
    listBubble({
      ...target,
      title: '灵宠山',
      header: [{ ...ownedPetList, label: '我的灵宠' }, spiritPetProfessionButton],
      items: [
        {
          lines: [
            `饲养位：${occupied}/${capacity} · ${level} 阶`,
            ...(result.data.petCareCapacity ? [`未出战灵宠可照看 ${result.data.petCareCapacity} 块灵田`] : [])
          ],
          actions: [
            ...(pets.length && (availability?.pending ?? true) ? [join] : []),
            ...(pets.length ? [{ label: '替换饲养位', command: spiritPetAdmissionCommand('替换') }] : []),
            ...(canExpand ? [spiritPetExpansionButton] : [])
          ]
        },
        ...pets.map(pet => ({
          title: pet.name,
          id: pet.id,
          lines: [...(pet.id === selected ? [`状态：${active ? '出战中' : '暂缓出战'}`] : []), ...combatLines(pet), `剩余寿命：${pet.life}`],
          actions: [{ label: '查看灵宠', command: `/灵宠详情 ${pet.id}` }]
        })),
        ...(pets.length ? [] : [empty])
      ],
      footer: [
        { label: '查看战宠', command: '/灵宠面板' },
        { label: '灵宠历史', command: '/灵宠历史' },
        { label: '返回洞府', command: '/我的洞府' }
      ]
    })
  );
});
