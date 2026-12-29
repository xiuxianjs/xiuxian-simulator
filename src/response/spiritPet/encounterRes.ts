import { exitSpiritPetPreview } from '@src/response/spiritPet/previewExitRes';
import { onResponse, useEvent } from 'alemonjs';
import { number, record, text } from '@src/api/schemas/ranking-values';
import { selects } from '@src/response/config';
import { confirmBubble, errorBubble, listBubble, resultBubble } from '@src/response/presentation';
import { runRobotBusiness } from '@src/response/robotBusiness';
import { useMessage } from '@src/utils/useMessage';
import { spiritPetEncounterCard } from './encounterCard';
import { spiritPetAdmissionCommand } from './admission';

const listCommand = '/秘境灵宠事件';
const claimPageCommand = '/收取本页灵宠';
const abandonConfirmCommand = '/确认放弃灵宠';
const back = { label: '返回灵宠事件', command: listCommand };
const batchMarker = '本批';
const bloodlines = ['', '凡', '灵', '珍', '奇', '神'];
const stateNames = new Map([
  ['claimed', '已收取'],
  ['escaped', '已逃跑'],
  ['abandoned', '已放弃']
]);

function positiveId(arg: string) {
  const value = Number(arg);

  return /^[1-9]\d*$/.test(arg) && Number.isSafeInteger(value) ? value : 0;
}

function validReference(command: string, reference: unknown, kind: 'se' | 'sa'): reference is string {
  return (
    typeof reference === 'string' &&
    new RegExp(`^r1_[a-z0-9]{1,13}_${kind}_[a-z0-9]{1,13}_[a-f0-9]{24}$`).test(reference) &&
    [...`${command} ${reference}`].length <= 80
  );
}

function eventRows(value: unknown, key: 'events' | 'encounters') {
  const data = record(value)[key];

  if (!Array.isArray(data)) {
    throw new Error('灵宠事件响应不完整');
  }

  return data.map(record);
}

function receipt(input: unknown) {
  const data = record(input);
  const names = data.encounterNames === undefined ? {} : record(data.encounterNames);
  const states = new Map<string, string[]>();
  const petIds: number[] = [];

  const rows = eventRows(data, 'encounters');
  const batchId = rows[0]?.batchId;

  for (const row of rows) {
    const state = text(row.state);
    const id = number(row.id);
    const name = names[id];
    const entries = states.get(state) ?? [];

    const petId = state === 'claimed' && row.petId !== undefined ? number(row.petId) : undefined;

    entries.push(`${typeof name === 'string' ? name : '灵宠'} ${petId ? `#${petId}` : `（事件 #${id}）`}`);
    states.set(state, entries);
    if (petId) {
      petIds.push(petId);
    }
  }

  return {
    lines: [...states].map(([state, entries]) => `${stateNames.get(state) ?? '已结算'}：${entries.length} 只 · ${entries.join('、')}`),
    petIds,
    batchId: typeof batchId === 'number' && Number.isSafeInteger(batchId) && batchId > 0 && rows.every(row => row.batchId === batchId) ? batchId : 0,
    escaped: states.has('escaped')
  };
}

export default onResponse(selects, async event => {
  const [, next] = useEvent();
  const [message] = useMessage();
  const target = { isPrivate: event.isPrivate ?? false, bid: event.UserId, bar: false as const };
  const [action, ...args] = event.MessageText.trim()
    .replace(/^[/!！#＃]/, '')
    .split(/\s+/);
  const invalid = async (reason: string) => {
    await message.send(errorBubble({ ...target, title: '秘境灵宠事件', reason, footer: [back] }));
  };

  const fromBatch = action !== '秘境灵宠事件' && args.at(-1) === batchMarker;

  if (fromBatch) {
    args.pop();
  }
  const batchSuffix = fromBatch ? ` ${batchMarker}` : '';

  if (action === '秘境灵宠事件') {
    if (args[0] === '查看') {
      const eventId = positiveId(args[1] ?? '');
      const batchId = args[2] === undefined ? 0 : positiveId(args[2]);
      const fromPage = args[3] === undefined ? 1 : positiveId(args[3]);

      if (!eventId || (args[2] !== undefined && args[2] !== '0' && !batchId) || !fromPage || args.length > 4) {
        return invalid('请从事件列表选择要查看的灵宠。');
      }
      const result = await runRobotBusiness(event, 'spirit-pet.encounter-page', { pageOnly: true, eventId }, record, next);

      if (!result.handled) {
        const [row] = eventRows(result.data, 'events');
        const returnCommand = batchId ? `${listCommand} 批次 ${batchId} ${fromPage}` : `${listCommand} ${fromPage}`;

        if (row) {
          await sendEventCard(row, { label: '返回事件', command: returnCommand }, Boolean(batchId));
        } else {
          await message.send(errorBubble({ ...target, title: '灵宠事件', reason: '当前事件不可查看。', footer: [{ ...back, command: returnCommand }] }));
        }
      }

      return;
    }

    const byBatch = args[0] === '批次';
    const batchId = byBatch ? positiveId(args[1] ?? '') : 0;
    const page = positiveId((byBatch ? args[2] : args[0]) ?? '1');

    if (!page || (byBatch && !batchId) || args.length > (byBatch ? 3 : 1)) {
      return invalid('使用 /秘境灵宠事件 或从扫荡回执查看本批。');
    }
    const result = await runRobotBusiness(event, 'spirit-pet.encounter-page', { pageOnly: true, batchId, page }, record, next);

    if (result.handled) {
      return;
    }
    const data = result.data;
    const rows = eventRows(data, 'events');

    if (batchId && number(data.total) === 1 && rows.length === 1) {
      await sendEventCard(rows[0], { label: '全部待处理', command: listCommand }, true);

      return;
    }
    const batchDungeon = batchId && typeof rows[0]?.dungeonName === 'string' ? rows[0].dungeonName : '';
    const items = rows.map(row => {
      const id = number(row.id);
      const state = text(row.state);
      const pending = state === 'pending';
      const seconds = number(row.remainingSeconds);

      return {
        title: text(row.speciesName),
        id,
        lines: [
          batchId ? `轮次：第 ${number(row.round)} 轮` : `来源：${text(row.dungeonName) || '秘境'} · 批次 #${number(row.batchId)} · 第 ${number(row.round)} 轮`,
          ...(typeof row.coTalent === 'string' ? [`共斗天赋：${row.coTalent}`] : []),
          `境界：${text(row.realmName)} · ${bloodlines[number(row.bloodline)]}血脉`,
          pending
            ? `收取剩余：${seconds >= 60 ? `${Math.floor(seconds / 60)} 分 ${seconds % 60} 秒` : `${seconds} 秒`}`
            : `状态：${stateNames.get(state) ?? '已结算'}`
        ],
        actions: [{ label: '查看灵宠', command: `${listCommand} 查看 ${id} ${batchId} ${number(data.page)}` }]
      };
    });
    const scope = batchId ? `${listCommand} 批次 ${batchId}` : listCommand;
    const ref = data.claimRef;

    await message.send(
      listBubble({
        ...target,
        title: batchId ? `秘境灵宠事件 · ${batchDungeon ? `${batchDungeon} · ` : ''}批次 #${batchId}` : '秘境灵宠事件',
        items: items.length
          ? items
          : [{ lines: [batchId ? '状态：本批没有灵宠记录' : '状态：当前没有待处理的灵宠', '建议：扫荡命中后，从扫荡回执进入本批灵宠事件。'] }],
        nav: { current: number(data.page), total: number(data.pages), count: number(data.total), command: `${scope} {page}` },
        header:
          items.length > 1 && validReference(claimPageCommand, ref, 'se')
            ? [{ label: '收取本页', command: `${claimPageCommand} ${ref}${batchId ? ` ${batchMarker}` : ''}` }]
            : undefined,
        footer: [
          ...(batchId ? [{ label: '全部待处理', command: listCommand }] : []),
          { label: items.length === 0 ? '查看秘境' : batchId ? '返回秘境' : '稍后处理', command: '/查看秘境' }
        ]
      })
    );

    return;
  }

  if (action === '放弃灵宠事件') {
    const eventIds = args.map(positiveId);

    if (!eventIds.length || eventIds.length > 30 || eventIds.includes(0)) {
      return invalid('从列表点「放弃」，或填写要放弃的灵宠事件编号。');
    }
    const result = await runRobotBusiness(event, 'spirit-pet.abandon-preview', { pageOnly: true, eventIds }, record, next);

    if (!result.handled) {
      const ref = result.data.confirmationRef;

      if (!validReference(abandonConfirmCommand, ref, 'sa')) {
        return invalid('当前预览不可确认，请返回事件列表重新操作。');
      }
      const names = Array.isArray(result.data.petNames)
        ? result.data.petNames.map(value => text(value))
        : eventRows(result.data, 'encounters').map(row => text(record(result.data.names)[number(row.id)]));

      await message.send(
        confirmBubble({
          ...target,
          title: '放弃灵宠',
          target: [`灵宠：${names.join('、')}`],
          risks: ['确认后放弃所选灵宠，无法撤回。'],
          actions: [{ label: '确认放弃', command: `${abandonConfirmCommand} ${ref}${batchSuffix}` }],
          back: exitSpiritPetPreview(ref)
        })
      );
    }

    return;
  }

  const reference = args[0];

  if (action === '确认放弃灵宠' || action === '收取本页灵宠') {
    const abandon = action === '确认放弃灵宠';

    if (args.length !== 1 || !(abandon ? validReference(abandonConfirmCommand, reference, 'sa') : validReference(claimPageCommand, reference, 'se'))) {
      return invalid('操作编号无效，请从灵宠事件列表重新操作。');
    }
    const result = await runRobotBusiness(
      event,
      abandon ? 'spirit-pet.abandon-confirm' : 'spirit-pet.claim-page',
      { bubbleOnly: true, confirmationRef: reference },
      receipt,
      next
    );

    if (!result.handled) {
      await sendReceipt(result.data, abandon);
    }

    return;
  }

  if (action === '收取灵宠事件') {
    const eventIds = args.map(positiveId);

    if (!eventIds.length || eventIds.length > 30 || eventIds.includes(0)) {
      return invalid('从列表点「收取」，或填写要收取的灵宠事件编号。');
    }
    const result = await runRobotBusiness(event, 'spirit-pet.claim', { bubbleOnly: true, eventIds }, receipt, next);

    if (!result.handled) {
      await sendReceipt(result.data, false);
    }

    return;
  }
  next();

  async function sendEventCard(row: Record<string, unknown>, returnAction: typeof back, inBatch: boolean) {
    const id = number(row.id);
    const state = text(row.state);
    const pending = state === 'pending';
    const seconds = number(row.remainingSeconds);
    const petId = typeof row.petId === 'number' && Number.isSafeInteger(row.petId) && row.petId > 0 ? row.petId : 0;
    const suffix = inBatch ? ` ${batchMarker}` : '';
    const choices = pending
      ? [
          { label: '收取', command: `/收取灵宠事件 ${id}${suffix}` },
          { label: '放弃', command: `/放弃灵宠事件 ${id}${suffix}` }
        ]
      : petId && state === 'claimed'
        ? [{ label: '查看灵宠', command: `/灵宠详情 ${petId}` }]
        : [];

    await message.send(
      await spiritPetEncounterCard(
        event,
        {
          title: '秘境灵宠事件',
          name: text(row.speciesName),
          species: row.species,
          bloodline: number(row.bloodline),
          lines: [
            `来源：${text(row.dungeonName) || '秘境'} · 第 ${number(row.round)} 轮`,
            ...(typeof row.coTalent === 'string' ? [`共斗天赋：${row.coTalent}`] : []),
            `境界：${text(row.realmName)}`,
            pending
              ? `收取剩余：${seconds >= 60 ? `${Math.floor(seconds / 60)} 分 ${seconds % 60} 秒` : `${seconds} 秒`}`
              : `状态：${stateNames.get(state) ?? '已结算'}`
          ],
          choices,
          footer: [returnAction]
        },
        target.isPrivate
      )
    );
  }

  async function sendReceipt(data: ReturnType<typeof receipt>, abandon: boolean) {
    const [petId] = data.petIds;
    const petActions =
      data.petIds.length === 1
        ? [
            { label: '查看灵宠', command: `/灵宠详情 ${petId}` },
            { label: '加入灵宠山', command: spiritPetAdmissionCommand('新增', petId) }
          ]
        : data.petIds.length > 1
          ? [{ label: '我的灵宠', command: '/我的灵宠' }]
          : [];

    await message.send(
      resultBubble({
        ...target,
        title: abandon ? '灵宠放弃结果' : '灵宠收取结果',
        status: data.escaped ? 'warn' : 'done',
        lines: data.lines,
        footer: [...petActions, fromBatch && data.batchId ? { label: '返回本批事件', command: `${listCommand} 批次 ${data.batchId}` } : back]
      })
    );
  }
});
