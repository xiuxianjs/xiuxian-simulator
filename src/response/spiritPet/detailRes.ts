import { exitSpiritPetPreview } from '@src/response/spiritPet/previewExitRes';
import { onResponse, useEvent } from 'alemonjs';
import { number, record, text } from '@src/api/schemas/ranking-values';
import { selects } from '@src/response/config';
import { buildBubble, confirmBubble, detailBubble, errorBubble, listBubble, resultBubble, type BubbleAction } from '@src/response/presentation';
import { runRobotBusiness } from '@src/response/robotBusiness';
import { useMessage } from '@src/utils/useMessage';
import { spiritPetAdmissionCommand, showPendingSpiritPets } from './admission';
import { petLifeText } from './petLife';

const pasture = { label: '返回灵宠山', command: '/灵宠山' };
const history = { label: '灵宠历史', command: '/灵宠历史' };
const battlePanel = { label: '灵宠面板', command: '/灵宠面板' };
const collectionCommand = '/我的灵宠';
const collectionFilters = new Map([
  ['全部', ''],
  ['灵宠山', 'pasture'],
  ['已上架', 'listed']
]);
const bloodlines = ['', '凡', '灵', '珍', '奇', '神'];
const growthLabels = { rebirth: '提升血脉', ascend: '提升神阶', 'extend-life': '延寿' };
const growthActions = new Map<string, keyof typeof growthLabels>([
  ['灵宠提升血脉', 'rebirth'], ['灵宠返祖', 'rebirth'],
  ['灵宠提升神阶', 'ascend'], ['灵宠升阶', 'ascend'],
  ['灵宠延寿', 'extend-life']
] as const);
const states = new Map([
  ['pasture', '已入山'],
  ['storage', '未入山'],
  ['listed', '已上架'],
  ['dead', '已寿尽'],
  ['devoured', '已吞噬']
]);
const confirmCommand = '/确认灵宠进阶';
const confirmLifeCommand = '/确认灵宠延寿';
const confirmMoveOutCommand = '/确认灵宠移出';
const validMoveOutRef = (value: unknown): value is string => typeof value === 'string' &&
  /^r1_[a-z0-9]{1,13}_po_[a-z0-9]{1,13}_[a-f0-9]{24}$/.test(value) && [...`${confirmMoveOutCommand} ${value}`].length <= 80;
const referencePattern = /^r1_[a-z0-9]{1,13}_sp_[a-z0-9]{1,13}_[a-f0-9]{24}$/;
const ownerTime = new Intl.DateTimeFormat('zh-CN', { timeZone: 'Asia/Shanghai', hour: '2-digit', minute: '2-digit', second: '2-digit' });
const ownerDateTime = new Intl.DateTimeFormat('zh-CN', { timeZone: 'Asia/Shanghai', dateStyle: 'short', timeStyle: 'short' });

function petDetailAction(petId: number) {
  return { label: '查看灵宠', command: `/灵宠详情 ${petId}` };
}

function nextPlayTime(value: unknown) {
  const time = new Date(typeof value === 'string' ? value : '');

  return Number.isFinite(time.getTime()) ? `时间：${ownerTime.format(time)} 可再次玩耍` : '';
}

export function parsePet(input: unknown) {
  const pet = record(input);
  const endedAt = new Date(typeof pet.endedAt === 'string' ? pet.endedAt : '');

  return {
    id: number(pet.id),
    name: text(pet.displayName),
    state: text(pet.state),
    realmName: typeof pet.realmName === 'string' ? pet.realmName : '',
    life: petLifeText(number(pet.remainingSeconds)),
    endedAt: Number.isFinite(endedAt.getTime()) ? ownerDateTime.format(endedAt) : '',
    deathClearedSelection: pet.deathClearedSelection === true,
    bloodline: number(pet.bloodline),
    rank: number(pet.rank),
    cultivationGainPercent: typeof pet.cultivationGainPercent === 'number' ? pet.cultivationGainPercent : undefined,
    bloodlineAttributePercent: typeof pet.bloodlineAttributePercent === 'number' ? pet.bloodlineAttributePercent : undefined,
    bloodlineRefinement: typeof pet.bloodlineRefinement === 'number' ? pet.bloodlineRefinement : 0,
    bloodlineRefinementCap: typeof pet.bloodlineRefinementCap === 'number' ? pet.bloodlineRefinementCap : 0,
    godRankMax: typeof pet.godRankMax === 'number' ? pet.godRankMax : undefined,
    godRankPaused: pet.godRankPaused === true,
    godRankBonusPercent: typeof pet.godRankBonusPercent === 'number' ? pet.godRankBonusPercent : undefined,
    affection: number(pet.affection),
    relation: text(pet.relation),
    nextPlay: nextPlayTime(pet.nextPlayAt),
    canPlay: pet.canPlay === true,
    canMove: pet.canMove === true,
    canSelect: pet.canSelect === true,
    selectedForBattle: pet.selectedForBattle === true,
    battleBlockReason: typeof pet.battleBlockReason === 'string' ? pet.battleBlockReason : '',
    canExtendLife: pet.canExtendLife === true,
    growth: pet.growth,
    goal: typeof pet.goal === 'number' ? number(pet.goal) : 0,
    cultivation: typeof pet.cultivation === 'number' ? number(pet.cultivation) : 0,
    canTrain: pet.canTrain === true,
    canBreakthrough: pet.canBreakthrough === true
  };
}

function validRef(reference: string) {
  return referencePattern.test(reference) && [...`${confirmCommand} ${reference}`].length <= 80;
}

function refinementText(steps: number) {
  return `+${(steps / 4).toFixed(2)} 倍`;
}

function growthPresentation(quote: Record<string, unknown>) {
  const cost = record(quote.cost);
  const names = record(quote.materialNames);

  if (!Array.isArray(cost.materials)) {
    throw new Error('灵宠养成费用不完整');
  }
  const costs = cost.materials.map(item => {
    const material = record(item);

    return `${text(names[number(material.itemId)])} ×${number(material.quantity)}`;
  });

  const stones = number(cost.spiritStones);

  if (stones > 0) {
    costs.push(`灵石 ×${stones.toLocaleString('zh-CN')}`);
  }

  if (quote.kind === 'extend-life') {
    const life = record(quote.life);
    const before = petLifeText(number(life.beforeSeconds));
    const after = petLifeText(number(life.afterSeconds));

    return { costs, lines: [`剩余寿命：${before} → ${after}（+${number(life.addedDays)} 天）`] };
  }
  if (typeof quote.nextRefinement === 'number' && quote.nextRefinement > 0) {
    return { costs, lines: [
      `血脉精修：${refinementText(typeof quote.refinement === 'number' ? quote.refinement : 0)} → ${refinementText(quote.nextRefinement)}`,
      `收益：${text(quote.effect)}`
    ] };
  }

  const next = number(quote.nextGrade);
  const rank = number(quote.rank);
  const bloodline = number(quote.bloodline);
  const change = quote.kind === 'ascend' ? `神阶：${rank} → ${next}` : `血脉：${bloodlines[bloodline]} → ${bloodlines[next]}`;
  const lines = [change, `收益：${text(quote.effect)}`];

  if (quote.kind === 'rebirth' && next === 5) {
    lines.push('进度：达到神血脉');
  }

  return { costs, lines };
}

function parseGrowth(input: unknown) {
  const quote = record(input);
  const reference = text(quote.confirmationRef);

  if (!validRef(reference)) {
    throw new Error('灵宠养成预览不完整');
  }

  return { id: number(quote.petId), name: text(quote.displayName), ...growthPresentation(quote), reference };
}

export default onResponse(selects, async event => {
  const [, next] = useEvent();
  const [message] = useMessage();
  const target = { isPrivate: event.isPrivate ?? false, bid: event.UserId };
  const [action, argument, direction, ...extra] = event.MessageText.trim().replace(/^[/!！#＃]/, '').split(/\s+/);
  const growthKind = growthActions.get(action);
  const invalid = async (reason: string) => {
    await message.send(errorBubble({ ...target, title: growthKind ? growthLabels[growthKind] : action, reason, footer: [pasture] }));
  };

  if (action === '灵宠' || action === '我的灵宠') {
    // Old links from the collection open the mountain queue.
    if (argument === '未入山') {
      const legacyPage = Number(direction ?? '1');

      if (extra.length || !/^[1-9]\d*$/.test(direction ?? '1') || !Number.isSafeInteger(legacyPage)) {
        return invalid('可从灵宠山打开待加入列表。');
      }

      await showPendingSpiritPets(event, next, '新增', legacyPage);

      return;
    }
    const filterName = argument === '牧场' ? '灵宠山' : argument;
    const hasFilter = filterName !== undefined && collectionFilters.has(filterName);
    const filter = hasFilter ? filterName : '全部';
    const pageText = (hasFilter ? direction : argument) ?? '1';
    const page = Number(pageText);

    if (extra.length || (!hasFilter && direction !== undefined) ||
      !/^[1-9]\d*$/.test(pageText) || !Number.isSafeInteger(page)) {
      return invalid('可用 /我的灵宠 查看持有灵宠。');
    }
    const result = await runRobotBusiness(event, 'spirit-pet.collection', { state: collectionFilters.get(filter), page }, record, next);

    if (result.handled) {
      return;
    }
    const data = result.data;
    const current = number(data.page);
    const selected = typeof data.selectedPetId === 'number' ? data.selectedPetId : 0;
    const items = Array.isArray(data.pets) ? data.pets.map(value => {
      const pet = parsePet(value);

      return {
        title: pet.name,
        id: pet.id,
        lines: [
          `状态：${states.get(pet.state) ?? '未知'}${pet.id === selected ? (data.selectedActive === true ? ' · 出战中' : ' · 暂缓出战') : ''}`,
          ...(pet.realmName ? [`境界：${pet.realmName}`] : []),
          `剩余寿命：${pet.life}`
        ],
        actions: [{ label: '查看灵宠', command: `/灵宠详情 ${pet.id} 持有 ${filter} ${current}` }]
      };
    }) : [];

    await message.send(buildBubble({
      ...target,
      title: '我的灵宠',
      header: [...collectionFilters.keys()].filter(name => name !== filter).map(name => ({ label: name, command: name === '全部' ? collectionCommand : `${collectionCommand} ${name}` })),
      sections: [
        { lines: [`筛选：${filter}`] },
        ...items,
        ...(items.length ? [] : [{ lines: [filter === '全部' ? '状态：暂无持有灵宠' : '状态：当前筛选没有灵宠'] }])
      ],
      nav: { current, total: number(data.pages), count: number(data.total), command: `${collectionCommand}${filter === '全部' ? '' : ` ${filter}`} {page}` },
      footer: [battlePanel, history, { label: '前往灵宠山', command: '/灵宠山' }]
    }));

    return;
  }

  if (action === '灵宠历史' && direction === undefined) {
    const page = Number(argument ?? '1');

    if (!/^\d+$/.test(argument ?? '1') || !Number.isSafeInteger(page) || page < 1) {
      return invalid(`使用 /${action} 或 /${action} 页码。`);
    }
    const result = await runRobotBusiness(event, 'spirit-pet.history', { page }, record, next);

    if (!result.handled) {
      const data = result.data;
      const current = number(data.page);
      const items = Array.isArray(data.pets) ? data.pets.map(value => {
        const pet = parsePet(value);

        return {
          title: pet.name, id: pet.id,
          lines: [
            `状态：${states.get(pet.state) ?? '未知'}`,
            ...(pet.endedAt ? [`结束时间：${pet.endedAt}`] : []),
            ...(pet.deathClearedSelection ? ['出战：该灵宠的出战选择已清除，配装留在出战位'] : [])
          ],
          actions: [{ label: '查看记录', command: `/灵宠详情 ${pet.id} 历史 ${current}` }]
        };
      }) : [];

      await message.send(listBubble({
        ...target,
        title: action,
        items: items.length ? items : [{ lines: ['状态：暂无寿尽或吞噬记录'] }],
        nav: { current, total: number(data.pages), count: number(data.total), command: `/${action} {page}` },
        footer: [pasture]
      }));
    }

    return;
  }

  if (action === '确认灵宠移出') {
    if (direction !== undefined || !validMoveOutRef(argument)) {
      return invalid('确认编号无效，可从灵宠山重新预览。');
    }
    const result = await runRobotBusiness(event, 'spirit-pet.move-out-confirm', { confirmationRef: argument }, value => record(record(value).moveOut), next);

    if (!result.handled) {
      const pet = result.data;

      await message.send(resultBubble({
        ...target, title: '灵宠已移出', status: 'done',
        lines: [
          `结果：${text(pet.name)} #${number(pet.id)} 已移出灵宠山`,
          `剩余寿命：${petLifeText(number(pet.remainingSeconds))}`,
          ...(pet.selected === true ? ['出战：已解除该灵宠出战，配装保存在出战位'] : [])
        ],
        footer: [petDetailAction(number(pet.id)), { label: '我的灵宠', command: collectionCommand }, pasture]
      }));
    }

    return;
  }

  if (action === '确认灵宠进阶' || action === '确认灵宠延寿') {
    if (direction !== undefined || !argument || !validRef(argument)) {
      return invalid('确认编号无效，请从灵宠详情重新预览。');
    }
    const result = await runRobotBusiness(event, 'spirit-pet.growth-confirm', { confirmationRef: argument }, record, next);

    if (!result.handled) {
      const data = result.data;
      const pet = record(data.pet);
      const id = number(pet.id);
      const bloodline = number(pet.bloodline);
      const quote = data.growth ? record(data.growth) : undefined;
      const details = quote ? growthPresentation(quote) : undefined;
      const kind = quote?.kind;
      const title = kind === 'extend-life' ? '灵宠已延寿' : kind === 'rebirth' ? '血脉已提升' : kind === 'ascend' ? '神阶已提升' : '血脉养成';

      await message.send(resultBubble({
        ...target, title, status: 'done',
        lines: [
          ...(details ? [...details.lines, `消耗：${details.costs.join(' · ')}`]
            : [`结果：${bloodline === 5 ? `神血脉 · 神阶 ${number(pet.godRank)}` : `${bloodlines[bloodline]}血脉`}`])
        ],
        footer: [{ label: '返回灵宠', command: `/灵宠详情 ${id}` }]
      }));
    }

    return;
  }

  const petId = Number(argument);
  const historyPage = action === '灵宠详情' && direction === '历史' && extra.length === 1 &&
    /^[1-9]\d*$/.test(extra[0]) && Number.isSafeInteger(Number(extra[0])) ? Number(extra[0]) : 0;

  const fromBattlePanel = action === '灵宠详情' && direction === '战宠' && !extra.length;
  const collectionFilter = extra[0] === '牧场' ? '灵宠山' : extra[0] === '未入山' ? '全部' : extra[0];
  const collectionPage = action === '灵宠详情' && direction === '持有' && extra.length === 2 && collectionFilters.has(collectionFilter) &&
    /^[1-9]\d*$/.test(extra[1]) && Number.isSafeInteger(Number(extra[1])) ? Number(extra[1]) : 0;

  if (!/^\d+$/.test(argument ?? '') || !Number.isSafeInteger(petId) || petId < 1 ||
    (!historyPage && !collectionPage && !fromBattlePanel && (extra.length > 0 || (direction !== undefined && action !== '灵宠迁移')))) {
    return invalid('可从我的灵宠选择灵宠，或在指令后填写灵宠编号。');
  }

  if (action === '灵宠迁移') {
    if (direction !== '入住' && direction !== '移出') {
      return invalid('可从灵宠山加入灵宠，或从已入山灵宠的详情移出。');
    }
    if (direction === '移出') {
      const result = await runRobotBusiness(event, 'spirit-pet.move-out-preview', { petId }, record, next);

      if (!result.handled) {
        const quote = result.data;
        const pet = record(quote.pet);
        const ref = quote.confirmationRef;

        if (!validMoveOutRef(ref)) {
          return invalid('预览暂不可用，可从灵宠山重新选择。');
        }
        await message.send(confirmBubble({
          ...target, title: '灵宠移出预览',
          target: [
            `灵宠：${text(pet.name)} #${number(pet.id)}`,
            `剩余寿命：${petLifeText(number(pet.remainingSeconds))}`,
            '状态：灵宠山 → 待加入',
            '时限：预览有效 5 分钟'
          ],
          costs: [pet.selected === true ? '确认后解除该灵宠出战，配装保存在出战位。' : '出战：沿用当前设置。'],
          actions: [{ label: '确认移出', command: `${confirmMoveOutCommand} ${ref}` }],
          back: exitSpiritPetPreview(ref)
        }));
      }

      return;
    }
    const result = await runRobotBusiness(event, 'spirit-pet.move', { petId, intoPasture: true }, input => record(record(input).pet), next);

    if (!result.handled) {
      await message.send(resultBubble({
        ...target, title: '已加入灵宠山', status: 'done',
        lines: [`位置：${states.get(text(result.data.state)) ?? '未知'}`],
        footer: [petDetailAction(petId), pasture]
      }));
    }

    return;
  }

  if (action === '灵宠玩耍') {
    const result = await runRobotBusiness(event, 'spirit-pet.play', { petId }, input => record(record(input).play), next);

    if (!result.handled) {
      const { affection, added, stage, nextPlayAt } = result.data;
      const gain = number(added);
      const playTime = nextPlayTime(nextPlayAt);

      await message.send(resultBubble({
        ...target, title: '灵宠玩耍', status: gain || !playTime ? 'done' : 'skip',
        lines: [`好感：${number(affection)}/500${gain ? `（+${gain}）` : ''} · ${text(stage)}`, playTime].filter(Boolean),
        footer: [petDetailAction(petId), pasture]
      }));
    }

    return;
  }

  if (growthKind) {
    const result = await runRobotBusiness(event, 'spirit-pet.growth-preview', { petId, kind: growthKind }, parseGrowth, next);

    if (!result.handled) {
      const { name, id, lines, costs, reference } = result.data;
      const label = growthLabels[growthKind];
      const confirmation = growthKind === 'extend-life' ? confirmLifeCommand : confirmCommand;

      await message.send(confirmBubble({
        ...target, title: `${label}预览`,
        target: [`灵宠：${name} #${id}`, ...lines, '时限：预览有效 5 分钟'],
        costs: costs.concat('材料在确认后扣除，操作不可撤销。'),
        actions: [{ label: `确认${label}`, command: `${confirmation} ${reference}` }],
        back: exitSpiritPetPreview(reference)
      }));
    }

    return;
  }

  if (action !== '灵宠详情') {
    next();

    return;
  }
  const result = await runRobotBusiness(event, 'spirit-pet.detail', { petId }, parsePet, next);

  if (result.handled) {
    return;
  }
  const pet = result.data;
  const terminal = pet.state === 'dead' || pet.state === 'devoured';
  const back = historyPage ? { label: '返回灵宠历史', command: `/灵宠历史 ${historyPage}` }
    : collectionPage ? { label: '返回我的灵宠', command: `${collectionCommand}${collectionFilter === '全部' ? '' : ` ${collectionFilter}`} ${collectionPage}` }
    : fromBattlePanel ? { ...battlePanel, label: '返回灵宠面板' }
    : terminal ? { ...history, label: '返回灵宠历史' } : pasture;
  const actions: BubbleAction[] = [];

  if (pet.canMove) {
    const intoPasture = pet.state === 'storage';

    actions.push({
      label: intoPasture ? '加入灵宠山' : '移出灵宠山',
      command: intoPasture ? spiritPetAdmissionCommand('新增', pet.id) : `/灵宠迁移 ${pet.id} 移出`
    });
  }
  if (pet.growth === 'rebirth' || pet.growth === 'ascend') {
    const label = growthLabels[pet.growth];

    actions.push({ label, command: `/灵宠${label} ${pet.id}` });
  }
  if (pet.canPlay && !pet.nextPlay) {
    actions.push({ label: '玩耍', command: `/灵宠玩耍 ${pet.id}` });
  }

  const rank = pet.bloodline === 5 ? ` · 神阶 ${pet.rank}${pet.godRankMax ? `/${pet.godRankMax}` : ''}` : '';
  const bloodlineBenefits = [
    ...(pet.bloodlineAttributePercent !== undefined ? [`同境界五维属性上限 ${pet.bloodlineAttributePercent}%`] : []),
    ...(pet.bloodline === 5 && pet.godRankBonusPercent ? [`神阶生命上限和双攻 +${pet.godRankBonusPercent}%`] : [])
  ];

  await message.send(detailBubble({
    ...target,
    title: '灵宠详情',
    groups: [{
      title: pet.name,
      id: pet.id,
      lines: [
        `状态：${states.get(pet.state) ?? '未知'}${pet.selectedForBattle ? (pet.battleBlockReason ? ' · 暂缓出战' : ' · 出战中') : ''}`,
        ...(pet.battleBlockReason ? [`出战：${pet.battleBlockReason}`] : []),
        `境界：${pet.realmName}`,
        pet.goal > 0 ? `修为：${pet.cultivation}/${pet.goal}` : '',
        `血脉养成：${bloodlines[pet.bloodline] ?? '未知'}${rank}`,
        ...(pet.bloodlineRefinementCap > 0 ? [`血脉精修：${refinementText(pet.bloodlineRefinement)}／${refinementText(pet.bloodlineRefinementCap)}`] : []),
        ...(pet.godRankPaused ? ['神阶提升：暂未开放'] : []),
        ...(bloodlineBenefits.length ? [`收益：${bloodlineBenefits.join(' · ')}`] : []),
        terminal ? (pet.endedAt ? `结束时间：${pet.endedAt}` : '') : `剩余寿命：${pet.life}`,
        pet.deathClearedSelection ? '出战：该灵宠的出战选择已清除，配装留在出战位' : '',
        `好感：${pet.affection}/500 · ${pet.relation}`,
        ...(pet.cultivationGainPercent ? [`好感收益：喂养和吞噬修为 ${pet.cultivationGainPercent}%`] : []),
        pet.nextPlay
      ].filter(Boolean),
      actions
    }],
    footer: [[
      ...(pet.canExtendLife ? [{ label: '延寿', command: `/灵宠延寿 ${pet.id}` }] : []),
      ...(pet.canTrain ? [{ label: '喂养', command: `/灵宠培养 ${pet.id}` }] : []),
      ...(pet.canBreakthrough ? [{ label: '突破', command: `/灵宠突破 ${pet.id}` }] : [])
    ], [
      ...(pet.canSelect && !pet.selectedForBattle ? [{ label: '设为出战', command: `/灵宠出战 ${pet.id}` }] : []),
      ...(pet.selectedForBattle && !fromBattlePanel ? [battlePanel] : []),
      back
    ]]
  }));
});
