import { exitSpiritPetPreview } from '@src/response/spiritPet/previewExitRes';
import { onResponse, useEvent } from 'alemonjs';
import { number, record, text } from '@src/api/schemas/ranking-values';
import { selects } from '@src/response/config';
import { confirmBubble, detailBubble, errorBubble, listBubble, resultBubble, type BubbleAction } from '@src/response/presentation';
import { runRobotBusiness } from '@src/response/robotBusiness';
import { useMessage } from '@src/utils/useMessage';
import { spiritPetAdmissionCommand, showPendingSpiritPets } from './admission';
import { firstPetGuidance, ownedPetList, petOwnerRealm } from './guidance';
import { petLifeText } from './petLife';
import { bloodlineArguments, bloodlineList } from './bloodlineFilter';
import { bloodlines, spiritPetBloodlineName, naturalTalentLine, spiritPetBloodlineFacts, spiritPetBloodlineGrade, spiritPetStatLine } from './statPresentation';

const pasture = { label: '返回灵宠山', command: '/灵宠山' };
const history = { label: '灵宠历史', command: '/灵宠历史' };
const battlePanel = { label: '灵宠面板', command: '/灵宠面板' };
const collectionCommand = '/我的灵宠';
const collectionFilters = new Map([
  ['全部', ''],
  ['灵宠山', 'pasture'],
  ['已上架', 'listed']
]);
const growthLabels = { rebirth: '强化血脉', ascend: '血脉强化', 'extend-life': '延寿', revive: '复活' };
const growthActions = new Map<string, keyof typeof growthLabels>([
  ['灵宠强化血脉', 'rebirth'],
  ['灵宠提升血脉', 'rebirth'],
  ['灵宠返祖', 'rebirth'],
  ['灵宠提升神阶', 'ascend'],
  ['灵宠升阶', 'ascend'],
  ['灵宠延寿', 'extend-life'],
  ['灵宠复活', 'revive']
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
const confirmReviveCommand = '/确认灵宠复活';
const confirmMoveOutCommand = '/确认灵宠移出';
const validMoveOutRef = (value: unknown): value is string => typeof value === 'string' && /^r1_[a-z0-9]{1,13}_po_[a-z0-9]{1,13}_[a-f0-9]{24}$/.test(value) && [...`${confirmMoveOutCommand} ${value}`].length <= 80;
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

function petEndTime(value: unknown) {
  const endedAt = new Date(typeof value === 'string' ? value : '');

  return Number.isFinite(endedAt.getTime()) ? ownerDateTime.format(endedAt) : '';
}

export function parsePet(input: unknown) {
  const pet = record(input);

  return {
    id: number(pet.id),
    name: text(pet.displayName),
    coTalent: typeof pet.coTalent === 'string' ? pet.coTalent : '',
    natural: pet.statBreakdown ? naturalTalentLine(record(pet.statBreakdown).talent, true) : '',
    state: text(pet.state),
    realmName: typeof pet.realmName === 'string' ? pet.realmName : '',
    life: petLifeText(number(pet.remainingSeconds)),
    endedAt: petEndTime(pet.endedAt),
    bloodline: number(pet.bloodline),
    power: typeof pet.power === 'number' && Number.isSafeInteger(pet.power) && pet.power >= 0 ? pet.power : undefined,
    rank: number(pet.rank),
    cultivationGainPercent: typeof pet.cultivationGainPercent === 'number' ? pet.cultivationGainPercent : undefined,
    bloodlineRefinement: typeof pet.bloodlineRefinement === 'number' ? pet.bloodlineRefinement : 0,
    bloodlineRefinementCap: typeof pet.bloodlineRefinementCap === 'number' ? pet.bloodlineRefinementCap : 0,
    affection: number(pet.affection),
    relation: text(pet.relation),
    nextPlay: nextPlayTime(pet.nextPlayAt),
    canPlay: pet.canPlay === true,
    canMove: pet.canMove === true,
    canSelect: pet.canSelect === true,
    needsOwnerRealm: pet.needsOwnerRealm === true,
    selectedForBattle: pet.selectedForBattle === true,
    battleBlockReason: typeof pet.battleBlockReason === 'string' ? pet.battleBlockReason : '',
    canExtendLife: pet.canExtendLife === true,
    canRevive: pet.canRevive === true,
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

function growthCosts(quote: Record<string, unknown>) {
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

  return costs;
}

function growthPresentation(quote: Record<string, unknown>) {
  const costs = growthCosts(quote);

  if (quote.kind === 'revive') {
    const life = record(quote.life);

    return { costs, lines: [`复活后余寿：${petLifeText(number(life.afterSeconds))}`, '位置：未入山'] };
  }
  if (quote.kind === 'extend-life') {
    const life = record(quote.life);
    const before = petLifeText(number(life.beforeSeconds));
    const after = petLifeText(number(life.afterSeconds));

    return { costs, lines: [`剩余寿命：${before} → ${after}（+${number(life.addedDays)} 天）`] };
  }
  if (quote.kind === 'ascend') {
    return { costs, lines: [`历史神阶：${number(quote.rank)} → ${number(quote.nextGrade)}`] };
  }
  const grade = number(quote.bloodline);

  if (typeof quote.nextRefinement === 'number' && quote.nextRefinement > 0) {
    const before = typeof quote.refinement === 'number' ? quote.refinement : 0;
    const lines = [
      spiritPetBloodlineGrade(grade),
      `强化等级：+${before} → +${quote.nextRefinement}`,
      spiritPetStatLine('提升收益（配装前）', quote.statGain) || `收益：${text(quote.effect)}`
    ];

    if (typeof quote.successPercent === 'number') {
      lines.push(`成功率：${quote.successPercent}% · 本档第 ${number(quote.attempt)} 次，最迟第 ${number(quote.guaranteedAttempt)} 次成功`);
    }

    return { costs, lines };
  }
  const lines = [`历史升品：${bloodlines[grade]} → ${bloodlines[number(quote.nextGrade)]}`, `收益：${text(quote.effect)}`];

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
  const target = { isPrivate: event.isPrivate ?? false, bid: event.UserId, bar: false as const };
  const [action, argument, direction, ...extra] = event.MessageText.trim()
    .replace(/^[/!！#＃]/, '')
    .split(/\s+/);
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
    const args = [argument, direction, ...extra].filter(value => value !== undefined);
    const menu = args.at(-1) === '筛选';

    if (menu) {
      args.pop();
    }
    if (hasFilter) {
      args.shift();
    }
    const grade = bloodlines.includes(args[0]) ? args.shift() ?? '' : '';
    const suffix = grade ? ` ${grade}` : '';
    const base = filter === '全部' ? collectionCommand : `${collectionCommand} ${filter}`;
    const pageText = args[0] ?? '1';
    const page = Number(pageText);

    if (args.length > 1 || !/^[1-9]\d*$/.test(pageText) || !Number.isSafeInteger(page)) {
      return invalid('可用 /我的灵宠 查看持有灵宠。');
    }
    const result = await runRobotBusiness(event, 'spirit-pet.collection', { pageOnly: true, state: collectionFilters.get(filter), page, ...bloodlineArguments(grade) }, record, next);

    if (result.handled) {
      return;
    }
    const data = result.data;
    const current = number(data.page);
    const selected = typeof data.selectedPetId === 'number' ? data.selectedPetId : 0;
    const items = Array.isArray(data.pets)
      ? data.pets.map(value => {
          const pet = record(value);
          const id = number(pet.id);

          return {
            title: text(pet.displayName),
            id,
            suffix: `〔${spiritPetBloodlineName(number(pet.bloodline))}〕`,
            lines: [
              `状态：${states.get(text(pet.state)) ?? '未知'}${id === selected ? (data.selectedActive === true ? ' · 出战中' : ' · 暂缓出战') : ''}`,
              ...(typeof pet.realmName === 'string' && pet.realmName ? [`境界：${pet.realmName}`] : []),
              ...(typeof pet.coTalent === 'string' && pet.coTalent ? [`共斗天赋：${pet.coTalent}`] : []),
              `剩余寿命：${petLifeText(number(pet.remainingSeconds))}`
            ],
            actions: [{ label: '查看灵宠', command: `/灵宠详情 ${id} 持有 ${filter}${suffix} ${current}` }]
          };
        })
      : [];

    const empty = grade ? { lines: [`当前分类暂无${grade}血脉灵宠`] } : filter === '全部' ? firstPetGuidance() : { lines: ['状态：这个分类暂无灵宠'], actions: [ownedPetList] };

    await message.send(
      bloodlineList({
        ...target,
        title: '我的灵宠',
        header: [...collectionFilters.keys()]
          .filter(name => name !== filter && (name !== '全部' || items.length > 0 || !!grade))
          .map(name => ({ label: name, command: name === '全部' ? collectionCommand + suffix : `${collectionCommand} ${name}${suffix}` })),
        sections: [...items, ...(items.length ? [] : [empty])],
        nav: items.length
          ? { current, total: number(data.pages), count: number(data.total), command: `${base}${suffix} {page}` }
          : undefined,
        footer: [battlePanel, history, { label: '前往灵宠山', command: '/灵宠山' }]
      }, { base, grade, state: filter, page: current, menu })
    );

    return;
  }

  if (action === '灵宠历史' && direction === undefined) {
    const page = Number(argument ?? '1');

    if (!/^\d+$/.test(argument ?? '1') || !Number.isSafeInteger(page) || page < 1) {
      return invalid(`使用 /${action} 或 /${action} 页码。`);
    }
    const result = await runRobotBusiness(event, 'spirit-pet.history', { pageOnly: true, page }, record, next);

    if (!result.handled) {
      const data = result.data;
      const current = number(data.page);
      const items = Array.isArray(data.pets)
        ? data.pets.map(value => {
            const pet = record(value);
            const id = number(pet.id);
            const endedAt = petEndTime(pet.endedAt);

            return {
              title: text(pet.displayName),
              id,
              lines: [`状态：${states.get(text(pet.state)) ?? '未知'}`, ...(endedAt ? [`结束时间：${endedAt}`] : [])],
              actions: [
                ...(pet.canRevive === true ? [{ label: '复活', command: `/灵宠复活 ${id}` }] : []),
                { label: '查看记录', command: `/灵宠详情 ${id} 历史 ${current}` }
              ]
            };
          })
        : [];

      await message.send(
        listBubble({
          ...target,
          title: action,
          items: items.length ? items : [{ lines: ['状态：暂无寿尽或吞噬记录'], actions: [ownedPetList] }],
          nav: { current, total: number(data.pages), count: number(data.total), command: `/${action} {page}` },
          footer: [pasture]
        })
      );
    }

    return;
  }

  if (action === '确认灵宠移出') {
    if (direction !== undefined || !validMoveOutRef(argument)) {
      return invalid('确认编号无效，可从灵宠山重新预览。');
    }
    const result = await runRobotBusiness(event, 'spirit-pet.move-out-confirm', { bubbleOnly: true, confirmationRef: argument }, value => record(record(value).moveOut), next);

    if (!result.handled) {
      const pet = result.data;

      await message.send(
        resultBubble({
          ...target,
          title: '灵宠已移出',
          status: 'done',
          lines: [
            `结果：${text(pet.name)} #${number(pet.id)} 已移出灵宠山`,
            `剩余寿命：${petLifeText(number(pet.remainingSeconds))}`,
            ...(pet.selected === true ? ['出战：已解除该灵宠出战，配装保存在出战位'] : [])
          ],
          footer: [petDetailAction(number(pet.id)), { label: '我的灵宠', command: collectionCommand }, pasture]
        })
      );
    }

    return;
  }

  if (action === '确认灵宠进阶' || action === '确认灵宠延寿' || action === '确认灵宠复活') {
    if (direction !== undefined || !argument || !validRef(argument)) {
      return invalid('确认编号无效，请从灵宠详情重新预览。');
    }
    const result = await runRobotBusiness(event, 'spirit-pet.growth-confirm', { bubbleOnly: true, confirmationRef: argument }, record, next);

    if (!result.handled) {
      const data = result.data;
      const pet = record(data.pet);
      const id = number(pet.id);
      const bloodline = number(pet.bloodline);
      const quote = data.growth ? record(data.growth) : undefined;
      const kind = quote?.kind;
      const enhancement = data.enhancement ? record(data.enhancement) : undefined;
      const details = quote && !enhancement ? growthPresentation(quote) : undefined;
      const remaining = enhancement?.attemptsUntilGuarantee;
      let title = '历史养成回执';

      if (kind === 'extend-life') {
        title = '灵宠已延寿';
      } else if (kind === 'revive') {
        title = '灵宠已复活';
      } else if (enhancement) {
        title = enhancement.succeeded === false ? '血脉强化未成功' : '血脉强化完成';
      }

      await message.send(
        resultBubble({
          ...target,
          title,
          status: enhancement?.succeeded === false ? 'warn' : 'done',
          lines: enhancement
            ? [
                ...spiritPetBloodlineFacts(bloodline, number(enhancement.level)),
                ...(enhancement.succeeded === true
                  ? [spiritPetStatLine('提升收益（配装前）', quote?.statGain) || `收益：${text(quote?.effect)}`]
                  : [
                      typeof remaining === 'number' && Number.isSafeInteger(remaining) && remaining > 0
                        ? `保底进度：已失败 ${number(enhancement.failureCount)} 次，再试最多 ${remaining} 次必成`
                        : `保底进度：已失败 ${number(enhancement.failureCount)} 次，第 ${number(quote?.guaranteedAttempt)} 次必成`
                    ]),
                `消耗：${quote ? growthCosts(quote).join(' · ') : undefined}`
              ]
            : details
              ? [...details.lines, `消耗：${details.costs.join(' · ')}`]
              : [spiritPetBloodlineGrade(bloodline)],
          footer: [
            ...(enhancement?.succeeded === false ? [{ label: '再次强化', command: `/灵宠强化血脉 ${id}` }] : []),
            ...(kind === 'revive' ? [{ label: '我的灵宠', command: collectionCommand }] : []),
            { label: '返回灵宠', command: `/灵宠详情 ${id}` }
          ]
        })
      );
    }

    return;
  }

  const petId = Number(argument);
  const historyPage =
    action === '灵宠详情' && direction === '历史' && extra.length === 1 && /^[1-9]\d*$/.test(extra[0]) && Number.isSafeInteger(Number(extra[0]))
      ? Number(extra[0])
      : 0;

  const fromBattlePanel = action === '灵宠详情' && direction === '战宠' && !extra.length;
  const collectionFilter = extra[0] === '牧场' ? '灵宠山' : extra[0] === '未入山' ? '全部' : extra[0];
  const returnGrade = extra.length === 3 && bloodlines.includes(extra[1]) ? extra[1] : '';
  const returnPage = extra[returnGrade ? 2 : 1];
  const listPage =
    action === '灵宠详情' &&
    extra.length === (returnGrade ? 3 : 2) &&
    /^[1-9]\d*$/.test(returnPage) &&
    Number.isSafeInteger(Number(returnPage))
      ? Number(returnPage)
      : 0;

  const collectionPage = direction === '持有' && collectionFilters.has(collectionFilter) ? listPage : 0;
  const pendingMode = direction === '待加入' && listPage && (extra[0] === '新增' || extra[0] === '替换') ? extra[0] : undefined;

  if (
    !/^\d+$/.test(argument ?? '') ||
    !Number.isSafeInteger(petId) ||
    petId < 1 ||
    (!historyPage && !collectionPage && !pendingMode && !fromBattlePanel && (extra.length > 0 || (direction !== undefined && action !== '灵宠迁移')))
  ) {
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
        await message.send(
          confirmBubble({
            ...target,
            title: '灵宠移出预览',
            target: [
              `灵宠：${text(pet.name)} #${number(pet.id)}`,
              `剩余寿命：${petLifeText(number(pet.remainingSeconds))}`,
              '状态：灵宠山 → 待加入',
              '时限：预览有效 5 分钟'
            ],
            risks: pet.selected === true ? ['确认后解除该灵宠出战，配装保存在出战位。'] : [],
            actions: [{ label: '确认移出', command: `${confirmMoveOutCommand} ${ref}` }],
            back: exitSpiritPetPreview(ref)
          })
        );
      }

      return;
    }
    const result = await runRobotBusiness(event, 'spirit-pet.move', { bubbleOnly: true, petId, intoPasture: true }, record, next);

    if (!result.handled) {
      const view = result.data.pasture === undefined ? {} : record(result.data.pasture);
      const joined = Array.isArray(view.pets) ? view.pets.map(record).find(pet => pet.id === petId) : undefined;
      const name = typeof joined?.displayName === 'string' ? joined.displayName : undefined;

      await message.send(
        resultBubble({
          ...target,
          title: '已加入灵宠山',
          status: 'done',
          lines: [name ? `灵宠：${name} #${petId}` : `编号：#${petId}`],
          footer: [petDetailAction(petId), pasture]
        })
      );
    }

    return;
  }

  if (action === '灵宠玩耍') {
    const result = await runRobotBusiness(event, 'spirit-pet.play', { bubbleOnly: true, petId }, input => record(record(input).play), next);

    if (!result.handled) {
      const { affection, added, stage, nextPlayAt } = result.data;
      const gain = number(added);
      const playTime = nextPlayTime(nextPlayAt);

      await message.send(
        resultBubble({
          ...target,
          title: '灵宠玩耍',
          status: gain || !playTime ? 'done' : 'skip',
          lines: [`好感：${number(affection)}/500${gain ? `（+${gain}）` : ''} · ${text(stage)}`, playTime].filter(Boolean),
          footer: [petDetailAction(petId), pasture]
        })
      );
    }

    return;
  }

  if (growthKind) {
    const result = await runRobotBusiness(event, 'spirit-pet.growth-preview', { petId, kind: growthKind }, parseGrowth, next);

    if (!result.handled) {
      const { name, id, lines, costs, reference } = result.data;
      const label = growthLabels[growthKind];
      const confirmation = growthKind === 'revive' ? confirmReviveCommand : growthKind === 'extend-life' ? confirmLifeCommand : confirmCommand;

      await message.send(
        confirmBubble({
          ...target,
          title: growthKind === 'revive' ? '灵宠复活预览' : `${label}预览`,
          target: [`灵宠：${name} #${id}`, ...lines, '时限：预览有效 5 分钟'],
          costs: costs.length ? [`消耗：${costs.join(' · ')}`] : [],
          risks: growthKind === 'rebirth' ? ['失败仍消耗本次精华，强化等级保留，累计保底。'] : [],
          actions: [{ label: growthKind === 'rebirth' ? '确认强化' : `确认${label}`, command: `${confirmation} ${reference}` }],
          back: exitSpiritPetPreview(reference)
        })
      );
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
  const back = pendingMode
    ? { label: '返回待加入灵宠', command: `${spiritPetAdmissionCommand(pendingMode)}${returnGrade ? ` ${returnGrade}` : ''} ${listPage}` }
    : historyPage
      ? { label: '返回灵宠历史', command: `/灵宠历史 ${historyPage}` }
      : collectionPage
        ? { label: '返回我的灵宠', command: `${collectionCommand}${collectionFilter === '全部' ? '' : ` ${collectionFilter}`}${returnGrade ? ` ${returnGrade}` : ''} ${collectionPage}` }
        : fromBattlePanel
          ? { ...battlePanel, label: '返回灵宠面板' }
          : terminal
            ? { ...history, label: '返回灵宠历史' }
            : pasture;

  if (terminal) {
    await message.send(
      detailBubble({
        ...target,
        title: '灵宠历史详情',
        groups: [
          {
            title: pet.name,
            id: pet.id,
            lines: [`状态：${states.get(pet.state)}`, ...(pet.endedAt ? [`结束时间：${pet.endedAt}`] : [])],
            actions: pet.state === 'dead' && pet.canRevive ? [{ label: '复活', command: `/灵宠复活 ${pet.id}` }] : []
          }
        ],
        footer: [back]
      })
    );

    return;
  }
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

  await message.send(
    detailBubble({
      ...target,
      title: '灵宠详情',
      groups: [
        {
          title: pet.name,
          id: pet.id,
          lines: [
            `状态：${states.get(pet.state) ?? '未知'}${pet.selectedForBattle ? (pet.battleBlockReason ? ' · 暂缓出战' : ' · 出战中') : ''}`,
            ...(pet.battleBlockReason ? [`出战：${pet.battleBlockReason}`] : []),
            `境界：${pet.realmName}`,
            pet.goal > 0 ? `修为：${pet.cultivation}/${pet.goal}` : '',
            ...spiritPetBloodlineFacts(pet.bloodline, pet.bloodlineRefinement, pet.bloodlineRefinementCap),
            pet.natural,
            pet.coTalent ? `共斗天赋：${pet.coTalent}` : '',
            `剩余寿命：${pet.life}`,
            `好感：${pet.affection}/500 · ${pet.relation}${
              pet.cultivationGainPercent && pet.cultivationGainPercent > 100 ? ` · 喂养和吞噬修为 +${pet.cultivationGainPercent - 100}%` : ''
            }`,
            pet.nextPlay
          ].filter(Boolean),
          actions
        }
      ],
      footer: [
        [
          ...(pet.canExtendLife ? [{ label: '延寿', command: `/灵宠延寿 ${pet.id}` }] : []),
          ...(pet.canTrain ? [{ label: '喂养', command: `/灵宠培养 ${pet.id}` }] : []),
          ...(pet.canBreakthrough ? [{ label: '突破', command: `/灵宠突破 ${pet.id}` }] : [])
        ],
        [
          ...(pet.canSelect && !pet.selectedForBattle ? [{ label: '设为出战', command: `/灵宠出战 ${pet.id}` }] : []),
          ...(pet.needsOwnerRealm ? [petOwnerRealm] : []),
          ...(pet.selectedForBattle && !fromBattlePanel ? [battlePanel] : []),
          back
        ]
      ]
    })
  );
});
