import { exitSpiritPetPreview } from '@src/response/spiritPet/previewExitRes';
import { onResponse, useEvent } from 'alemonjs';
import { number, record, text } from '@src/api/schemas/ranking-values';
import { selects } from '@src/response/config';
import { formatSetEffectLine } from '@src/response/equipment/setEffectFormat';
import { confirmBubble, detailBubble, errorBubble, listBubble, resultBubble } from '@src/response/presentation';
import { runRobotBusiness } from '@src/response/robotBusiness';
import { useMessage } from '@src/utils/useMessage';
import { firstPetGuidance, petAvailability, petOwnerRealm } from './guidance';
import { spiritPetAdmissionCommand } from './admission';
import { petLifeText } from './petLife';
import { readSpiritPetPortrait } from '@src/api/bot/spirit-pet-portraits';
import { spiritPetStatBreakdown } from './statPresentation';

const overview = { label: '返回灵宠配装', command: '/灵宠配装' };
const battlePanel = { label: '返回灵宠面板', command: '/灵宠面板' };
const confirmCommand = '/确认灵宠配装';
const assetKinds = new Map([
  ['装备', 'equipment'],
  ['功法', 'skill_book']
]);
const referencePattern = /^r1_[a-z0-9]{1,13}_sl_[a-z0-9]{1,13}_[a-f0-9]{24}$/;
const slotPattern = /^(?:equipment:[1-9]\d{0,15}|battle|passive|divine)$/;

function positiveInt(value: string | undefined) {
  return value && /^[1-9]\d*$/.test(value) && Number.isSafeInteger(Number(value)) ? Number(value) : 0;
}

function validRef(value: unknown): value is string {
  return typeof value === 'string' && referencePattern.test(value) && [...`${confirmCommand} ${value}`].length <= 80;
}

function loadoutEntry(input: unknown) {
  const entry = record(input);

  return {
    id: number(entry.assetId),
    slot: text(entry.slot),
    slotName: typeof entry.slotName === 'string' && entry.slotName ? entry.slotName : '出战槽位',
    name: text(entry.name) || '原配置实例',
    requirement: text(entry.requiredRealm),
    active: entry.active === true
  };
}

function setLines(value: unknown) {
  if (!Array.isArray(value)) {
    return [];
  }

  return value.map(raw => {
    const set = record(raw);
    const name = typeof set.name === 'string' ? set.name : `套装 #${number(set.id)}`;
    const effects = Array.isArray(set.effects)
      ? set.effects.map(rawEffect => {
          const effect = record(rawEffect);

          return formatSetEffectLine(record(effect.effect), effect.active === true);
        })
      : [];

    return [`套装：${name} · ${number(set.count)} 件生效`, ...effects].join(' · ');
  });
}

export default onResponse(selects, async event => {
  const [, next] = useEvent();
  const [message] = useMessage();
  const target = { isPrivate: event.isPrivate ?? false, bid: event.UserId, bar: false as const };
  const [action, ...args] = event.MessageText.trim()
    .replace(/^[/!！#＃]/, '')
    .split(/\s+/);
  const invalid = async (reason: string) => {
    await message.send(errorBubble({ ...target, title: '灵宠配装', reason, footer: [overview] }));
  };

  if (action === '战宠' || action === '灵宠面板' || action === '战宠面板') {
    const pasture = { label: '返回灵宠山', command: '/灵宠山' };

    const showBreakdown = args.length === 1 && args[0] === '明细';

    if (args.length && !showBreakdown) {
      await message.send(
        errorBubble({
          ...target,
          title: '灵宠面板',
          reason: '使用 /灵宠面板 查看当前战宠。',
          footer: [pasture]
        })
      );

      return;
    }

    const result = await runRobotBusiness(event, 'spirit-pet.loadout-overview', { panel: true }, record, next);

    if (result.handled) {
      return;
    }
    const data = result.data;
    const petId = typeof data.petId === 'number' ? data.petId : 0;
    const block = typeof data.blockReason === 'string' ? data.blockReason : '';
    const selectionBlock = typeof data.selectionBlockReason === 'string' ? data.selectionBlockReason : '';
    const life = typeof data.life === 'number' ? data.life : undefined;
    const breakdown = spiritPetStatBreakdown(data.statBreakdown);
    const skills = (
      [
        ['战技', data.battleSkill],
        ['神通', data.divineSkill],
        ['被动', data.passiveSkill]
      ] as const
    ).flatMap(([label, value]) => (typeof value === 'string' && value ? [`${label}：${value}`] : []));
    const stats =
      life === undefined
        ? ['状态：当前服务版本尚未提供实战属性']
        : [
            `生命上限：${life} · 速度 ${number(data.speed)}`,
            `攻击：物攻 ${number(data.physicalAttack)} · 法攻 ${number(data.magicAttack)}`,
            `防御：物防 ${number(data.physicalDefense)} · 法防 ${number(data.magicDefense)}`,
            ...(skills.length ? skills : ['功法技能：未配置'])
          ];

    if (showBreakdown) {
      await message.send(
        detailBubble({
          ...target,
          title: '灵宠属性明细（配装前）',
          groups: [
            {
              ...(petId ? { title: text(data.petName), id: petId } : {}),
              lines: petId ? (block ? [`原因：${selectionBlock || block}`] : breakdown.length ? breakdown : ['状态：暂无属性明细']) : ['状态：未指定出战灵宠']
            }
          ],
          footer: [battlePanel]
        })
      );

      return;
    }

    const availability = petAvailability(data.availability);
    const choose = { label: petId ? '更换战宠' : '选择战宠', command: '/选择战宠' };
    const empty =
      !availability || availability.entered
        ? { lines: ['状态：未指定出战灵宠', '建议：从已入山的灵宠中选择一只出战。'], actions: [choose] }
        : availability.pending
          ? {
              lines: ['状态：已有灵宠，尚未入山', '建议：加入灵宠山后可指定出战。'],
              actions: [{ label: '加入灵宠', command: spiritPetAdmissionCommand('新增') }]
            }
          : availability.listed
            ? { lines: ['状态：可用的灵宠已上架', '建议：下架并加入灵宠山后可指定出战。'], actions: [{ label: '我的上架', command: '/我的上架' }] }
            : firstPetGuidance();
    const image = petId && !block ? await readSpiritPetPortrait(event, data.petSpecies, data.petBloodline) : undefined;

    await message.send(
      detailBubble({
        ...target,
        title: '灵宠面板',
        image,
        groups: [
          {
            ...(petId ? { title: text(data.petName), id: petId } : {}),
            lines: petId
              ? [
                  `状态：${block ? '暂缓出战' : '出战中'}`,
                  `境界：${text(data.petRealm)}`,
                  ...(typeof data.coTalent === 'string' ? [`共斗天赋：${data.coTalent}`] : []),
                  ...(typeof data.remainingSeconds === 'number' ? [`剩余寿命：${petLifeText(data.remainingSeconds)}`] : []),
                  ...(block ? [`原因：${selectionBlock || block}`] : stats)
                ]
              : empty.lines,
            actions: petId
              ? [
                  ...(data.needsOwnerRealm === true ? [petOwnerRealm] : []),
                  ...(!selectionBlock ? [choose, { label: '取消出战', command: '/灵宠出战 取消' }] : [])
                ]
              : empty.actions
          }
        ],
        footer: [
          ...(petId ? [{ label: '培养与寿命', command: `/灵宠详情 ${petId} 战宠` }] : []),
          ...(petId && !block && breakdown.length ? [{ label: '属性明细', command: '/灵宠面板 明细' }] : []),
          { label: '灵宠配装', command: '/灵宠配装' },
          pasture
        ]
      })
    );

    return;
  }

  if (action === '灵宠配装') {
    const requested = positiveInt(args[0] ?? '1');

    if (!requested || args.length > 1) {
      return invalid('使用 /灵宠配装 或填写页码。');
    }
    const result = await runRobotBusiness(event, 'spirit-pet.loadout-overview', { pageOnly: true, page: requested }, record, next);

    if (result.handled) {
      return;
    }
    const data = result.data;
    const rows = Array.isArray(data.entries) ? data.entries.map(loadoutEntry).filter(row => row.slot !== 'soul_artifact') : [];
    const pageSize = 5;
    // Older services return all slots and no page metadata.
    const paged = typeof data.page === 'number' && data.page > 0 && typeof data.pages === 'number' && data.pages > 0;
    const count = paged ? number(data.total) : rows.length;
    const total = paged ? number(data.pages) : Math.max(1, Math.ceil(count / pageSize));
    const current = paged ? number(data.page) : Math.min(requested, total);
    const visible = paged ? rows : rows.slice((current - 1) * pageSize, current * pageSize);
    const activePet = data.petId
      ? `${text(data.petName)} #${number(data.petId)} · ${text(data.petRealm)}${data.canFight === true ? '' : ' · 暂缓出战'}`
      : '空置';

    await message.send(
      listBubble({
        ...target,
        title: '灵宠配装',
        header: [...assetKinds.keys()].map(label => ({ label: `选${label}`, command: `/灵宠选装 ${label}` })),
        items: [
          { lines: [`出战：${activePet}`, '配装：保存在出战位', ...setLines(data.sets), ...(rows.length ? [] : ['配置：当前没有已配置的资产'])] },
          ...visible.map(row => ({
            title: row.name,
            id: row.id,
            lines: [`槽位：${row.slotName} · ${row.active ? '已生效' : '暂未生效'}`, ...(row.requirement ? [`境界要求：${row.requirement}`] : [])],
            actions: slotPattern.test(row.slot) ? [{ label: '解除配置', command: `/解除灵宠配置 ${row.slot} ${row.id}` }] : []
          }))
        ],
        nav: { current, total, count, command: '/灵宠配装 {page}' },
        footer: [battlePanel]
      })
    );

    return;
  }

  if (action === '灵宠选装') {
    const label = args[0];
    const kind = assetKinds.get(label);
    const page = positiveInt(args[1] ?? '1');

    if (!kind || !page || args.length > 2) {
      return invalid('可从配装页选择装备或功法。');
    }
    const result = await runRobotBusiness(event, 'spirit-pet.loadout-candidates', { kind, page, pageOnly: true }, record, next);

    if (result.handled) {
      return;
    }
    const data = result.data;
    const items = (Array.isArray(data.items) ? data.items : []).map(input => {
      const row = record(input);
      const entry = loadoutEntry(row);

      return {
        title: entry.name,
        id: entry.id,
        lines: [
          `槽位：${entry.slotName}`,
          ...(row.selectable === false ? ['状态：当前灵宠未达到配置境界'] : []),
          ...(kind === 'equipment'
            ? entry.requirement
              ? [`境界要求：${entry.requirement}`]
              : []
            : [`状态：${row.fromPlayer === true ? '主角使用中' : '空闲'}${entry.requirement ? ` · 需要${entry.requirement}` : ''}`])
        ],
        actions: row.selectable === true ? [{ label: kind === 'equipment' ? '佩戴' : '配置', command: `/配置灵宠装备 ${label} ${entry.id}` }] : []
      };
    });

    await message.send(
      listBubble({
        ...target,
        title: `灵宠选装 · ${label}`,
        items: items.length
          ? items
          : [
              {
                lines: label === '装备' ? ['状态：当前没有可供灵宠佩戴的空闲装备'] : ['状态：当前没有可配置的功法', '条件：需为已学习的战技、被动或神通'],
                actions: [{ label: `查看我的${label}`, command: `/我的${label}` }]
              }
            ],
        nav: { current: number(data.page), total: number(data.pages), count: number(data.total), command: `/灵宠选装 ${label} {page}` },
        footer: [...(items.length && items.every(item => item.actions.length === 0) ? [{ label: '更换战宠', command: '/选择战宠' }] : []), overview]
      })
    );

    return;
  }

  if (action === '确认灵宠配装') {
    if (args.length !== 1 || !validRef(args[0])) {
      return invalid('确认编号无效，请重新查看移装预览。');
    }
    const result = await runRobotBusiness(event, 'spirit-pet.loadout-confirm', { confirmationRef: args[0] }, data => record(record(data).loadout), next);

    if (!result.handled) {
      await sendConfigured(result.data);
    }

    return;
  }

  if (action === '解除灵宠配置') {
    const assetId = positiveInt(args[1]);

    if (args.length !== 2 || !slotPattern.test(args[0]) || !assetId) {
      return invalid('请在出战位选择要解除的资产。');
    }
    const result = await runRobotBusiness(event, 'spirit-pet.loadout-clear', { slot: args[0], assetId }, record, next);

    if (!result.handled) {
      await message.send(
        resultBubble({
          ...target,
          title: '解除灵宠配置',
          status: 'done',
          lines: [`结果：已解除出战位配置 #${assetId}`],
          footer: [overview, battlePanel]
        })
      );
    }

    return;
  }

  if (action !== '配置灵宠装备') {
    next();

    return;
  }
  const kind = assetKinds.get(args[0]);
  const assetId = positiveInt(args[1]);

  if (args.length !== 2 || !kind || !assetId) {
    return invalid('使用 /配置灵宠装备 装备|功法 实例编号。');
  }
  const result = await runRobotBusiness(event, 'spirit-pet.loadout-begin', { kind, assetId }, data => record(record(data).loadout), next);

  if (result.handled) {
    return;
  }
  const quote = result.data;
  const reference = quote.confirmationRef;

  if (reference === undefined) {
    await sendConfigured(quote);

    return;
  }
  if (!validRef(reference)) {
    return invalid('当前预览不可确认，请重新选择资产。');
  }
  const entry = loadoutEntry(quote.entry);
  const replacesId = quote.replacesId === undefined ? 0 : number(quote.replacesId);
  const replacesName = typeof quote.replacesName === 'string' ? quote.replacesName : '原配置实例';
  const changes = [
    ...(quote.fromPlayer === true ? [`主角：${entry.slotName}会空出`] : []),
    ...(replacesId && replacesId !== entry.id ? [`灵宠出战位：会解除${replacesName} #${replacesId}`] : [])
  ];

  await message.send(
    confirmBubble({
      ...target,
      title: quote.fromPlayer === true ? '功法移用预览' : '灵宠配装替换预览',
      target: [`配置：${entry.name} #${entry.id} · ${entry.slotName}`, '时限：预览有效 5 分钟'],
      risks: changes,
      actions: [{ label: quote.fromPlayer === true ? '确认移用' : '确认替换', command: `${confirmCommand} ${reference}` }],
      back: exitSpiritPetPreview(reference)
    })
  );

  async function sendConfigured(value: Record<string, unknown>) {
    const entry = loadoutEntry(value.entry);

    await message.send(
      resultBubble({
        ...target,
        title: '灵宠配装',
        status: 'done',
        lines: [`结果：${entry.name} #${entry.id} 已配置到${entry.slotName}`],
        footer: [overview, { label: '解除配置', command: `/解除灵宠配置 ${entry.slot} ${entry.id}` }]
      })
    );
  }
});
