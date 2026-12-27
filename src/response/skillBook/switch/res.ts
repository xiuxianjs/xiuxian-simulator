import { withBusinessRecovery } from '@src/response/businessRecovery';
import { skillSwitchRecoveryTips } from '@src/response/skillSwitchRecovery';
import { adviceRenderer } from '@src/response/feedbackRenderer';
import { sendMiddlewareReply, appendMiddlewareAdvice } from '@src/response/middlewareReply';
import { useMessage } from '@src/utils/useMessage';
import { EMPTY_STRING, FIRST_ARG_INDEX, SECOND_ARG_INDEX, SKILL_TYPE_MAP } from '@src/constants';
import { parseSkillBookSwitchResponse } from '@src/api/bot/skill-book-switch';
import { parseSkillBookSwitchOptions } from '@src/api/bot/skill-book-switch-options';
import { runRobotBusiness } from '@src/response/robotBusiness';
import { selects } from '@src/response/config';
import type { SkillBookSwitchOption } from '@src/api/schemas/skill-book-switch-options';
import { addOptions, FormatGui } from '@src/utils/messageHelper';
import { buildBubble } from '@src/response/presentation/bubble';
import { Format, onResponse, useEvent } from 'alemonjs';
/**
 * 展示已学习的对应类型技能列表，供玩家点击选择切换（纯渲染）
 */
const renderSkillSelectionList = (
  message: any,
  isPrivate: boolean,
  bid: string,
  _uid: number,
  typeSkillBooks: SkillBookSwitchOption[],
  skillTypeName: string
) => {
  const contentMd = Format.createMarkdown();

  // 先显示使用中的功法
  const inUse = typeSkillBooks.filter(sb => sb.isInUse);
  const notInUse = typeSkillBooks.filter(sb => sb.canSwitch);
  const unavailable = typeSkillBooks.filter(sb => !sb.isInUse && !sb.canSwitch);

  if (inUse.length > 0) {
    contentMd.addText('【使用中】');
    contentMd.addNewline();

    for (const sb of inUse) {
      contentMd.addText(`⚡【${sb.name}】（ID：${sb.id}）`);
      contentMd.addNewline();
    }

    contentMd.addNewline();
  }

  if (notInUse.length > 0) {
    contentMd.addText('【可切换】');
    contentMd.addNewline();

    for (const sb of notInUse) {
      contentMd.addText(`${sb.name}（ID：${sb.id}）`);

      addOptions(contentMd, [{ label: '切换', command: `/切换${skillTypeName} ${sb.id}` }]);
    }

    contentMd.addNewline();
  }

  if (unavailable.length) {
    contentMd.addText('【当前不可切换】').addNewline();
    for (const book of unavailable) {
      contentMd.addText(`${book.name}（ID：${book.id}）`).addNewline();
    }
    contentMd.addText('当前未提供切换资格，请核对已学状态和类型。');
  }
  if (!notInUse.length) {
    contentMd.addText(typeSkillBooks.length ? '当前没有其他可切换功法，请核对已学列表与当前装备。' : '当前列表为空，请先核对对应类型的已学功法。');
    appendMiddlewareAdvice(contentMd, skillSwitchRecoveryTips(typeSkillBooks.length ? '当前没有其他可切换功法' : '当前列表为空'));
  }

  void message.send(
    FormatGui({
      isPrivate,
      bid,
      title: `切换${skillTypeName}`,
      header: [{ label: '返回', command: '/我的功法' }],
      content: contentMd
    })
  );
};

/**
 * 创建切换功法指令处理器
 * @param skillTypeName 技能类型名称（战技、被动技、神通）
 * 指令格式: /切换{类型} [功法ID]
 * 不带ID时展示已学习的对应类型功法列表供选择
 */
const createSwitchHandler = (skillTypeName: string) => {
  return onResponse(selects, async e => {
    const [message] = useMessage();
    const bid = e?.UserId;
    const isPrivate = e.isPrivate ?? e.name.startsWith('private.');

    const uid = e.uid as number;

    // 解析命令参数（移除命令前缀）
    const commandPattern = new RegExp(`^(!|！|/|#|＃)?切换${skillTypeName}\\s*`, 'g');
    const messageText = (e.MessageText || EMPTY_STRING).replace(commandPattern, EMPTY_STRING).trim();
    const args = messageText ? messageText.split(/\s+/) : [];
    const skillBookIdStr = args[FIRST_ARG_INDEX];
    const confirmArg = args[SECOND_ARG_INDEX];

    const [, parentNext] = useEvent();
    const renderFailure = adviceRenderer(reply => sendMiddlewareReply(e, withBusinessRecovery('skill-books.switch', reply), true));

    if (args.length > 2 || (confirmArg !== undefined && confirmArg !== '确认')) {
      await renderFailure({ title: '', heading: '', text: '格式错误，切换确认只接受原功法编号及“确认”。', buttons: [], advice: [] });

      return;
    }
    const response = await runRobotBusiness(
      e,
      'skill-books.switch',
      { skillType: skillTypeName, bookId: skillBookIdStr ?? null, confirm: skillBookIdStr ? '确认' : null },
      value => {
        if (!value || typeof value !== 'object' || Array.isArray(value)) {
          throw new Error('切换功法响应不完整');
        }
        const row = value as Record<string, unknown>;

        if (row.skillType !== skillTypeName) {
          throw new Error('切换功法类型错误');
        }
        if (row.code === 'SHOW_LIST') {
          return {
            code: 'SHOW_LIST' as const,
            data: { typeSkillBooks: parseSkillBookSwitchOptions(row.options, skillTypeName as SkillBookSwitchOption['skillType']), skillTypeName }
          };
        }
        if (row.code !== 'OK') {
          throw new Error('切换功法响应不完整');
        }
        const result = parseSkillBookSwitchResponse(row.result);

        if (result.outcome === 'confirmation_required') {
          return { code: 'NEED_CONFIRM' as const, data: { actualSkillBookId: result.skillBook.id, message: result.confirmationMessage! } };
        }

        return {
          code: 'OK' as const,
          data: { result: { success: true, skillBook: result.skillBook, oldSkillBook: result.oldSkillBook, recoveryChanges: result.recoveryChanges } }
        };
      },
      parentNext,
      renderFailure
    ).catch(async () => {
      await renderFailure({ title: '', heading: '', text: '功法切换结果未获完整确认，请先核对当前功法、原比较与回执。', buttons: [], advice: [] });

      return { handled: true as const };
    });

    if (response.handled) {
      return;
    }
    const result = response.data;

    switch (result.code) {
      case 'SHOW_LIST': {
        void renderSkillSelectionList(message, isPrivate, bid, uid, result.data.typeSkillBooks, result.data.skillTypeName);

        return;
      }

      case 'NEED_CONFIRM': {
        const md = Format.createMarkdown();

        md.addText(`⚠️ ${result.data.message}`);
        md.addNewline().addText('尚未切换');
        md.addNewline();

        void message.send(
          FormatGui({
            isPrivate,
            bid,
            title: '',
            content: md,
            footer: [
              { label: '确认切换', command: `/切换${skillTypeName} ${result.data.actualSkillBookId} 确认` },
              { label: '返回我的功法', command: '/我的功法' }
            ]
          })
        );

        return;
      }

      case 'OK': {
        const { result: switchResult } = result.data;

        // 构建成功消息
        let successMessage = `✅ 切换成功\n功法：${switchResult.skillBook?.name}\n类型：${switchResult.skillBook?.skillType}`;

        // 如果替换了旧功法
        if (switchResult.oldSkillBook) {
          successMessage += `\n\n原功法：${switchResult.oldSkillBook.name} · 已学习`;
        }

        const sections = [{ lines: successMessage.split('\n') }, ...(switchResult.recoveryChanges?.length ? [{ lines: switchResult.recoveryChanges }] : [])];

        void message.send(
          buildBubble({
            isPrivate,
            bid,
            title: '',
            sections,
            footer: [
              ...(switchResult.oldSkillBook ? [{ label: '切回原功法', command: '/切换' + skillTypeName + ' ' + switchResult.oldSkillBook.id }] : []),
              { label: '查看我的功法', command: '/我的功法' }
            ]
          })
        );
      }
    }
  });
};

// 导出三种类型的切换处理器
export const switchBattleSkill = createSwitchHandler(SKILL_TYPE_MAP['战技']);
export const switchPassiveSkill = createSwitchHandler(SKILL_TYPE_MAP['被动技']);
export const switchMysticSkill = createSwitchHandler(SKILL_TYPE_MAP['神通']);

// 默认导出战技切换处理器
export default switchBattleSkill;
