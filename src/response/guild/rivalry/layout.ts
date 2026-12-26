type Button = { Action: string; Target: number; Label: string };
type Block = { lines: string[]; buttons: Button[] };

const rows = new Map<string, string[][]>([
  [
    '宗门押镖',
    [
      ['draw', 'depart', 'teamgo'],
      ['road', 'shareCar'],
      ['cars', 'helpList', 'escortLog']
    ]
  ],
  [
    '镇宗神兽',
    [
      ['care', 'feed'],
      ['journey', 'duel', 'evolve'],
      ['breed', 'rebreed'],
      ['beastStats', 'beastBook', 'memories']
    ]
  ],
  [
    '宗门交锋',
    [
      ['summary', 'records', 'rivals'],
      ['highlights', 'historyBook', 'album']
    ]
  ],
  [
    '宗门动态',
    [
      ['rescue', 'answerRing', 'gate'],
      ['union', 'mandate', 'rivals']
    ]
  ],
  ['宗门踢馆', [['gate'], ['breaks', 'peers'], ['defend']]],
  ['押镖战报', [['gate'], ['pursuit', 'matchups']]],
  ['我的山门', [['guardList'], ['guard']]],
  ['天下擂台', [['arenaPairs', 'hall']]]
]);

// Keep the original targets, including ring zero. An invitation uses its own ID.
function matchLine(title: string, line: string) {
  const id = Number(line.match(/#(\d+)/u)?.[1]);

  if (title === '天下擂台') {
    const ring = /^(天下第一擂|天骄擂|群雄擂|新秀擂)：/u.exec(line)?.[1];

    if (ring) {
      return (b: Button) => ['arena', 'answerRing', 'inviteRing'].includes(b.Action) && b.Label.endsWith(ring);
    }
  }
  if (title === '宗门踢馆' && line.startsWith('目标：') && id) {
    return (b: Button) => b.Action === 'gate' && b.Target === id;
  }
  if ((title === '我的山门' || title === '选择守馆弟子') && /^(第\d+关|弟子)：#/u.test(line)) {
    return (b: Button) => b.Action === 'guard' && b.Target === id;
  }
  if (title === '同门救援' && line.startsWith('求援：')) {
    return (b: Button) => b.Action === 'rescue' && b.Target === id;
  }
  if ((title === '天下镖行' && line.startsWith('镖车：')) || (title === '复仇追镖' && line.startsWith('目标：'))) {
    return (b: Button) => ['rob', 'teamrob', 'askRaid'].includes(b.Action) && b.Target === id;
  }
  if (line.startsWith('对手：') && (title === '神兽对决' || title === '旗鼓相当')) {
    const name = line.slice(3).split(' · ')[0];

    return (b: Button) => (title === '神兽对决' ? b.Action === 'spar' && b.Label === name : b.Action === 'gate' && b.Label === '挑战' + name);
  }
}

export function rivalryBlocks(title: string, lines: string[], buttons: Button[]) {
  const remaining = new Set(buttons);
  const blocks: Block[] = [];
  const take = (match: (b: Button) => boolean) => {
    const found = [...remaining].filter(match);

    for (const button of found) {
      remaining.delete(button);
    }

    return found;
  };

  let current: Block = { lines: [], buttons: [] };

  const continuation = title === '天下擂台' ? /^(对阵|周奖|状态)：/u : /^(镖旗|失镖|单人)：/u;

  for (const line of lines) {
    const match = matchLine(title, line);

    if (match || (current.buttons.length && !continuation.test(line))) {
      if (current.lines.length) {
        blocks.push(current);
      }
      current = { lines: [], buttons: match ? take(match) : [] };
    }
    current.lines.push(line);
  }
  if (current.lines.length) {
    blocks.push(current);
  }

  function appendRow(items: Button[]) {
    for (let i = 0; i < items.length; i += 3) {
      const last = blocks.at(-1);

      const row = items.slice(i, i + 3);

      if (last && !last.buttons.length && blocks.length === 1) {
        last.buttons = row;
      } else {
        blocks.push({ lines: [], buttons: row });
      }
    }
  }
  for (const keys of rows.get(title) ?? []) {
    appendRow(keys.flatMap(key => take(b => b.Action === key)));
  }
  appendRow([...remaining]);

  return blocks;
}
