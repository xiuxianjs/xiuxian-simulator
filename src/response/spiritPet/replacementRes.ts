import { exitSpiritPetPreview } from '@src/response/spiritPet/previewExitRes';
import { onResponse, useEvent } from 'alemonjs';
import { number, record, text } from '@src/api/schemas/ranking-values';
import { selects } from '@src/response/config';
import { confirmBubble, errorBubble, listBubble, resultBubble } from '@src/response/presentation';
import { runRobotBusiness } from '@src/response/robotBusiness';
import { useMessage } from '@src/utils/useMessage';
import { parseSpiritPetProfession, spiritPetProfessionButton } from './professionRes';
import { spiritPetAdmissionCommand } from './admission';
import { petLifeText } from './petLife';

const confirmCommand = '/确认灵宠山替换';
const collection = { label: '返回待加入列表', command: spiritPetAdmissionCommand('替换') };
const pasture = { label: '返回灵宠山', command: '/灵宠山' };
const expand = { label: '扩建灵宠山', command: '/扩建灵宠山' };

function positive(value: string | undefined) {
  return value && /^[1-9]\d*$/.test(value) && Number.isSafeInteger(Number(value)) ? Number(value) : 0;
}

function validReference(value: unknown): value is string {
  return typeof value === 'string' && /^r1_[a-z0-9]{1,13}_pr_[a-z0-9]{1,13}_[a-f0-9]{24}$/.test(value) && [...`${confirmCommand} ${value}`].length <= 80;
}

function petLine(value: Record<string, unknown>) {
  return `${text(value.name)} #${number(value.id)}`;
}

export default onResponse(selects, async event => {
  const [, next] = useEvent();
  const [message] = useMessage();
  const target = { isPrivate: event.isPrivate ?? false, bid: event.UserId, bar: false as const };
  const [requestedAction, ...args] = event.MessageText.trim()
    .replace(/^[/!！#＃]/, '')
    .split(/\s+/);
  const action = requestedAction.replace('牧场', '灵宠山');
  const invalid = async (reason: string) => {
    await message.send(errorBubble({ ...target, title: '灵宠山替换', reason, footer: [collection] }));
  };

  if (action === '确认灵宠山替换') {
    if (args.length !== 1 || !validReference(args[0])) {
      return invalid('确认编号无效，可从灵宠山的待加入列表重新选择。');
    }
    const result = await runRobotBusiness(
      event,
      'spirit-pet.replacement-confirm',
      { confirmationRef: args[0] },
      value => record(record(value).replacement),
      next
    );

    if (!result.handled) {
      const receipt = result.data;
      const incoming = record(receipt.incoming);
      const outgoing = record(receipt.outgoing);
      const lines = [`加入：${petLine(incoming)}`];

      if (receipt.movedOut === true) {
        lines.push(`移出：${petLine(outgoing)} · 已移出灵宠山`);
      } else if (receipt.outgoingExpired === true) {
        lines.push(`状态：${petLine(outgoing)} 已寿尽，使用腾出的饲养位`);
      } else {
        lines.push('状态：灵宠山已有空位，原灵宠继续留在灵宠山');
      }
      if (receipt.clearedSelection === true) {
        lines.push('出战：原灵宠已解除出战，配装保存在出战位');
      }
      await message.send(
        resultBubble({
          ...target,
          title: '已加入灵宠山',
          status: 'done',
          lines,
          footer: [{ label: '查看已入山灵宠', command: `/灵宠详情 ${number(incoming.id)}` }, pasture]
        })
      );
    }

    return;
  }

  const incomingId = positive(args[0]);
  const second = positive(args[1] ?? '1');

  if (!incomingId || !second || args.length > 2 || (action === '预览灵宠山替换' && args.length !== 2)) {
    return invalid('可从灵宠山的待加入列表选择要加入的灵宠。');
  }
  if (action === '预览灵宠山替换') {
    const result = await runRobotBusiness(event, 'spirit-pet.replacement-preview', { incomingId, outgoingId: second }, record, next);

    if (!result.handled) {
      const quote = result.data;
      const ref = quote.confirmationRef;

      if (!validReference(ref)) {
        return invalid('预览暂不可用，可从灵宠山的待加入列表重新选择。');
      }
      const incoming = record(quote.incoming);
      const outgoing = record(quote.outgoing);

      await message.send(
        confirmBubble({
          ...target,
          title: '灵宠山替换预览',
          target: [
            `加入：${petLine(incoming)} · 剩余寿命 ${petLifeText(number(incoming.remainingSeconds))}`,
            `移出：${petLine(outgoing)} · 剩余寿命 ${petLifeText(number(outgoing.remainingSeconds))}`,
            '时限：预览有效 5 分钟'
          ],
          risks: outgoing.selected === true ? ['确认后解除原灵宠出战，配装保存在出战位。'] : [],
          actions: [{ label: '确认替换', command: `${confirmCommand} ${ref}` }],
          back: exitSpiritPetPreview(ref)
        })
      );
    }

    return;
  }

  const result = await runRobotBusiness(event, 'spirit-pet.replacement-options', { petId: incomingId, page: second }, record, next);

  if (result.handled) {
    return;
  }
  const data = result.data;
  const incoming = record(data.incoming);
  const vacancy = data.hasVacancy === true;
  const profession = data.profession === undefined ? undefined : parseSpiritPetProfession(data.profession);
  const candidates = Array.isArray(data.pets)
    ? data.pets.map(value => {
        const pet = record(value);

        return {
          title: text(pet.name),
          id: number(pet.id),
          lines: [`剩余寿命：${petLifeText(number(pet.remainingSeconds))}`, ...(pet.selected === true ? ['出战：当前已指定'] : [])],
          actions: [{ label: '选为移出对象', command: `/预览灵宠山替换 ${incomingId} ${number(pet.id)}` }]
        };
      })
    : [];

  await message.send(
    listBubble({
      ...target,
      title: '灵宠山替换',
      items: [
        { lines: [`待入住：${petLine(incoming)}`, `灵宠山：${number(data.occupied)}/${number(data.capacity)} 只`] },
        ...candidates,
        ...(!vacancy && candidates.length === 0 ? [{ lines: ['状态：当前没有可移出的灵宠', '建议：若灵宠正在战斗，结算后可重新选择。'] }] : [])
      ],
      header: vacancy
        ? [{ label: '直接入住', command: `/灵宠迁移 ${incomingId} 入住` }]
        : profession
          ? profession.nextExpansion?.unlocked
            ? [expand]
            : profession.nextExpansion
              ? [spiritPetProfessionButton]
              : []
          : [expand],
      nav: { current: number(data.page), total: number(data.pages), count: number(data.total), command: `/灵宠山替换 ${incomingId} {page}` },
      footer: [{ ...collection, command: spiritPetAdmissionCommand('替换', incomingId) }, pasture]
    })
  );
});
