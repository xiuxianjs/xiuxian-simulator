// Only display fields from the server receipt. Never infer outcomes or compute a quote.
type Row = Record<string, unknown>;
function row(value: unknown): Row {
  return value && typeof value === 'object' && !Array.isArray(value) ? (value as Row) : {};
}
function rows(value: unknown): Row[] {
  return Array.isArray(value) ? value.map(row) : [];
}
function named(v: Row) {
  return [v.name, v.id === undefined ? '' : '#' + v.id].filter(Boolean).join(' ');
}
function cost(v: Row) {
  const c = row(v.cost);

  return [c.spiritStones === undefined ? '' : '灵石 ' + c.spiritStones, ...rows(c.materials).map(m => `材料 #${m.itemId} × ${m.quantity}`)]
    .filter(Boolean)
    .join('，');
}

export function gameplayPreview(operation: string, value: unknown): string {
  const v = row(value);

  switch (operation) {
    case 'bodyTraining.preview':
      return [
        v.message,
        v.fromStageLabel,
        v.toStageLabel,
        v.cost === undefined ? '' : '消耗 ' + v.cost,
        ...rows(v.items).map(m => `${m.name} × ${m.quantity}`),
        v.promotionSuccessRate === undefined ? '' : '晋级成功率 ' + v.promotionSuccessRate + '%',
        v.before === undefined || v.after === undefined ? '' : `${v.before} → ${v.after}`
      ]
        .filter(Boolean)
        .join('\n');
    case 'guild.rivalry':
      return Array.isArray(v.lines) ? [v.title, ...v.lines].join('\n') : '';
    case 'recycle.command': {
      const item = row(v.item);

      if (v.mode !== 'quote' || !item.id) {
        return '';
      }

      return [
        named(item),
        item.amount === undefined ? '' : '道晶 ' + item.amount,
        item.crystalAmount === undefined ? '' : '灵晶 ' + item.crystalAmount,
        item.ore ? '矿石精华 ' + item.ore : '',
        item.refineMaterial ? '精炼石 ' + item.refineMaterial : '',
        item.stone ? '灵石 ' + item.stone : '',
        item.category === 'equipment' ? '装备永久消失，不额外发放本体分解材料。' : '回收后物品永久消失，养成资源不返还。'
      ]
        .filter(Boolean)
        .join('\n');
    }
    case 'spirit-pet.move-out-preview':
      return '移出灵宠山 ' + named(row(v.pet));
    case 'spirit-pet.replacement-preview':
      return `入住 ${named(row(v.incoming))}\n移出 ${named(row(v.outgoing))}${row(v.outgoing).selected ? '，解除出战' : ''}`;
    case 'spirit-pet.abandon-preview':
      return (
        '永久放弃灵宠事件 ' +
        rows(v.encounters)
          .map(e => '#' + e.id)
          .join('、')
      );
    case 'spirit-pet.growth-preview':
      return [`${v.displayName} #${v.petId}`, v.effect, cost(v), v.successPercent === undefined ? '' : '成功率 ' + v.successPercent + '%']
        .filter(Boolean)
        .join('\n');
    case 'spirit-pet.feed-plan-preview':
    case 'spirit-pet.training-preview': {
      const input = row(v.input);

      return [
        input.petId ? `${v.petName ?? '灵宠'} #${input.petId}` : '扩建灵宠山',
        `${v.before} → ${v.after}`,
        cost(v),
        input.materialPetId ? `吞噬 ${v.materialPetName ?? '灵宠'} #${input.materialPetId}，无法找回。` : '',
        v.clearsSelection ? '将解除出战。' : '',
        v.canFightAfter === false ? '突破后无法出战，需明确接受越境。' : ''
      ]
        .filter(Boolean)
        .join('\n');
    }
    case 'spirit-pet.loadout-begin': {
      const loadout = row(v.loadout);
      const entry = row(loadout.entry);

      return [
        `配置 ${entry.name} #${entry.assetId}，${entry.slotName ?? entry.slot}`,
        loadout.fromPlayer ? '主角对应槽位将空出。' : '',
        loadout.replacesId ? `替换 ${loadout.replacesName ?? ''} #${loadout.replacesId}` : ''
      ]
        .filter(Boolean)
        .join('\n');
    }
    case 'spirit-pet.market-listing-preview':
      return `上架 ${v.itemName} #${v.petId}${v.fromPasture ? '，移出灵宠山' : ''}\n售价 ${v.price} 灵晶，手续费 ${v.fee}，实收 ${v.net}\n确认截止 ${v.confirmBy}`;
    case 'pvp.pursuit-publish-preview':
      return `委托追回战报 #${v.reportId}，托管 ${v.bounty} 灵晶\n截止 ${v.deadline}`;
    case 'pvp.pursuit-fight-preview':
      return `追击 ${v.defenderName}，战报 #${v.reportId}\n奖励 ${v.bounty} 灵晶，战败损失 ${v.loss} 灵晶，劫匪实收 ${v.share}，回收 ${v.recycled}\n截止 ${v.deadline}`;
    case 'recharge.periodic-pack-reset':
      return `重置 ${v.periodStart} 至 ${v.periodEnd} 的礼包购买额度，消耗本期一次重置资格。`;
    case 'account.group-benefit':
      return v.recipient && v.days ? `向 ${v.name} #${v.recipient} 赠送 ${v.days} 天月卡` : '';
    case 'wanhuafang.command':
      return v.state === 'preview' ? `押${v.side}，消耗 ${v.stake} 灵石\n确认截止 ${v.expiresAt}` : '';
    default:
      return '';
  }
}
