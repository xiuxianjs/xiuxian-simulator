import { lessonFlow } from '@src/response/onboarding/telemetry';
import { routine } from '@src/response/taskPanel/routine';
import { trackAction } from '@src/analytics';
import { getRobotHomeOverview } from '@src/api/bot/robot-business';
import type { HomeNotificationItem, HomeNotificationType } from '@src/api/schemas/home-notification-query';
import App from '@src/response-apps/message/me/app';
import { assetContent, personalCenterContent } from './centerView';
import { selects } from '@src/response/config';
import { section } from '@src/response/presentation';
import { spiritPetBloodlineName } from '@src/response/spiritPet/statPresentation';
import { readSpiritPetPortrait } from '@src/api/bot/spirit-pet-portraits';
import compatibility from '@src/response/mwBan';
import { showOnboarding, showOnboardingRecovery } from '@src/response/onboarding/context';
import { checkEncounterAfterPanel } from '@src/response/onlineEncounter/afterPanel';
import { finishRobotBusiness, interceptTaskCompatibility } from '@src/response/robotBusiness';
import type { GameEvent } from '@src/types/event';
import { markdownButtonLabel } from '@src/utils/buttonLabel';
import { getCommandBusinessErrorMessage } from '@src/utils/commandError';
import { commandText } from '@src/utils/commandPrefix';
import { formatFullNumber } from '@src/utils/formatHelper';
import { addOptions, communityKeyboard, FormatGui } from '@src/utils/messageHelper';
import { measureTransportStage, measureTransportStageSync, transportCheckpoint } from '@src/utils/transportTiming';
import { useMessage } from '@src/utils/useMessage';
import { Format, logger, onResponse, useEvent } from 'alemonjs';

const notificationButtonMap: Record<Exclude<HomeNotificationType, 'UNREAD_NOTICE'>, { label: string; command: string }> = {
  UNREAD_EMAIL: { label: '📬待处理邮件', command: '/我的邮件' },
  PENDING_FRIEND: { label: '🤝新好友', command: '/好友申请' },
  PENDING_TEAM: { label: '⚔️新组队', command: '/队伍申请' },
  PENDING_GUILD: { label: '🏯新申请', command: '/宗门审核' },
  PENDING_COMPANION: { label: '💕新道侣', command: '/我的道侣' },
  UNREAD_ROBBERY: { label: '⚔️被打劫', command: '/打劫记录' },
  UNREAD_COUNTER_ATTACK: { label: '🔄被反击', command: '/打劫记录' },
  ACTIVE_BOUNTY_ON_ME: { label: '🎯被悬赏', command: '/悬赏榜' },
  MATURE_CAVE_PLOT: { label: '🌿灵田成熟', command: '/一键日常' },
  KILL_GOD: { label: '☠️杀神榜', command: '/煞气' },
  UNREAD_FLYMAIL: { label: '✉️未读飞信', command: '/飞信' },
  UNDELIVERED_NOTIFICATION: { label: '🔔未送达通知', command: '/我的通知' }
};

// Keep this aligned with MarkAllNotificationsRead. Requests, bounties and
// ripe plots are actionable badges, not messages cleared by marking as read.
const readable = new Set<HomeNotificationType>([
  'UNREAD_EMAIL',
  'UNREAD_NOTICE',
  'UNREAD_ROBBERY',
  'UNREAD_COUNTER_ATTACK',
  'UNREAD_FLYMAIL',
  'UNDELIVERED_NOTIFICATION'
]);

const appendButtons = (md: ReturnType<typeof Format.createMarkdown>, buttons: Array<{ label: string; command: string }>) => {
  buttons.forEach((button, index) => {
    if (index > 0) {
      md.addText(' ');
    }
    md.addButton(markdownButtonLabel(`${button.label}`), { data: commandText(button.command) });
  });
};

const toNotificationButton = (notification: HomeNotificationItem, canUseFifthLayerFeature: boolean) => {
  if (notification.type === 'UNREAD_NOTICE' || notification.count <= 0) {
    return [];
  }
  const button = notificationButtonMap[notification.type];

  return [
    {
      ...button,
      ...(notification.type === 'UNREAD_FLYMAIL' && !canUseFifthLayerFeature ? { command: '/飞信 队伍' } : {}),
      label: `${button.label} ${notification.type === 'KILL_GOD' ? '煞气' : ''}${notification.count}`
    }
  ];
};

/**
 * /我 — 游戏主页
 * 中文函数注释：
 * - 精准匹配后只请求一次，准入和主页业务都在后端完成。
 * - 无角色：静默结束。
 * - 有角色：展示角色概览与快捷操作按钮。
 */
export const showPlayerHome = (e: GameEvent, page: 'home' | 'center' | 'assets' = 'home') => measureTransportStage(
    'home.handler',
    async () => {
      transportCheckpoint('home.route.enter', e);
      const [message] = useMessage(undefined, 'navigation');
      const bid = e.UserId;
      const [, next] = useEvent();

      if (
        (await measureTransportStage('home.task.compatibility', () => interceptTaskCompatibility(e, next), e)) ||
        measureTransportStageSync('home.platform.compatibility', () => compatibility(e), e) !== true
      ) {
        return;
      }

      const validBid = measureTransportStageSync('home.identity.input', () => typeof bid === 'string' && bid.length > 0 && bid.trim() === bid, e);

      if (!validBid) {
        logger.error('平台身份缺失，无法加载个人信息');

        return;
      }

      try {
        const result = await measureTransportStage('home.api.total', () => getRobotHomeOverview(e), e);
        const response = await measureTransportStage('home.branch.dispatch', () => finishRobotBusiness(e, result, next), e);

        if (response.handled) {
          return;
        }
        const res = measureTransportStageSync('home.view.model', () => App(response.data), e);
        const contentMd = Format.createMarkdown();
        const isPrivate = e.isPrivate ?? false;

        if (res.code !== 'OK') {
          contentMd.addText(res.code === 'USER_NOT_FOUND' ? '未找到角色数据，请重新创建角色。' : '加载个人信息失败，请稍后再试。');

          void message.send(
            measureTransportStageSync(
              'home.bubble.error',
              () => FormatGui({
                  isPrivate,
                  bid,
                  title: '主页 - 我的信息',
                  content: contentMd,
                  footer: [{ label: '踏入仙途', command: '/踏入仙途' }]
                }),
              e
            )
          );

          return;
        }

        const header = [
          { ...routine, label: '日常' },
          { label: '待办', command: '/任务面板 待办' },
          { label: '天书', command: '/天书' },
          { label: '帮助', command: '/修仙帮助' }
        ];

        if (page !== 'home') {
          const assets = page === 'assets';

          await message.send(
            FormatGui({
              isPrivate,
              bid,
              title: assets ? '全部资产' : '个人中心',
              header,
              content: assets ? assetContent(res.data.centerBalances) : personalCenterContent(res.data, isPrivate),
              ...(assets ? {} : communityKeyboard()),
              footer: assets
                ? [
                    { label: '返回个人中心', command: '/个人中心' },
                    { label: '返回资料', command: '/我的资料' }
                  ]
                : [
                    [
                      { label: '返回', command: '/我的资料' },
                      { label: '资产', command: '/全部资产' },
                      { label: '设置', command: '/我的设置' },
                      { label: '安全', command: '/安全中心' }
                    ],
                    [
                      { label: '成就', command: '/我的成就' },
                      { label: '故事', command: '/我的故事' },
                      { label: '权益', command: '/我的权益' },
                      { label: '登录', command: '/登录' }
                    ]
                  ]
            })
          );

          return;
        }

        const portrait = response.data.spiritPetPortrait;
        const petImageUrl = portrait ? (await readSpiritPetPortrait(e, portrait.species, portrait.bloodline))?.url : undefined;
        const payload = measureTransportStageSync(
          'home.bubble.build',
          () => {
            const { data } = res;
            const isEarlyStarter = data.actions.isEarlyStarter;
            const pageTitle = data.profile.title !== '无' ? `主页 - ${data.profile.title}` : '主页 - 我的信息';

            const noticeButtons = data.notifications
              .flatMap(notification => toNotificationButton(notification, data.actions.canUseFifthLayerFeature))
              .filter(button => {
                if (button.command !== '/一键日常') {
                  return true;
                }
                contentMd.addText(button.label + ' · 点「日常」收获').addNewline();

                return false;
              });

            if (data.bannerImageUrl) {
              contentMd.addImage(data.bannerImageUrl, { width: 400, height: 100 });
              contentMd.addNewline();
            }

            if (data.notifications.some(notification => readable.has(notification.type) && notification.count > 0)) {
              noticeButtons.push({ label: '一键通知已读', command: '/一键通知已读' });
            }
            if (noticeButtons.length > 0) {
              const noticeMd = Format.createMarkdown();
              const unique = new Map<string, string>();

              for (const { command, label } of noticeButtons) {
                const previous = unique.get(command);

                unique.set(command, previous ? `${previous} · ${label}` : label);
              }
              appendButtons(
                noticeMd,
                Array.from(unique, ([command, label]) => ({ command, label }))
              );
              contentMd.addBlockquote(noticeMd);
            }

            const atmosphere = data.atmosphere;

            if (atmosphere.text) {
              contentMd.addText(`${atmosphere.kind === 'absence' ? '📜 ' : ''}${atmosphere.text}`);
              contentMd.addNewline();
            }

            // QQ 官方 Markdown 不支持 LaTeX 公式，月卡彩色道号会原样显示为 $\color{...}$ 乱码，统一按普通文本展示。
            contentMd.addText(`道号：${data.profile.name} `);
            addOptions(contentMd, [{ label: '状态', command: '/我的状态' }]);

            contentMd.addText(data.profile.mid ? `MID：${data.profile.mid} ` : `UID：${data.profile.uid} `);

            const socialButtons: { label: string; command: string }[] = [];

            if (data.actions.canAcceptApprentice) {
              socialButtons.push({ label: '拜师', command: `/拜师 ${data.actions.socialTargetUid}` });
            }
            if (!isEarlyStarter && data.actions.canUseMeridian) {
              socialButtons.push({ label: '比试', command: `/比试 ${data.actions.socialTargetUid}` });
            }
            if (data.actions.canUseRobberyLikePvp) {
              socialButtons.push({ label: '打劫', command: `/打劫 ${data.actions.socialTargetUid}` });
            }

            appendButtons(contentMd, socialButtons);
            contentMd.addNewline();

            if (data.actions.canUseFifthLayerFeature) {
              socialButtons.push({ label: '结交', command: `/结交 ${data.actions.socialTargetUid}` });
            }

            if (data.guildName !== undefined) {
              contentMd.addText(`宗门：${data.guildName ?? '无'}`);
              if (!isPrivate && data.guildName && data.guildId) {
                contentMd.addText(' ').addButton(markdownButtonLabel('加入'), { data: commandText(`/加入宗门 ${data.guildId}`), autoEnter: false });
              }
              contentMd.addNewline();
            }

            contentMd.addText(`战力：${data.stats.combatPower}`);

            appendButtons(contentMd, [
              { label: '对比', command: `/战力对比 ${data.actions.socialTargetUid}` },
              { label: '天赋', command: '/天赋' }
            ]);
            contentMd.addNewline();

            contentMd.addText(`境界：${data.stats.realmName} `);

            addOptions(contentMd, [{ label: '升级', command: '/我的境界' }, ...(data.actions.canUseSoulPath ? [{ label: '道途', command: '/元婴道途' }] : [])]);

            if (data.bodyTrainingRealm) {
              contentMd.addText(`炼体：${data.bodyTrainingRealm} `);
              addOptions(contentMd, [{ label: '升级', command: '/我的炼体', autoEnter: false }]);
            }

            contentMd.addText(`灵根：${data.stats.spiritRootTitle} `);
            addOptions(contentMd, [{ label: '升品', command: '/我的灵根' }]);

            const expBtns: { label: string; command: string }[] = [{ label: '✛', command: '/服用 聚灵丹 1' }];

            if (data.actions.canStoreGreenBottle) {
              expBtns.push({ label: '存储', command: '/小绿瓶存储' });
            }
            contentMd.addText(`修为：${data.stats.experienceText} `);

            addOptions(contentMd, expBtns);

            const resources = [
              { name: '元力', ...data.stats.qi },
              { name: '精力', ...data.stats.mental }
            ];

            if (data.cultivationVitality) {
              const { balance, cap, recoverText } = data.cultivationVitality;

              resources.push({ name: '气血', current: balance, cap, recoverText: balance < cap ? (recoverText ?? '') : '' });
            }
            for (const { name, current, cap, recoverText } of resources) {
              const amount = `${formatFullNumber(current)}/${formatFullNumber(cap)}`;

              contentMd.addText(`${name}：${amount}${recoverText ? ` ${recoverText}` : ''}`);
              addOptions(contentMd, [{ label: '✛', command: `/服用 ${name}丹 1` }]);
            }

            if (petImageUrl) {
              contentMd.addImage(petImageUrl, { width: 128, height: 128 }).addNewline();
            }
            if (portrait?.details) {
              const { name, realm, power, enhancement } = portrait.details;

              contentMd.addBlockquote(
                section({
                  lines: [
                    `名称：${name}`,
                    ...(realm !== undefined ? [`境界：${realm}`] : []),
                    `血脉：${spiritPetBloodlineName(portrait.bloodline)}${enhancement === undefined ? '' : ` +${enhancement}`}`,
                    ...(power !== undefined ? [`战力：${formatFullNumber(power)}`] : [])
                  ]
                })
              );
            }

            const footer = [
              [
                { label: '个人中心', command: '/个人中心' },
                { label: '充值', command: '/充值' },
                { label: '设置', command: '/我的设置' }
              ],
              [
                { label: '宗门', command: '/我的宗门' },
                { label: '洞府', command: '/我的洞府' },
                { label: '师门', command: '/我的师门' },
                { label: '道侣', command: '/我的道侣' }
              ],
              [
                { label: '背包', command: '/储物袋' },
                { label: '好友', command: '/我的好友' },
                { label: '组队', command: '/我的队伍' },
                { label: '更多', command: '/更多' }
              ]
            ];

            return FormatGui({
              isPrivate,
              bid,
              title: pageTitle,
              header,
              content: contentMd,
              footer: footer
            });
          },
          e
        );

        const sent = message.send(payload).then(receipts => {
          transportCheckpoint('home.panel.receipt', e);

          return receipts;
        });

        if (response.onboarding || response.onboardingPending) {
          await sent;
          try {
            if (e.uid) {
              trackAction(e.uid, 'onboarding_auto_resume', '教学/resume', response.onboarding ? 'success' : 'fail', response.onboarding?.version ?? 0, {
                ...lessonFlow,
                source: 'home',
                checkinAtMs: response.onboarding?.checkinAtMs,
                resumeFrom: response.onboarding?.resumeFrom,
                screen: response.onboarding?.screen ?? response.onboarding?.phase
              });
            }
            if (response.onboarding) {
              await showOnboarding(e, response.onboarding, '仙途未尽 · 已接续上次进度');
            } else {
              await showOnboardingRecovery(e, new Error('暂时无法核对引导进度。'));
            }
          } catch (error) {
            logger.warn('[onboarding] 主页已发送，接续提示发送失败', error);
          }
        }
        // An encounter is a separate business receipt, outside the home menu.
        await checkEncounterAfterPanel(e, 'profile', useMessage(e)[0], sent);
        transportCheckpoint('home.encounter.finished', e);
      } catch (error) {
        logger.error(error);
        const md = Format.createMarkdown();

        md.addText(getCommandBusinessErrorMessage(error) ?? '加载个人信息失败，请稍后再试。');
        void message.send(
          measureTransportStageSync(
            'home.bubble.error',
            () => FormatGui({
                isPrivate: e.isPrivate ?? false,
                bid,
                title: '主页 - 我的信息',
                content: md,
                footer: [{ label: '踏入仙途', command: '/踏入仙途' }]
              }),
            e
          )
        );
      }
    },
    e
  );

export default onResponse(selects, e => showPlayerHome(e));
