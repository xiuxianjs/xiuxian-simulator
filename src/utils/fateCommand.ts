export function parseFateCommand(command: string): Record<string, string> | undefined {
  if ([...command].length > 80) {
    return;
  }
  const action = /^\/改命 (确认|接受|保留) (r1_[a-z0-9]+_f[tr]_[a-z0-9]+_[0-9a-f]{24})$/u.exec(command);

  if (action) {
    return { mode: action[1] === '确认' ? 'confirm' : action[1] === '接受' ? 'accept' : 'keep', reference: action[2] };
  }
  const pick = /^\/改命 指定 (修行|生活|战斗)(?: ([XSZ]\d+))?$/u.exec(command);

  if (pick) {
    return pick[2] ? { mode: 'preview', category: pick[1], target: pick[2], source: 'panel' } : { mode: 'list', category: pick[1] };
  }
  const resume = /^\/改命 继续 (灵根|天赋)$/u.exec(command);

  if (resume) {
    return { mode: 'resume', category: resume[1] };
  }
  const view = /^\/改命 (概率 )?(灵根|修行|生活|战斗)( 背包)?$/u.exec(command);

  if (view) {
    return { mode: view[1] ? 'odds' : 'preview', category: view[2], source: view[3] ? 'bag' : 'panel' };
  }
}
