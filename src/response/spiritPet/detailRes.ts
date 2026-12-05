import { exitSpiritPetPreview } from '@src/response/spiritPet/previewExitRes';
import { onResponse, useEvent } from 'alemonjs';
import { number, record, text } from '@src/api/schemas/ranking-values';
import { selects } from '@src/response/config';
import { buildBubble, confirmBubble, detailBubble, errorBubble, listBubble, resultBubble, type BubbleAction } from '@src/response/presentation';
import { runRobotBusiness } from '@src/response/robotBusiness';
import { useMessage } from '@src/utils/useMessage';

const pasture = { label: '返回灵宠山', command: '/灵宠山' };
const history = { label: '灵宠历史', command: '/灵宠历史' };
const loadout = { label: '灵宠配装', command: '/灵宠配装' };
const bestiary = { label: '灵宠图鉴', command: '/灵宠图鉴' };
const collectionCommand = '/我的灵宠';
const collectionFilters = new Map([
  ['全部', ''],
  ['灵宠山', 'pasture'],
  ['未入山', 'storage'],
  ['已上架', 'listed']
]);
const bloodlines = ['', '凡', '灵', '珍', '奇', '神'];
const states = new Map([
  ['pasture', '灵宠山'],
  ['storage', '未入山'],
  ['listed', '交易托管'],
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

export function petLifeText(seconds: number) {
  if (seconds <= 0) {
    return '0 秒';
  }
  if (seconds >= 86400) {
    return `${Math.floor(seconds / 86400)} 天 ${Math.floor((seconds % 86400) / 3600)} 小时`;
  }
  if (seconds >= 60) {
    return `${Math.floor(seconds / 3600)} 小时 ${Math.floor((seconds % 3600) / 60)} 分钟`;
  }

  return `${seconds} 秒`;
}

function nextPlayTime(value: unknown) {
  const time = new Date(typeof value === 'string' ? value : '');

  return Number.isFinite(time.getTime()) ? `时间：${ownerTime.format(time)} 可再次玩耍` : '';
}

function parsePet(input: unknown) {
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
    affection: number(pet.affection),
    relation: text(pet.relation),
    nextPlay: nextPlayTime(pet.nextPlayAt),
    canPlay: pet.canPlay === true,
    canName: pet.canName === true,
    canMove: pet.canMove === true,
    canSelect: pet.canSelect === true,
    canExtendLife: pet.canExtendLife === true,
    growth: pet.growth,
    goal: typeof pet.goal === 'number' ? number(pet.goal) : 0,
    cultivation: typeof pet.cultivation === 'number' ? number(pet.cultivation) : 0,
    canTrain: pet.canTrain === true,
    canBreakthrough: pet.canBreakthrough === true
  };
}

export function pasturePetSections(value: unknown) {
  return Array.isArray(value)
    ? value.map(input => {
        const pet = parsePet(input);

        return {
          title: pet.name, id: pet.id, lines: [`剩余寿命：${pet.life}`],
          actions: [petDetailAction(pet.id), ...(pet.canSelect ? [{ label: '设为出战', command: `/灵宠出战 ${pet.id}` }] : [])]
        };
      })
    : [];
}

function validRef(reference: string) {
  return referencePattern.test(reference) && [...`${confirmCommand} ${reference}`].length <= 80;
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

  costs.push(`灵石 ×${number(cost.spiritStones).toLocaleString('zh-CN')}`);

  if (quote.kind === 'extend-life') {
    const life = record(quote.life);
    const before = petLifeText(number(life.beforeSeconds));
    const after = petLifeText(number(life.afterSeconds));

    return { costs, change: `剩余寿命：${before} → ${after}（+${number(life.addedDays)} 天）` };
  }
  const next = number(quote.nextGrade);
  const rank = number(quote.rank);
  const bloodline = number(quote.bloodline);
  const change = quote.kind === 'ascend' ? `神阶 ${rank} → ${next}` : `${bloodlines[bloodline]} → ${bloodlines[next]}`;

  return { costs, change: `变化：${change} · ${text(quote.effect)}` };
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
  const invalid = async (reason: string) => {
    await message.send(errorBubble({ ...target, title: action, reason, footer: [pasture] }));
  };

  if (action === '灵宠' || action === '我的灵宠') {
    const filterName = argument === '牧场' ? '灵宠山' : argument;
    const hasFilter = filterName !== undefined && collectionFilters.has(filterName);
    const filter = hasFilter ? filterName : '全部';
    const pageText = (hasFilter ? direction : argument) ?? '1';
    const page = Number(pageText);

    if (extra.length || (!hasFilter && direction !== undefined) ||
      !/^[1-9]\d*$/.test(pageText) || !Number.isSafeInteger(page)) {
      return invalid('可用 /我的灵宠 查看全部，或用 /我的灵宠 未入山 筛选。');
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
          `状态：${pet.state === 'listed' ? '已上架' : states.get(pet.state) ?? '未知'}`,
          ...(pet.realmName ? [`境界：${pet.realmName}`] : []),
          `剩余寿命：${pet.life}`
        ],
        actions: [{ label: '查看灵宠', command: `/灵宠详情 ${pet.id} 持有 ${filter} ${current}` }]
      };
    }) : [];
    const back = { label: '返回资料', command: '/我的资料' };

    await message.send(buildBubble({
      ...target,
      title: '我的灵宠',
      header: [...collectionFilters.keys()].filter(name => name !== filter).map(name => ({ label: name, command: name === '全部' ? collectionCommand : `${collectionCommand} ${name}` })),
      sections: [
        { lines: [`筛选：${filter}`, `出战：${selected ? `灵宠 #${selected}${data.selectedActive === true ? '' : ' · 暂缓出战'}` : '空置'}`],
          actions: [{ label: '前往灵宠山', command: '/灵宠山' }, { label: '战宠', command: '/战宠' }, loadout]
        },
        ...items,
        ...(items.length ? [] : [{ lines: [filter === '全部' ? '状态：暂无持有灵宠' : '状态：当前筛选没有灵宠'] }])
      ],
      nav: { current, total: number(data.pages), count: number(data.total), command: `${collectionCommand}${filter === '全部' ? '' : ` ${filter}`} {page}` },
      footer: [
        [bestiary, history, back],
        ...(items.length ? [] : [[
          { label: '秘境列表', command: '/秘境列表' },
          { label: '珍宝楼', command: '/珍宝楼' }
        ]])
      ]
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
      const title = kind === 'extend-life' ? '灵宠已延寿' : kind === 'rebirth' ? '灵宠已返祖' : kind === 'ascend' ? '灵宠已升阶' : '灵宠进阶';

      await message.send(resultBubble({
        ...target, title, status: 'done',
        lines: [
          ...(kind === 'extend-life' ? [] : [`结果：${bloodline === 5 ? `神血脉 · 神阶 ${number(pet.godRank)}` : `${bloodlines[bloodline]}血脉`}`]),
          ...(details ? [details.change, `消耗：${details.costs.join(' · ')}`] : [])
        ],
        footer: [petDetailAction(id), pasture]
      }));
    }

    return;
  }

  const petId = Number(argument);
  const historyPage = action === '灵宠详情' && direction === '历史' && extra.length === 1 &&
    /^[1-9]\d*$/.test(extra[0]) && Number.isSafeInteger(Number(extra[0])) ? Number(extra[0]) : 0;

  const collectionFilter = extra[0] === '牧场' ? '灵宠山' : extra[0];
  const collectionPage = action === '灵宠详情' && direction === '持有' && extra.length === 2 && collectionFilters.has(collectionFilter) &&
    /^[1-9]\d*$/.test(extra[1]) && Number.isSafeInteger(Number(extra[1])) ? Number(extra[1]) : 0;

  if (!/^\d+$/.test(argument ?? '') || !Number.isSafeInteger(petId) || petId < 1 ||
    (!historyPage && !collectionPage && (extra.length > 0 || (direction !== undefined && action !== '灵宠迁移')))) {
    return invalid('可从我的灵宠选择灵宠，或在指令后填写灵宠编号。');
  }

  if (action === '灵宠迁移') {
    if (direction !== '入住' && direction !== '移出') {
      return invalid('可以从灵宠详情送入或移出灵宠山。');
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
            '状态：灵宠山 → 未入山',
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
        ...target, title: '灵宠迁移', status: 'done',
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
        footer: [
          ...(result.data.canName === true ? [{ label: '命名', command: `/灵宠命名 ${petId} `, autoEnter: false }] : []),
          petDetailAction(petId), pasture
        ]
      }));
    }

    return;
  }

  if (action === '灵宠返祖' || action === '灵宠升阶' || action === '灵宠延寿') {
    const kind = action === '灵宠延寿' ? 'extend-life' : action === '灵宠返祖' ? 'rebirth' : 'ascend';
    const result = await runRobotBusiness(event, 'spirit-pet.growth-preview', { petId, kind }, parseGrowth, next);

    if (!result.handled) {
      const { name, id, change, costs, reference } = result.data;
      const confirmation = kind === 'extend-life' ? confirmLifeCommand : confirmCommand;

      await message.send(confirmBubble({
        ...target, title: `${action}预览`,
        target: [`灵宠：${name} #${id}`, change, '时限：预览有效 5 分钟'],
        costs: costs.concat('材料在确认后扣除，操作不可撤销。'),
        actions: [{ label: kind === 'extend-life' ? '确认延寿' : kind === 'rebirth' ? '确认返祖' : '确认升阶', command: `${confirmation} ${reference}` }],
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
  const actions: BubbleAction[] = [];

  if (pet.canMove) {
    const intoPasture = pet.state === 'storage';

    actions.push({
      label: intoPasture ? '送入灵宠山' : '移出灵宠山',
      command: `/灵宠迁移 ${pet.id} ${intoPasture ? '入住' : '移出'}`
    });
  }
  if (pet.growth === 'rebirth' || pet.growth === 'ascend') {
    const label = pet.growth === 'rebirth' ? '返祖' : '升阶';

    actions.push({ label, command: `/灵宠${label} ${pet.id}` });
  }
  if (pet.canPlay && !pet.nextPlay) {
    actions.push({ label: '玩耍', command: `/灵宠玩耍 ${pet.id}` });
  }

  await message.send(detailBubble({
    ...target,
    title: '灵宠详情',
    groups: [{
      title: pet.name,
      id: pet.id,
      lines: [
        `状态：${states.get(pet.state) ?? '未知'}`,
        `境界：${pet.realmName}`,
        pet.goal > 0 ? `修为：${pet.cultivation}/${pet.goal}` : '',
        `血脉：${bloodlines[pet.bloodline] ?? '未知'}${pet.bloodline === 5 ? ` · 神阶 ${pet.rank}` : ''}`,
        terminal ? (pet.endedAt ? `结束时间：${pet.endedAt}` : '') : `剩余寿命：${pet.life}`,
        pet.deathClearedSelection ? '出战：该灵宠的出战选择已清除，配装留在出战位' : '',
        `好感：${pet.affection}/500 · ${pet.relation}`,
        pet.nextPlay
      ].filter(Boolean),
      actions
    }],
    footer: [[
      ...(pet.canExtendLife ? [{ label: '延寿', command: `/灵宠延寿 ${pet.id}` }] : []),
      ...(pet.canTrain ? [{ label: '培养', command: `/灵宠培养 ${pet.id}` }] : []),
      ...(pet.canBreakthrough ? [{ label: '突破', command: `/灵宠突破 ${pet.id}` }] : []),
      ...(pet.canName ? [{ label: '命名', command: `/灵宠命名 ${pet.id} `, autoEnter: false }] : [])
    ], [
      ...(pet.canMove && pet.state === 'pasture' ? [{ label: '设为出战', command: `/灵宠出战 ${pet.id}` }] : []),
      ...(pet.canMove ? [{ label: '填写售价', command: `/交易上架 灵宠 ${pet.id} `, autoEnter: false }] : []),
      ...(pet.state === 'listed' ? [{ label: '我的上架', command: '/我的上架' }] : []),
      ...(terminal ? [{ label: '返回灵宠历史', command: historyPage ? `/灵宠历史 ${historyPage}` : history.command }] : []),
      collectionPage ? { label: '返回我的灵宠', command: `${collectionCommand}${collectionFilter === '全部' ? '' : ` ${collectionFilter}`} ${collectionPage}` } : pasture
    ]]
  }));
});
