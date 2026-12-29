import { naturalTalentLine, spiritPetBloodlineName } from './statPresentation';
import { petLifeText } from './petLife';
import { parseProfessionProgress, spiritPetExpansionButton, spiritPetProfessionButton } from './professionRes';
import { exitSpiritPetPreview } from '@src/response/spiritPet/previewExitRes';
import { onResponse, useEvent } from 'alemonjs';
import { number, record, text } from '@src/api/schemas/ranking-values';
import { selects } from '@src/response/config';
import { confirmBubble, detailBubble, errorBubble, listBubble, resultBubble } from '@src/response/presentation';
import { runRobotBusiness } from '@src/response/robotBusiness';
import { useMessage } from '@src/utils/useMessage';

const confirmCommand = '/确认灵宠培养';
const overRealmAck = '越境';
const pasture = { label: '返回灵宠山', command: '/灵宠山' };
const titles = new Map([
  ['feed', '喂养'],
  ['devour', '吞噬'],
  ['breakthrough', '突破'],
  ['expand', '扩建灵宠山']
]);

function positiveInt(value: string | undefined) {
  return value && /^[1-9]\d*$/.test(value) && Number.isSafeInteger(Number(value)) ? Number(value) : 0;
}

function validTrainingRef(value: unknown, acknowledgeOverRealm = false): value is string {
  return (
    typeof value === 'string' &&
    /^r1_[a-z0-9]{1,13}_st_[a-z0-9]{1,13}_[a-f0-9]{24}$/.test(value) &&
    [...trainingConfirmCommand(value, acknowledgeOverRealm)].length <= 80
  );
}

function trainingConfirmCommand(ref: string, acknowledgeOverRealm: boolean) {
  return `${confirmCommand} ${ref}${acknowledgeOverRealm ? ` ${overRealmAck}` : ''}`;
}

function trainingBack(petId: number) {
  return petId ? { label: '返回灵宠', command: `/灵宠详情 ${petId}` } : pasture;
}

function trainingFacts(quote: Record<string, unknown>) {
  const input = record(quote.input);
  const kind = text(input.kind);

  if (kind === 'expand') {
    return [`灵宠山：${number(quote.before)} 阶 → ${number(quote.after)} 阶`, `饲养位：${number(quote.capacityBefore)} → ${number(quote.capacityAfter)}`];
  }
  if (kind === 'breakthrough') {
    return [
      `境界：${text(quote.currentRealmName)} → ${text(quote.nextRealmName)}`,
      `剩余寿命：+${number(quote.lifeDaysAdded)} 天`,
      ...(quote.canFightAfter === false ? [`出战：突破后暂缓出战。主角当前为${text(quote.ownerRealmName)}，达到${text(quote.nextRealmName)}后可出战`] : [])
    ];
  }
  const before = number(quote.before);
  const after = number(quote.after);
  const over = quote.beyondGoal === undefined ? 0 : number(quote.beyondGoal);

  return [
    `修为：${before} → ${after}/${number(quote.goal)}（+${after - before}）`,
    ...(over > 0 ? [`超出本境界的修为：${over}`] : []),
    ...(kind === 'devour' ? [`今日吞噬：${number(quote.devoursAfter)}/3 次（确认后）`] : []),
    ...(quote.clearsSelection === true ? ['出战：同时取消材料灵宠的出战，配装保留在出战位'] : [])
  ];
}

function materialFacts(value: unknown) {
  const pet = record(value);
  const goal = number(pet.goal);

  return [
    `境界：${text(pet.realmName)} · 修为：${number(pet.cultivation)}${goal ? `/${goal}` : ''}`,
    `先天血脉：${spiritPetBloodlineName(number(pet.bloodline))} · 强化等级：+${number(pet.refinement)} · 好感：${number(pet.affection)}/500`,
    naturalTalentLine(pet.talent, true),
    ...(pet.coTalent ? [`共斗天赋：${text(pet.coTalent)}`] : []),
    `剩余寿命：${petLifeText(number(pet.expiresAt) - Math.floor(Date.now() / 1000))}`
  ].filter(Boolean);
}

function trainingCosts(quote: Record<string, unknown>) {
  const input = record(quote.input);
  const cost = quote.cost === undefined ? {} : record(quote.cost);

  if (input.kind === 'devour') {
    return [`消耗灵宠：${text(quote.materialPetName)} #${number(input.materialPetId)}`];
  }
  const costs: string[] = [];

  if (Array.isArray(cost.materials)) {
    const names = record(quote.materialNames);

    for (const row of cost.materials) {
      const item = record(row);

      costs.push(`${text(names[number(item.itemId)])} ×${number(item.quantity)}`);
    }
  }
  if (typeof cost.spiritStones === 'number' && cost.spiritStones > 0) {
    costs.push(`灵石 ×${cost.spiritStones.toLocaleString('zh-CN')}`);
  }

  return costs;
}

function feedPlanLines(plan: Record<string, unknown>) {
  const feeds = Array.isArray(plan.feeds) ? plan.feeds : [];
  const names = plan.materialNames ? record(plan.materialNames) : {};

  return feeds.map((feed, index) => {
    const row = record(feed);
    const itemId = number(row.itemId);

    return `顺序：${index + 1} · ${text(names[itemId])} ×${number(row.quantity)}`;
  });
}

export default onResponse(selects, async event => {
  const [, next] = useEvent();
  const [message] = useMessage();
  const target = { isPrivate: event.isPrivate ?? false, bid: event.UserId, bar: false as const };
  const [requestedAction, ...args] = event.MessageText.trim()
    .replace(/^[/!！#＃]/, '')
    .split(/\s+/);
  const action = requestedAction === '扩建牧场' ? '扩建灵宠山' : requestedAction;
  const invalid = async (reason: string, petId = 0) => {
    await message.send(errorBubble({ ...target, title: action, reason, footer: [trainingBack(petId)] }));
  };

  if (action === '确认灵宠培养') {
    const acknowledgeOverRealm = args.length === 2 && args[1] === overRealmAck;

    if ((args.length !== 1 && !acknowledgeOverRealm) || !validTrainingRef(args[0], acknowledgeOverRealm)) {
      return invalid('操作编号无效，请重新打开培养预览。');
    }
    const result = await runRobotBusiness(
      event,
      'spirit-pet.training-confirm',
      {
        bubbleOnly: true,
        confirmationRef: args[0],
        ...(acknowledgeOverRealm ? { acknowledgeOverRealm } : {})
      },
      record,
      next
    );

    if (!result.handled) {
      const quote = record(result.data.training);
      const input = record(quote.input);
      const gained = result.data.professionExperienceGained;
      const view = result.data.pasture === undefined ? {} : record(result.data.pasture);
      const profession = view.profession === undefined ? undefined : parseProfessionProgress(view.profession);
      const costs = trainingCosts(quote);
      const earnedExperience = typeof gained === 'number' && gained > 0;
      const nextExpansion = profession?.nextExpansion;
      const expansion =
        earnedExperience &&
        profession &&
        nextExpansion?.unlocked === true &&
        typeof nextExpansion.requiredExperience === 'number' &&
        profession.experience - gained < nextExpansion.requiredExperience
          ? nextExpansion
          : undefined;
      const petId = positiveInt(String(input.petId ?? ''));
      const lines = [
        ...(petId && typeof quote.petName === 'string' ? [`灵宠：${quote.petName} #${petId}`] : []),
        ...trainingFacts(quote).map(line => line.replace('（确认后）', '')),
        ...(costs.length ? [input.kind === 'devour' ? costs[0] : `消耗：${costs.join(' · ')}`] : [])
      ];

      if (profession && earnedExperience) {
        lines.push(`灵宠师经验：+${gained} · ${profession.experience}/${profession.nextRankExperience || profession.maxExperience}`);
        if (expansion) {
          lines.push(`可扩建：${profession.capacity} 位 → ${number(expansion.capacity)} 位`);
        }
      }

      await message.send(
        resultBubble({
          ...target,
          title: titles.get(text(input.kind)) ?? '灵宠培养',
          status: 'done',
          lines,
          footer: [
            trainingBack(petId),
            ...(profession && earnedExperience ? [spiritPetProfessionButton] : []),
            ...(expansion ? [spiritPetExpansionButton] : [])
          ]
        })
      );
    }

    return;
  }

  if (action === '保存喂养方案') {
    if (args.length !== 1 || !validTrainingRef(args[0])) {
      return invalid('操作编号无效，可从喂养预览重新保存。');
    }
    const result = await runRobotBusiness(event, 'spirit-pet.feed-plan-save', { confirmationRef: args[0] }, record, next);

    if (!result.handled) {
      await message.send(
        resultBubble({
          ...target,
          title: '喂养方案',
          status: 'done',
          lines: ['结果：已保存本次填写的材料顺序和数量', ...feedPlanLines(result.data)],
          footer: [
            { label: '确认本次喂养', command: `${confirmCommand} ${args[0]}` },
            trainingBack(typeof result.data.petId === 'number' ? result.data.petId : 0)
          ]
        })
      );
    }

    return;
  }

  const petId = positiveInt(args[0]);

  if (action !== '扩建灵宠山' && !petId) {
    return invalid('请在灵宠详情选择培养，或在指令后填写灵宠编号。');
  }
  if (action === '喂养方案') {
    if (args.length !== 1) {
      return invalid('可从喂养材料页查看方案。', petId);
    }
    const result = await runRobotBusiness(event, 'spirit-pet.feed-plan', {}, record, next);

    if (!result.handled) {
      const lines = feedPlanLines(result.data);

      await message.send(
        detailBubble({
          ...target,
          title: '喂养方案',
          groups: [{ lines: lines.length ? lines : ['状态：尚未保存方案。可选择材料后从喂养预览保存。'] }],
          header: lines.length ? [{ label: '预览喂养', command: `/按方案喂养 ${petId}` }] : undefined,
          footer: [{ label: '返回喂养材料', command: `/灵宠培养 ${petId} 喂养` }]
        })
      );
    }

    return;
  }
  if (action === '灵宠培养') {
    const kind = args[1] === '吞噬' ? 'devour' : 'feed';
    const page = positiveInt(args[2] ?? '1');

    if (args.length > 3 || (args[1] && args[1] !== '喂养' && args[1] !== '吞噬') || !page) {
      return invalid('请从灵宠详情打开培养。', petId);
    }
    const result = await runRobotBusiness(event, 'spirit-pet.training-options', { petId, kind, page }, record, next);

    if (result.handled) {
      return;
    }
    const data = result.data;
    const feed = kind === 'feed';
    const rows = Array.isArray(data.items) ? data.items : [];

    if (!feed && rows.some(value => !record(value).material)) {
      return invalid('材料灵宠详情暂不可用，请稍后重新选择。', petId);
    }
    const items = rows.map(value => {
      const row = record(value);
      const id = number(row.id);
      const qty = feed ? number(row.previewQuantity) : 0;

      return {
        title: text(row.name),
        id,
        lines: feed
          ? [`库存：${number(row.available)} · 单份修为 +${number(row.gain)}`]
          : [...materialFacts(row.material), `本次有效修为：+${number(row.gain)}`],
        actions: [
          {
            label: feed ? `预览喂养 ${qty} 份` : '预览吞噬',
            command: feed ? `/灵宠喂养 ${petId} ${id} ${qty}` : `/灵宠吞噬 ${petId} ${id}`
          }
        ]
      };
    });

    await message.send(
      listBubble({
        ...target,
        title: `${text(data.name)} · ${feed ? '喂养材料' : '吞噬材料'}`,
        items: [
          { lines: [`修为：${number(data.before)}/${number(data.goal)}`, ...(feed ? [] : ['范围：仅显示未入山的灵宠'])] },
          ...items,
          ...(items.length
            ? []
            : [
                {
                  lines: [feed ? '状态：暂无可用的灵药或修为丹' : '状态：当前没有符合条件的材料灵宠'],
                  actions: feed
                    ? [
                        { label: '前往灵药园', command: '/灵田' },
                        { label: '查看草药', command: '/珍宝楼 筛选 材料 草药' }
                      ]
                    : [{ label: '改用喂养', command: `/灵宠培养 ${petId} 喂养` }]
                }
              ])
        ],
        header: [
          ...(feed || items.length ? [{ label: feed ? '选吞噬材料' : '选喂养材料', command: `/灵宠培养 ${petId} ${feed ? '吞噬' : '喂养'}` }] : []),
          ...(feed ? [{ label: '喂养方案', command: `/喂养方案 ${petId}` }] : [])
        ],
        nav: {
          current: number(data.page),
          total: number(data.pages),
          count: number(data.total),
          command: `/灵宠培养 ${petId} ${feed ? '喂养' : '吞噬'} {page}`
        },
        footer: [trainingBack(petId)]
      })
    );

    return;
  }

  let argsForPreview: Record<string, unknown>;
  let operation: 'spirit-pet.training-preview' | 'spirit-pet.feed-plan-preview' = 'spirit-pet.training-preview';

  if (action === '按方案喂养' && args.length === 1) {
    operation = 'spirit-pet.feed-plan-preview';
    argsForPreview = { petId };
  } else if (action === '灵宠喂养') {
    const materials = args.slice(1).map(positiveInt);

    if (!materials.length || materials.length % 2 || materials.length > 16 || materials.includes(0)) {
      return invalid('用法为 /灵宠喂养 灵宠编号 材料编号 数量，可按顺序填写多组。', petId);
    }
    argsForPreview = {
      kind: 'feed',
      petId,
      feeds: materials.filter((_, index) => index % 2 === 0).map((itemId, index) => ({ itemId, quantity: materials[index * 2 + 1] }))
    };
  } else if (action === '灵宠吞噬' && (args.length === 2 || (args.length === 3 && args[2] === '解除出战')) && positiveInt(args[1])) {
    argsForPreview = { kind: 'devour', petId, materialPetId: positiveInt(args[1]), ...(args[2] ? { clearMaterialSelection: true } : {}) };
  } else if (action === '灵宠突破' && args.length === 1) {
    argsForPreview = { kind: 'breakthrough', petId };
  } else if (action === '扩建灵宠山' && !args.length) {
    argsForPreview = { kind: 'expand' };
  } else {
    return invalid('可从灵宠山或灵宠详情选择操作。', petId);
  }
  const result = await runRobotBusiness(event, operation, argsForPreview, record, next);

  if (result.handled) {
    return;
  }
  const quote = result.data;
  const ref = quote.confirmationRef;
  const kind = text(record(quote.input).kind);
  const acknowledgeOverRealm = kind === 'breakthrough' && quote.canFightAfter === false;

  if (!validTrainingRef(ref, acknowledgeOverRealm) || (kind === 'devour' && !quote.material)) {
    return invalid('当前预览不可确认，请重新操作。', petId);
  }
  const title = titles.get(kind) ?? '灵宠培养';
  const costs = trainingCosts(quote);

  await message.send(
    confirmBubble({
      ...target,
      title: `${title}预览`,
      target: [
        ...(petId ? [`${kind === 'devour' ? '保留灵宠' : '灵宠'}：${text(quote.petName)} #${petId}`] : []),
        ...trainingFacts(quote),
        '时限：预览有效 5 分钟'
      ],
      costs: kind === 'devour' ? [...costs, ...materialFacts(quote.material)] : costs.length ? [`消耗：${costs.join(' · ')}`] : [],
      risks: kind === 'devour' ? ['吞噬后无法找回材料灵宠。'] : [],
      actions: [
        {
          label: acknowledgeOverRealm ? '仍要突破' : kind === 'expand' ? '确认扩建' : `确认${title}`,
          command: trainingConfirmCommand(ref, acknowledgeOverRealm)
        },
        ...(kind === 'devour' ? [{ label: '材料详情', command: `/灵宠详情 ${number(record(quote.input).materialPetId)}` }] : []),
        ...(kind === 'feed' && operation === 'spirit-pet.training-preview' && [...`/保存喂养方案 ${ref}`].length <= 80
          ? [{ label: '保存为喂养方案', command: `/保存喂养方案 ${ref}` }]
          : [])
      ],
      back: exitSpiritPetPreview(ref)
    })
  );
});
