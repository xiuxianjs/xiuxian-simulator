function record(value: unknown): Record<string, unknown> {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) {
    throw new Error('商队回执无效');
  }

  return value as Record<string, unknown>;
}

export function roundLines(data: Record<string, unknown>): string[] {
  if (!Array.isArray(data.actions)) {
    throw new Error('商运战报无效');
  }

  const names = record(data.names);
  const name = (id: unknown) => (typeof id === 'string' && typeof names[id] === 'string' ? names[id] : undefined);
  const entries = (value: unknown) => (Array.isArray(value) ? value.map(record) : []);

  return data.actions.map(raw => {
    const action = record(raw);
    const effects = [
      ...entries(action.damageResults).map(hit => hit.dodged === true
          ? `${name(hit.targetId) ?? '未知目标'}闪避`
          : `${name(hit.targetId) ?? '未知目标'}受伤 ${hit.actualDamage}${hit.crit === true ? '（暴击）' : ''}${hit.killed === true ? '（倒地）' : ''}${hit.shieldAbsorbed ? `（护盾吸收 ${hit.shieldAbsorbed}）` : ''}`
      ),
      ...entries(action.healResults).map(heal => `${name(heal.targetId) ?? '未知目标'}回复 ${heal.actual}`),
      ...entries(action.tickEffects).map(tick => `${tick.buffName} ${tick.kind === 'heal' ? '回复' : tick.kind === 'damage' ? '伤害' : '生效'} ${tick.amount}`),
      ...entries(action.appliedBuffs).map(buff => `${buff.targetName}获得「${buff.buffName}」`),
      ...entries(action.removedBuffs).map(buff => `${buff.targetName}失去「${buff.buffName}」`)
    ];

    if (typeof action.mpGain === 'number' && action.mpGain > 0) {
      effects.push(`灵力 +${action.mpGain}`);
    }
    if (typeof action.mentalGain === 'number' && action.mentalGain > 0) {
      effects.push(`念力 +${action.mentalGain}`);
    }

    return `行动：${name(action.actor) ?? action.actorName ?? '未知'} · ${typeof action.skillName === 'string' && action.skillName ? action.skillName : '行动'}${effects.length ? ` · ${effects.join('、')}` : ''}`;
  });
}
