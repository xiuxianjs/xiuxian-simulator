import { checkEncounterAfterPanel } from '@src/response/onlineEncounter/afterPanel';
import { useMessage } from '@src/utils/useMessage';
import { runRobotBusiness } from '@src/response/robotBusiness';
import { parseCheckInHub } from '@src/api/bot/checkin-robot-query';
import { parseSpiritPetPresence } from '@src/api/schemas/spirit-pet-presence';
import { petLifeText } from '@src/response/spiritPet/petLife';
import { readSpiritPetPortrait } from '@src/api/bot/spirit-pet-portraits';
import { selects } from '@src/response/config';
import { FormatGui } from '@src/utils/messageHelper';
import { section } from '@src/response/presentation/sections';
import { Format, onResponse, useEvent } from 'alemonjs';

export default onResponse(selects, async e => {
  const [message] = useMessage();
  const bid = e?.UserId;
  const [, next] = useEvent();
  const md = Format.createMarkdown();
  const retryCommands: Record<string, string> = {
    日常签到: '/日常签到',
    新人签到: '/新人签到',
    登仙台签到: '/登仙台签到',
    宗门签到: '/宗门签到',
    新人狂欢签到: '/新人狂欢签到',
    初入仙途签到: '/初入仙途签到'
  };
  const calendars: Record<string, string> = {
    日常签到: '日常',
    新人签到: '新人',
    新人狂欢签到: '狂欢',
    初入仙途签到: '狂欢',
    登仙台签到: '时段'
  };

  let settled = false;

  try {
    const loaded = await runRobotBusiness(e, 'checkin.hub', {}, data => ({
      results: parseCheckInHub(data),
      pet: parseSpiritPetPresence((data as { pet?: unknown }).pet)
    }), next, async reply => {
      await message.send(
        FormatGui({
          isPrivate: e.isPrivate ?? false,
          bid,
          title: '签到',
          content: Format.createMarkdown().addText(reply.text),
          footer: [
            { label: '签到概览', command: '/签到概览' },
            { label: '签到商店', command: '/商店 签到' },
            { label: '任务面板', command: '/任务面板' },
            { label: '主页', command: '/我' }
          ]
        })
      );
    });

    if (loaded.handled) {
      return;
    }
    const { pet } = loaded.data;
    const results = loaded.data.results.filter(item => item.name !== '活动签到');

    settled = results.some(item => item.status === 'done' || item.status === 'skip');

    for (const item of results) {
      const buttons: Array<{ label: string; command: string }> = [];

      if (calendars[item.name]) {
        buttons.push({ label: item.name === '登仙台签到' ? '时段' : '日历', command: `/签到日历 ${calendars[item.name]}` });
      }
      if (item.status === 'error' && retryCommands[item.name]) {
        buttons.push({ label: `重试${item.name}`, command: retryCommands[item.name] });
      }
      md.addBlockquote(
        section({
          title: item.name,
          status: item.status === 'done' ? 'done' : item.status === 'skip' ? 'skip' : 'fail',
          lines: [item.message],
          actions: buttons
        })
      );
    }
    if (pet) {
      const image = await readSpiritPetPortrait(e, pet.species, pet.bloodline);

      if (image) {
        md.addNewline().addImage(image.url, { width: image.width, height: image.height }).addNewline();
      }
      const status = [pet.status, pet.remainingSeconds === undefined ? '' : `余寿 ${petLifeText(pet.remainingSeconds)}`].filter(Boolean);

      md.addBlockquote(section({
        title: pet.name,
        lines: [`境界：${pet.realm}`, ...(status.length ? [`状态：${status.join(' · ')}`] : [])],
        actions: pet.status === '已设为出战' || pet.status === '暂缓出战' || pet.status === '战斗中'
          ? [{ label: '灵宠面板', command: '/灵宠面板' }]
          : [{ label: '我的灵宠', command: '/我的灵宠' }]
      }));
    }
  } catch (error) {
    md.addText(`❌ 签到结果暂未确认，请先查看签到概览核对：${error instanceof Error ? error.message : '请稍后再试'}`);
  }
  const sent = message.send(
    FormatGui({
      isPrivate: e.isPrivate ?? false,
      bid,
      title: '签到',
      content: md,
      footer: [
        [
          { label: '签到概览', command: '/签到概览' },
          { label: '签到商店', command: '/商店 签到' },
          { label: '任务面板', command: '/任务面板' },
          { label: '主页', command: '/我' }
        ]
      ]
    })
  );

  if (settled) {
    await checkEncounterAfterPanel(e, 'checkin', message, sent);
  } else {
    void sent;
  }
});
