import { onResponse, useEvent } from 'alemonjs';
import { number, record } from '@src/api/schemas/ranking-values';
import { selects } from '@src/response/config';
import { runRobotBusiness } from '@src/response/robotBusiness';
import { detailBubble, errorBubble, listBubble, resultBubble } from '@src/response/presentation';
import { useMessage } from '@src/utils/useMessage';
import { pasturePetSections } from './detailRes';
import { showPendingSpiritPets, spiritPetAdmissionCommand } from './admission';
import { parseSpiritPetProfession, spiritPetExpansionButton, spiritPetProfessionButton } from './professionRes';

function parsePasture(input: unknown) {
  if (!input || typeof input !== 'object' || !('level' in input) || !('capacity' in input) || !('occupied' in input)) {
    throw new Error('灵宠山响应不完整');
  }

  const { level, capacity, occupied } = input;
  const selected = 'selectedPetId' in input ? input.selectedPetId : undefined;
  const active = 'selectedActive' in input && input.selectedActive === true;

  if (typeof level !== 'number' || typeof capacity !== 'number' || typeof occupied !== 'number' || (selected !== undefined && typeof selected !== 'number')) {
    throw new Error('灵宠山响应不完整');
  }

  const blockReason = 'selectedBlockReason' in input && typeof input.selectedBlockReason === 'string' ? input.selectedBlockReason : '';
  const experience = 'experience' in input && typeof input.experience === 'number' ? input.experience : undefined;
  const nextExpansion = 'nextExpansionExperience' in input && typeof input.nextExpansionExperience === 'number' ? input.nextExpansionExperience : 0;

  const profession = 'profession' in input ? parseSpiritPetProfession(input.profession) : undefined;

  return { level, capacity, occupied, selected, active, blockReason, experience, nextExpansion, profession, pets: pasturePetSections('pets' in input ? input.pets : undefined) };
}

function parseSelection(input: unknown) {
  const data = record(input);
  const pasture = parsePasture(data.pasture);
  const change = data.selection === undefined ? {} : record(data.selection);
  const previous = change.previous === undefined ? undefined : record(change.previous);
  const current = change.current === undefined ? undefined : record(change.current);
  const petLine = (subject: Record<string, unknown>) => `${typeof subject.name === 'string' ? subject.name : '灵宠'} #${number(subject.id)}`;
  const lines = [
    ...(previous && previous.id !== current?.id ? [`原出战：${petLine(previous)}`] : []),
    current ? `当前出战：${petLine(current)}` : pasture.selected ? `已指定灵宠 #${pasture.selected} 出战。` : '已取消灵宠出战。'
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
  const target = { isPrivate: event.isPrivate ?? false, bid: event.UserId };
  const loadout = { label: '灵宠配装', command: '/灵宠配装' };
  const pasture = { label: '返回灵宠山', command: '/灵宠山' };
  const encounters = { label: '秘境灵宠事件', command: '/秘境灵宠事件' };
  const acquire = [{ label: '秘境列表', command: '/秘境列表' }];

  const admission = /^(?:灵宠山|牧场|灵宠牧场)\s+(新增|替换)(?:\s+(?:灵宠\s+([1-9]\d*)(?:\s+([1-9]\d*))?|([1-9]\d*)))?$/.exec(command);
  const mode = admission?.[1];

  if (mode === '新增' || mode === '替换') {
    const focus = Number(admission?.[2] ?? 0);
    const page = Number(admission?.[3] ?? admission?.[4] ?? 1);

    if (Number.isSafeInteger(focus) && Number.isSafeInteger(page)) {
      await showPendingSpiritPets(event, next, mode, page, focus);

      return;
    }
  }
  if (/^(?:灵宠山|牧场|灵宠牧场)\s+(?:新增|替换)(?:\s|$)/.test(command)) {
    await message.send(errorBubble({ ...target, title: '待加入灵宠', reason: '可从灵宠山选择「新增」或「替换」。', footer: [pasture] }));

    return;
  }

  if (command.startsWith('灵宠出战')) {
    const value = /^灵宠出战\s+(取消|\d+)$/.exec(command)?.[1];
    const petId = value === '取消' ? 0 : Number(value);

    if (!Number.isSafeInteger(petId)) {
      await message.send(errorBubble({
        ...target, title: '灵宠出战', reason: '使用 /灵宠出战 取消 或 /灵宠出战 灵宠编号。',
        footer: [{ label: '返回灵宠山', command: '/灵宠山' }]
      }));

      return;
    }
    const changed = await runRobotBusiness(
      event,
      'spirit-pet.select',
      { petId },
      parseSelection,
      next
    );

    if (changed.handled) {
      return;
    }

    await message.send(
      resultBubble({
        ...target,
        title: '灵宠出战',
        status: 'done',
        lines: changed.data.lines,
        actions: changed.data.restoreId ? [{ label: '切回原灵宠', command: `/灵宠出战 ${changed.data.restoreId}` }] : [],
        footer: [{ label: '查看灵宠配装', command: '/灵宠配装' }, { label: '返回灵宠山', command: '/灵宠山' }, { label: '重新邀请', command: '/比试' }]
      })
    );

    return;
  }

  const result = await runRobotBusiness(event, 'spirit-pet.pasture', {}, parsePasture, next);

  if (result.handled) {
    return;
  }

  const { level, occupied, capacity, selected, active, blockReason, experience, nextExpansion, profession, pets } = result.data;

  if (command === '战宠') {
    const pet = pets.find(candidate => candidate.id === selected);

    await message.send(
      detailBubble({
        ...target,
        title: '战宠',
        groups: [{
          ...(pet ? { title: pet.title, id: pet.id } : {}),
          lines: [
            `状态：${active && pet ? '已设为出战' : selected ? '暂缓出战' : '未指定出战灵宠'}`,
            ...(blockReason ? [`原因：${blockReason}`] : []),
            ...(pet?.lines ?? [])
          ],
          actions: [
            ...(pet?.actions ?? []),
            { label: '选择战宠', command: '/灵宠山' },
            ...(selected ? [{ label: '取消出战', command: '/灵宠出战 取消' }] : [])
          ]
        }],
        footer: [
          ...(active && pet ? [{ label: '实战面板', command: '/战宠面板' }] : []),
          loadout, pasture
        ]
      })
    );

    return;
  }
  const canExpand = profession ? profession.nextExpansion?.unlocked === true : nextExpansion > 0;

  await message.send(
    listBubble({
      ...target,
      title: '灵宠山',
      header: [
        { label: '我的灵宠', command: '/我的灵宠' },
        loadout,
        spiritPetProfessionButton
      ],
      items: [{
        lines: [
          `灵宠山：${level} 阶 · ${occupied}/${capacity} 位`,
          ...(profession ? [`灵宠师经验：${profession.experience}/${profession.nextRankExperience || profession.maxExperience}`]
            : experience === undefined ? [] : [`灵宠师经验：${experience}${nextExpansion ? `/${nextExpansion}` : ' · 灵宠山已达最高阶'}`]),
          selected ? `出战：灵宠 #${selected}${active ? '' : ' · 暂缓出战'}` : '出战：空置'
        ],
        actions: [
          { label: '新增', command: spiritPetAdmissionCommand('新增') },
          { label: '替换', command: spiritPetAdmissionCommand('替换') }
        ]
      }, {
        lines: [],
        actions: [
          { label: '查看战宠', command: '/战宠' },
          ...(selected ? [{ label: '取消出战', command: '/灵宠出战 取消' }] : []),
          ...(canExpand ? [spiritPetExpansionButton] : [])
        ]
      }, ...pets, ...(pets.length ? [] : [{ lines: ['状态：暂无已入山灵宠'], actions: acquire }])],
      footer: [
        [encounters, { label: '万灵图', command: '/万灵图' }, { label: '灵宠历史', command: '/灵宠历史' }],
        [{ label: '返回洞府', command: '/我的洞府' }]
      ]
    })
  );
});
