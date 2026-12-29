import { setTimeout as delay } from 'node:timers/promises';
import { beginGamePresentation } from '@src/utils/gamePresentation';
import type { GameEvent } from '../../types/event';
import { measureTransportStageSync } from '../../utils/transportTiming';
import type { HomeOverviewData } from '../schemas/player-overview';
import { BackendAPIError, requestBackend, writeContext } from './client';
import { createBackendReadRequestContext, createBackendRequestContext } from './context';
import type { BackendRequestContext } from './context';
import { businessInputFromEvent, capturePrivateTargetRecovery, parseRobotMiddlewareResult, type RobotMiddlewareResult } from './middleware-entry';
import { seedPresentationAccess } from './presentation-access-state';
import { validateHomeOverview } from './player-overview';
import { logger } from 'alemonjs';
import { trackTeachingReceipt } from '@src/analytics';
import { parseOnboarding, type OnboardingView } from './onboarding';

export type RobotBusinessFollowup = { springHint?: string; onboarding?: OnboardingView; onboardingPending?: boolean };

// Backoff for waiting on the caller's own in-flight idempotency reservation.
// The server holds it for the duration of one request (typically 2-3s here).
const inFlightRetryDelays = [1_000, 2_000, 3_000];

export type RobotBusinessResult<T = unknown> =
  | { success: false; branch: 'business' | 'middleware'; middleware: RobotMiddlewareResult }
  | { success: true; branch: 'middleware'; middleware: RobotMiddlewareResult }
  | ({ success: true; branch: 'business'; middleware: RobotMiddlewareResult; data: T } & RobotBusinessFollowup);

export type RobotBusinessOperation =
  | 'experience.overflow-confirm'
  | 'experience.overflow-snooze'
  | 'wanhuafang.command'
  | 'bodyTraining.overview'
  | 'bodyTraining.history'
  | 'bodyTraining.preview'
  | 'bodyTraining.action'
  | 'fishing.query'
  | 'fishing.contest-claim'
  | 'fishing.daily-supply'
  | 'fishing.preview'
  | 'fishing.purchase'
  | 'fishing.start-current'
  | 'fishing.renew-current'
  | 'fishing.use-net-current'
  | 'fishing.stop-current'
  | 'fishing.configure'
  | 'fishing.confirm'
  | 'fishing.pack-checkout'
  | 'base.forge-recipes'
  | 'base.alchemy-recipes'
  | 'base.grades'
  | 'base.equipment-types'
  | 'base.skill-types'
  | 'base.realms'
  | 'base.realm'
  | 'treasures.overview'
  | 'treasures.catalog'
  | 'treasures.merchant'
  | 'treasures.merchant-exchange'
  | 'treasures.operation-status'
  | 'treasures.preview'
  | 'treasures.confirm'
  | 'treasures.daily-packs'
  | 'treasures.daily-pack-free-preview'
  | 'treasures.daily-pack-free-confirm'
  | 'ancient-relics.overview'
  | 'spirit-vein.overview'
  | 'spirit-vein.calendar'
  | 'alchemy.v2'
  | 'onboarding.view'
  | 'onboarding.action'
  | 'onboarding.exit'
  | 'daily-fortune.claim'
  | 'online-encounter.check'
  | 'online-encounter.pending'
  | 'online-encounter.claim'
  | 'forge.order-preview'
  | 'forge.order-create'
  | 'forge.orders'
  | 'forge.order-accept'
  | 'forge.order-cancel'
  | 'forge.overview'
  | 'forge.preview'
  | 'forge.confirm'
  | 'forge.advance'
  | 'forge.history'
  | 'forge.learn'
  | 'realm.breakthrough'
  | 'realm.promotion'
  | 'meditation.boost-options'
  | 'meditation.start'
  | 'meditation.end'
  | 'meridians.view'
  | 'meridians.pulse'
  | 'seclusion.command'
  | 'seclusion.end'
  | 'green-bottle.capacity'
  | 'green-bottle.store'
  | 'peiyuan.confirm'
  | 'peiyuan.quick'
  | 'mingwu.confirm'
  | 'lootboxes.open'
  | 'items.consume'
  | 'soul-artifacts.refine'
  | 'soul-artifacts.refine-empty'
  | 'items.detail'
  | 'shops.list'
  | 'shops.purchase'
  | 'tribulation.command'
  | 'tribulation.public'
  | 'account.register'
  | 'account.group-benefit'
  | 'talents.query'
  | 'fate.command'
  | 'spirit-root.query'
  | 'spirit-root.materials'
  | 'spirit-root.preview'
  | 'spirit-root.feed'
  | 'spirit-root.promote'
  | 'guide.continue'
  | 'guide.skip'
  | 'guide.enter'
  | 'tasks.continue'
  | 'navigation.strategy'
  | 'navigation.more'
  | 'navigation.help'
  | 'notifications.group-enable'
  | 'notifications.group-disable'
  | 'battle-templates.list'
  | 'battle-templates.save'
  | 'battle-templates.apply'
  | 'battle-templates.delete'
  | 'soul-path.choose-preview'
  | 'soul-path.switch-preview'
  | 'soul-path.advance-preview'
  | 'soul-path.reroll-preview'
  | 'soul-path.compare'
  | 'soul-path.confirm'
  | 'soul-path.nurture'
  | 'soul-path.supply'
  | 'soul-path.state'
  | 'attributes.panel'
  | 'task-panel.view'
  | 'recharge.weekly-rebate-claim'
  | 'recharge.newcomer-claim'
  | 'recharge.first-claim'
  | 'recharge.first-info'
  | 'recharge.newcomer-info'
  | 'recharge.weekly-info'
  | 'recharge.catalog'
  | 'recharge.periodic-packs'
  | 'recharge.periodic-pack-reset'
  | 'tasks.settings'
  | 'tasks.alias'
  | 'tasks.clear'
  | 'tasks.cancel'
  | 'tasks.skip'
  | 'tasks.start'
  | 'tasks.overview'
  | 'account.bind-phone'
  | 'account.login'
  | 'account.security-center'
  | 'peiyuan.cancel'
  | 'world-milestones.view'
  | 'world-milestones.claim-all'
  | 'sponsor.status'
  | 'sponsor.payment-create'
  | 'sponsor.payment-state'
  | 'sponsor.payment-timeout'
  | 'normal.payment-create'
  | 'normal.payment-gift'
  | 'normal.payment-state'
  | 'normal.payment-timeout'
  | 'storyline.state'
  | 'storyline.choice'
  | 'storyline.challenge'
  | 'storyline.sweep'
  | 'storyline.catalog'
  | 'storyline.chests-claim'
  | 'storyline.chests-claim-all'
  | 'leaderboard.storyline'
  | 'leaderboard.menu'
  | 'storage.soul-artifacts'
  | 'storage.equipment'
  | 'storage.skill-books'
  | 'storage.profession-tools'
  | 'storage.lootboxes'
  | 'storage.menu'
  | 'storage.search'
  | 'storage.props'
  | 'storage.materials'
  | 'notifications.history'
  | 'notifications.history-delivered'
  | 'notifications.mark-all-read'
  | 'realm.overview'
  | 'soul-artifacts.wash'
  | 'soul-artifacts.wash-prepare-reference'
  | 'soul-artifacts.wash-decide-reference'
  | 'soul-artifacts.detail'
  | 'soul-artifacts.info'
  | 'soul-artifacts.upgrade'
  | 'soul-artifacts.grade-upgrade'
  | 'soul-artifacts.grade-synthesis-preview'
  | 'soul-artifacts.grade-synthesis-confirm'
  | 'recycle.command'
  | 'soul-artifacts.unequip'
  | 'soul-artifacts.separation-preview'
  | 'soul-artifacts.separation-confirm'
  | 'soul-artifacts.replacement-preview'
  | 'soul-artifacts.replacement-confirm'
  | 'soul-artifacts.wash-confirm'
  | 'soul-artifacts.wash-cancel'
  | 'storage.lock'
  | 'storage.unlock'
  | 'skill-books.wudao'
  | 'skill-books.reroll'
  | 'skill-books.reroll-prepare-reference'
  | 'skill-books.reroll-decide-reference'
  | 'skill-books.reset'
  | 'skill-books.reset-preview-reference'
  | 'skill-books.reset-confirm-reference'
  | 'skill-books.batch-upgrade'
  | 'skill-books.upgrade-with-discount'
  | 'skill-books.switch'
  | 'skill-books.detail'
  | 'skill-books.proficiency'
  | 'skill-books.unequip'
  | 'skill-books.learned'
  | 'skill-books.hidden'
  | 'skill-books.batch-learn'
  | 'skill-books.batch-decompose-query'
  | 'skill-books.batch-decompose'
  | 'skill-books.batch-decompose-prepare-reference'
  | 'skill-books.batch-decompose-confirm-reference'
  | 'equipment.batch-decompose-query'
  | 'equipment.batch-decompose'
  | 'equipment.batch-decompose-prepare-reference'
  | 'equipment.batch-decompose-confirm-reference'
  | 'equipment.upgrade'
  | 'equipment.refine'
  | 'equipment.decompose'
  | 'equipment.equipped'
  | 'equipment.detail'
  | 'equipment.unequip-one'
  | 'equipment.unequip-instance'
  | 'equipment.auto-equip'
  | 'equipment.equip'
  | 'skill-books.decompose'
  | 'skill-books.learn'
  | 'skill-books.hide'
  | 'skill-books.show'
  | 'titles.overview'
  | 'titles.activate'
  | 'titles.deactivate'
  | 'achievements.overview'
  | 'achievements.category'
  | 'achievements.all'
  | 'achievements.completed'
  | 'achievements.combat-power'
  | 'achievements.claim-all'
  | 'achievements.claim-combat-power'
  | 'settings.overview'
  | 'settings.hide-profile'
  | 'settings.friend-team-approval'
  | 'settings.team-invites'
  | 'settings.team-dungeon-energy'
  | 'settings.meditation-auto-boost'
  | 'settings.dungeon-battle-mode'
  | 'settings.team-auto-accept-invite'
  | 'settings.spirit-crystal-confirmation'
  | 'settings.dao-crystal-confirmation'
  | 'settings.experience-overflow-confirmation'
  | 'themes.overview'
  | 'themes.activate'
  | 'themes.deactivate'
  | 'themes.ink-mode'
  | 'profile.rename'
  | 'profile.rename-preview'
  | 'profile.rename-confirm'
  | 'profile.rename-cancel'
  | 'profile.gender'
  | 'profile.signature'
  | 'profile.view'
  | 'profile.loadout'
  | 'profile.powerComparison'
  | 'profession.replace-tool'
  | 'profession.dashboard'
  | 'cave.overview'
  | 'profession.lingzhi-guide'
  | 'cave.logs'
  | 'cave.view'
  | 'cave.nearby'
  | 'cave.visit'
  | 'cave.cultivate'
  | 'cave.plant'
  | 'cave.water'
  | 'cave.worm'
  | 'cave.weed'
  | 'cave.harvest'
  | 'cave.upgrade'
  | 'cave.accelerate'
  | 'cave.collaborate'
  | 'cave.steal'
  | 'cave-formations.list'
  | 'cave-formations.activate'
  | 'cave-formations.remove'
  | 'leaderboard.alchemy'
  | 'leaderboard.forge'
  | 'leaderboard.baolu'
  | 'leaderboard.herbalist'
  | 'leaderboard.newcomers'
  | 'leaderboard.spirit-war'
  | 'leaderboard.guild-power'
  | 'leaderboard.guild-elite'
  | 'leaderboard.guild-level'
  | 'leaderboard.guild-prestige'
  | 'leaderboard.guild-wealth'
  | 'leaderboard.guild-vein'
  | 'leaderboard.guild-activity'
  | 'leaderboard.guild-growth'
  | 'leaderboard.guild-story'
  | 'leaderboard.spar'
  | 'leaderboard.merchants'
  | 'leaderboard.spirit-stone'
  | 'leaderboard.spirit-crystal'
  | 'companion.propose'
  | 'companion.gift'
  | 'companion.shop-purchase'
  | 'companion.dual-cultivation'
  | 'vitality.command'
  | 'companion.claim-daily'
  | 'companion.claim-month-card'
  | 'companion.oath-prepare-reference'
  | 'companion.oath-confirm-reference'
  | 'companion.upgrade-oath'
  | 'companion.accept'
  | 'companion.reject'
  | 'companion.breakup'
  | 'companion.info'
  | 'companion.tasks'
  | 'companion.gift-records'
  | 'flymail.home'
  | 'flymail.send'
  | 'flymail.reply'
  | 'flymail.guild-subscription'
  | 'flymail.master-subscription'
  | 'flymail.mute'
  | 'flymail.unmute'
  | 'leaderboard.realm'
  | 'leaderboard.realm-region'
  | 'leaderboard.popularity'
  | 'popularity.like'
  | 'leaderboard.spirit-pet-power'
  | 'leaderboard.battle'
  | 'leaderboard.battle-realm'
  | 'leaderboard.battle-region'
  | 'battle.log'
  | 'pvp.robbery'
  | 'pvp.robbery.triple'
  | 'pvp.counter-attack'
  | 'pvp.spar'
  | 'spirit-pet.pasture'
  | 'spirit-pet.profession'
  | 'spirit-pet.select'
  | 'spirit-pet.detail'
  | 'spirit-pet.storage'
  | 'spirit-pet.history'
  | 'spirit-pet.collection'
  | 'spirit-pet.move'
  | 'spirit-pet.move-out-preview'
  | 'spirit-pet.move-out-confirm'
  | 'spirit-pet.preview-exit'
  | 'spirit-pet.replacement-options'
  | 'spirit-pet.replacement-preview'
  | 'spirit-pet.replacement-confirm'
  | 'spirit-pet.growth-preview'
  | 'spirit-pet.growth-confirm'
  | 'spirit-pet.play'
  | 'spirit-pet.name-preview'
  | 'spirit-pet.name-confirm'
  | 'spirit-pet.bestiary'
  | 'spirit-pet.market-sellable'
  | 'spirit-pet.market-listing-preview'
  | 'spirit-pet.market-listing-confirm'
  | 'spirit-pet.loadout-overview'
  | 'spirit-pet.loadout-candidates'
  | 'spirit-pet.loadout-begin'
  | 'spirit-pet.loadout-confirm'
  | 'spirit-pet.loadout-clear'
  | 'spirit-pet.training-options'
  | 'spirit-pet.training-preview'
  | 'spirit-pet.feed-plan'
  | 'spirit-pet.feed-plan-save'
  | 'spirit-pet.feed-plan-preview'
  | 'spirit-pet.training-confirm'
  | 'spirit-pet.encounter-page'
  | 'spirit-pet.claim'
  | 'spirit-pet.claim-page'
  | 'spirit-pet.abandon-preview'
  | 'spirit-pet.abandon-confirm'
  | 'scarecrow.challenge'
  | 'scarecrow.loadout-view'
  | 'scarecrow.loadout-save'
  | 'scarecrow.loadout-challenge'
  | 'pvp.records'
  | 'pvp.pk-targets'
  | 'shop-raid.board'
  | 'shop-raid.crew'
  | 'status-effects.list'
  | 'shop-raid.guard'
  | 'shop-raid.team'
  | 'shop-raid.team-share'
  | 'shop-raid.participation'
  | 'shop-raid.close'
  | 'shop-raid.solo'
  | 'shop-raid.guard-preview'
  | 'shop-raid.solo-status'
  | 'pvp.pursuit-board'
  | 'pvp.pursuit-fight'
  | 'pvp.pursuit-fight-preview'
  | 'pvp.pursuit-publish'
  | 'pvp.pursuit-publish-preview'
  | 'pvp.pk-hiding'
  | 'pvp.pk-hide'
  | 'pvp.pk-history'
  | 'pvp.pk-report'
  | 'pvp.pk-replay'
  | 'pvp.sha-qi'
  | 'pvp.enemies'
  | 'pvp.kill-god-ranking'
  | 'pvp.kill-god-title-claim'
  | 'bounty.publish'
  | 'bounty.list'
  | 'bounty.accept'
  | 'bounty.claim'
  | 'player-shop.visit'
  | 'player-shop.list'
  | 'player-shop.mine'
  | 'player-shop.ranking'
  | 'player-shop.rename'
  | 'player-shop.description'
  | 'market.sell'
  | 'market.purchase'
  | 'market.cancel'
  | 'market.browse'
  | 'market.fish-detail'
  | 'market.my-listings'
  | 'market.records'
  | 'market.credibility'
  | 'secret-realm.challenge'
  | 'secret-realm.claim'
  | 'secret-realm.home'
  | 'secret-realm.list'
  | 'secret-realm.view'
  | 'tianshu.content'
  | 'tianshi-baolu.panel'
  | 'personal-history.story'
  | 'personal-history.memories'
  | 'activity.hub'
  | 'activity.spring'
  | 'newcomer-activity.overview'
  | 'newcomer-activity.claim-task'
  | 'encyclopedia.browse'
  | 'encyclopedia.detail'
  | 'glossary.apply'
  | 'glossary.upsert'
  | 'glossary.delete'
  | 'glossary.query'
  | 'glossary.category'
  | 'feedback.compose'
  | 'feedback.detail'
  | 'feedback.mine'
  | 'activity-points.daily'
  | 'activity-points.weekly'
  | 'activity-points.claim-daily'
  | 'activity-points.claim-weekly'
  | 'activity-points.claim-all'
  | 'activity-points.claim-all-daily'
  | 'activity-points.claim-all-weekly'
  | 'membership.rights'
  | 'membership.privileges'
  | 'membership.claim-month-card'
  | 'team-match.snapshot'
  | 'team-match.cancel'
  | 'team-match.start-mainline'
  | 'team-match.start-dungeon'
  | 'native-comeback.overview'
  | 'native-comeback.claim'
  | 'referral.bind'
  | 'referral.claim'
  | 'referral.code'
  | 'referral.rules-count'
  | 'referral.rules-realm'
  | 'referral.rules-vip'
  | 'referral.invitees'
  | 'gift-codes.hub'
  | 'gift-codes.redeem'
  | 'emails.delete'
  | 'emails.delete-all'
  | 'emails.claim'
  | 'emails.claim-all'
  | 'emails.list'
  | 'emails.detail'
  | 'dungeon.challenge'
  | 'dungeon.sweep'
  | 'dungeon.sweep-free'
  | 'dungeon.sweep-free-detailed'
  | 'dungeon.catalog'
  | 'dungeon.detail'
  | 'demon-tower.challenge'
  | 'demon-tower.buff'
  | 'demon-tower.reset'
  | 'demon-tower.sweep'
  | 'demon-tower.info'
  | 'demon-tower.ranking'
  | 'world-boss.challenge'
  | 'world-boss.reward-claim'
  | 'world-boss.info'
  | 'world-boss.ranking'
  | 'world-boss.rewards'
  | 'competition.challenge'
  | 'competition.reward-claim'
  | 'competition.bet'
  | 'competition.follow-bet'
  | 'competition.member-add'
  | 'competition.apply'
  | 'competition.member-remove'
  | 'competition.position-adjust'
  | 'competition.team-clear'
  | 'competition.home'
  | 'competition.candidates'
  | 'competition.promotion-teams'
  | 'competition.bets'
  | 'competition.battles'
  | 'competition.battle-detail'
  | 'guild.training-overview'
  | 'guild.training-upgrade'
  | 'guild.home'
  | 'guild.rivalry'
  | 'guild.list'
  | 'guild.shop'
  | 'guild.shop-refresh'
  | 'guild.shop-exchange'
  | 'guild.storyline-challenge'
  | 'guild.storyline-home'
  | 'guild.storyline-records'
  | 'guild.storyline-claim'
  | 'guild.red-packet-send'
  | 'guild.red-packets'
  | 'guild.my-red-packets'
  | 'guild.red-packet-claim'
  | 'guild.red-packet-recycle'
  | 'guild.upgrade-level'
  | 'guild.upgrade-vein'
  | 'guild.upgrade-shop'
  | 'guild.dissolve'
  | 'guild.impeach'
  | 'guild.create'
  | 'guild.apply'
  | 'guild.kick'
  | 'guild.leave'
  | 'guild.leave-cancel'
  | 'guild.leader-leave'
  | 'guild.role-appoint'
  | 'guild.role-resign'
  | 'guild.role-options'
  | 'guild.leadership-transfer'
  | 'guild.transfer-candidates-reference'
  | 'guild.transfer-prepare-reference'
  | 'guild.transfer-confirm-reference'
  | 'guild.application-cancel'
  | 'guild.application-approve'
  | 'guild.application-reject'
  | 'guild.members'
  | 'guild.review-applications'
  | 'guild.logs'
  | 'guild.my-applications'
  | 'guild.auto-refresh'
  | 'guild.min-realm'
  | 'guild.rename'
  | 'guild.intro-set'
  | 'guild.notice-set'
  | 'guild.essence-add'
  | 'guild.essence-remove'
  | 'guild.notice'
  | 'guild.intro'
  | 'guild.essences'
  | 'guild.worship'
  | 'guild.mining'
  | 'guild.checkin'
  | 'guild.daily'
  | 'guild.weekly'
  | 'guild.milestone-claim'
  | 'guild.milestone-claim-all'
  | 'guild.stipend-claim'
  | 'checkin.daily'
  | 'checkin.newcomer'
  | 'checkin.celestial'
  | 'checkin.hub'
  | 'checkin.routine'
  | 'checkin.view'
  | 'checkin.newcomer-login'
  | 'tianjiao.leaderboard'
  | 'tianjiao.rewards'
  | 'tianjiao.challenge'
  | 'ranking.challenge'
  | 'ranking.batch-challenge'
  | 'ranking.sweep'
  | 'ranking.claim-first'
  | 'ranking.claim-monthly'
  | 'ranking.overview'
  | 'ranking.first-rewards'
  | 'ranking.monthly-rewards'
  | 'master.apply'
  | 'master.title-claim'
  | 'master.teach'
  | 'master.teach-all'
  | 'master.bless-all'
  | 'master.gift-all'
  | 'cave.tend-all'
  | 'cave.companion-tend-all'
  | 'master.bless'
  | 'master.gift'
  | 'master.expel'
  | 'master.binding-accept'
  | 'master.graduation-accept'
  | 'master.graduation-reject'
  | 'master.info'
  | 'master.ranking'
  | 'master.lineage'
  | 'master.graduation-apply'
  | 'master.rebel'
  | 'teams.invite'
  | 'teams.kick'
  | 'teams.create'
  | 'teams.leave'
  | 'teams.disband'
  | 'teams.apply'
  | 'teams.invitation-accept'
  | 'teams.application-approve'
  | 'teams.application-reject'
  | 'teams.realm'
  | 'teams.position'
  | 'teams.leadership'
  | 'teams.invitation-cancel'
  | 'teams.invitation-reject'
  | 'teams.application-cancel'
  | 'teams.overview'
  | 'teams.info'
  | 'teams.list'
  | 'teams.applications'
  | 'teams.my-applications'
  | 'teams.invitations'
  | 'teams.battle-records'
  | 'teams.battle-detail'
  | 'friends.request'
  | 'friends.remove'
  | 'friends.accept'
  | 'friends.reject'
  | 'friends.block'
  | 'friends.unblock'
  | 'friends.overview'
  | 'friends.requests'
  | 'friends.blocklist'
  | 'friends.settings'
  | 'friends.settings-update'
  | 'friends.random';

// These exact entries live in publicXiuxian before the local game middleware.
export function isRobotPublicEntry(operation: RobotBusinessOperation): boolean {
  return (
    operation === 'account.register' ||
    operation === 'navigation.strategy' ||
    operation === 'navigation.more' ||
    operation === 'navigation.help' ||
    operation === 'glossary.query' ||
    operation === 'glossary.category' ||
    operation === 'tianshu.content'
  );
}

export async function requestRobotBusiness<T>(
  event: GameEvent,
  operation: RobotBusinessOperation,
  args: Record<string, unknown>,
  decode: (data: unknown, uid: number) => T,
  request?: BackendRequestContext
): Promise<RobotBusinessResult<T>> {
  await beginGamePresentation(event);
  const input = businessInputFromEvent(event);

  if (operation === 'account.bind-phone') {
    input.messageText = '/绑定手机';
  }

  // A native group can also carry a private reply address. Keep that
  // address while using only the native group ID for candidate ordering.
  if (operation === 'account.register' && event.Platform === 'qq-bot' && event.Target?.scope === 'group') {
    args = { ...args, qqGroup: true };
    input.channelId = event.Target.targetId;
  }
  const suggestsTargets = args.suggestTargets === true;

  if (suggestsTargets) {
    delete input.channelId;
  }
  if (
    event.Target?.scope === 'group' &&
    (suggestsTargets || operation === 'activity.spring' || operation === 'daily-fortune.claim' || operation === 'wanhuafang.command')
  ) {
    input.channelId = event.Target.targetId;
  }
  // Old servers ignore the header but reject unknown operation arguments.
  // Expose continues to request the complete contracts.
  const errandsBubble = operation === 'task-panel.view' && args.tab === '待办' && args.bubbleOnly === true;
  const bossBubble = operation === 'world-boss.challenge' && args.bubbleOnly === true;
  const towerBatchBubble = operation === 'ranking.batch-challenge' && args.bubbleOnly === true;
  const dailyBubble = operation === 'checkin.routine' && args.bubbleOnly === true;
  const meditationBubble = (operation === 'meditation.start' || operation === 'meditation.end') && args.bubbleOnly === true;

  const petBubble = args.bubbleOnly === true &&
    [
      'spirit-pet.move', 'spirit-pet.move-out-confirm', 'spirit-pet.replacement-confirm', 'spirit-pet.select',
      'spirit-pet.claim', 'spirit-pet.claim-page', 'spirit-pet.abandon-confirm',
      'spirit-pet.play', 'spirit-pet.growth-confirm', 'spirit-pet.training-confirm'
    ].includes(operation);

  if (bossBubble || towerBatchBubble || errandsBubble || dailyBubble || meditationBubble || petBubble) {
    args = { ...args };
    delete args.bubbleOnly;
  }
  const pasture = operation === 'spirit-pet.pasture' && args.pageOnly === true
    ? (args.page === undefined ? 'v1/home' : `v1/${Number(args.page)}/${Number(args.bloodline ?? 0)}`)
    : '';

  if (pasture) {
    args = { ...args };
    delete args.pageOnly;
    delete args.page;
    delete args.bloodline;
  }

  const masterView = operation === 'master.info' && typeof args.masterView === 'string' ? args.masterView : undefined;

  if (masterView !== undefined) {
    args = { ...args };
    delete args.masterView;
  }

  const treasureView = operation === 'treasures.overview' && typeof args.treasureView === 'string' ? args.treasureView : undefined;

  if (treasureView !== undefined) {
    args = { ...args };
    delete args.treasureView;
  }

  const storylinePage = operation === 'guild.storyline-home' && (args.pageOnly === 'home' || args.pageOnly === 'rewards') ? args.pageOnly : undefined;
  const benefitPage = operation === 'account.group-benefit' && args.pageOnly === true;

  const storagePage = args.pageOnly === true &&
    ['storage.props', 'storage.materials', 'spirit-pet.storage', 'spirit-pet.collection', 'spirit-pet.history', 'spirit-pet.market-sellable', 'spirit-pet.encounter-page', 'spirit-pet.replacement-options', 'spirit-pet.abandon-preview'].includes(operation);

  const petLoadoutPage = (operation === 'spirit-pet.loadout-overview' || operation === 'spirit-pet.loadout-candidates') && args.pageOnly === true;
  const proposalPage = operation === 'companion.propose' && args.mode === 'friends' && args.pageOnly === true;
  const listPage = args.pageOnly === true &&
    ['teams.invitations', 'teams.applications', 'teams.my-applications', 'guild.members', 'guild.red-packets', 'guild.my-red-packets', 'friends.requests', 'friends.blocklist', 'titles.overview', 'leaderboard.popularity', 'leaderboard.realm', 'leaderboard.realm-region', 'master.ranking', 'player-shop.ranking'].includes(operation);
  const requestedPage = petLoadoutPage || listPage || proposalPage ? Number(args.page) : 0;

  if (storylinePage || benefitPage || storagePage || petLoadoutPage || listPage || proposalPage) {
    args = { ...args };
    delete args.pageOnly;
    // Guild roster already accepted a page before the optional QQ header.
    if ((listPage && operation !== 'guild.members') || (petLoadoutPage && operation === 'spirit-pet.loadout-overview')) {
      delete args.page;
    }
  }
  const parameters = {
    ...(treasureView ? { headers: { 'X-QQ-Treasure-View': `v1/${treasureView}` } } : {}),
    ...(masterView || petBubble ? { headers: { [masterView ? 'X-QQ-Master-Info' : 'X-QQ-Pet-Bubble']: masterView ?? 'v1' } } : {}),
    ...(towerBatchBubble || bossBubble ? { headers: { [bossBubble ? 'X-QQ-World-Boss' : 'X-QQ-Tower-Batch']: 'v1' } } : {}),
    ...(dailyBubble || errandsBubble ? { headers: { [dailyBubble ? 'X-QQ-Daily-Routine' : 'X-QQ-Errands']: 'v1' } } : {}),
    ...(pasture || meditationBubble ? { headers: { [pasture ? 'X-QQ-Pet-Pasture' : 'X-QQ-Meditation-Bubble']: pasture || 'v1' } } : {}),
    ...(storagePage || benefitPage ? { headers: { [storagePage ? 'X-QQ-Storage-Page' : 'X-QQ-Benefit-Page']: 'v1' } } : {}),
    ...(storylinePage ? { headers: { 'X-QQ-Guild-Storyline': `v1/${storylinePage}` } as Record<string, string> } : {}),
    ...(Number.isSafeInteger(requestedPage) && requestedPage > 0
      ? { headers: { [listPage || proposalPage ? 'X-QQ-List-Page' : 'X-QQ-Pet-Loadout-Page']: `v1/${requestedPage}` } }
      : {}),
    path: { operation },
    body: { ...input, arguments: args },
    ...writeContext(
      request ??
        (operation === 'shop-raid.board' ||
        operation === 'checkin.view' ||
        operation === 'storyline.state' ||
        operation === 'sponsor.payment-state' ||
        operation === 'normal.payment-state'
          ? createBackendReadRequestContext()
          : createBackendRequestContext(
              event,
              operation === 'sponsor.payment-timeout' || operation === 'normal.payment-timeout'
                ? operation
                : operation.startsWith('onboarding.') || operation.startsWith('shop-raid.')
                  ? operation
                  : undefined
            ))
    )
  };

  const originalRecovery = capturePrivateTargetRecovery(event, input);
  const parse = (value: unknown, recovery: ReturnType<typeof capturePrivateTargetRecovery>) => {
    const parsed = parseRobotBusinessEnvelope(value, event.UserId, decode, isRobotPublicEntry(operation));

    trackTeachingReceipt(value, parsed.middleware.identity.account.playerId);
    recovery?.record(parsed.middleware);

    return parsed;
  };
  let result: unknown;

  try {
    result = await requestBackend(event.UserId, 'post_v2_robot_business_operation', parameters);
  } catch (error) {
    // A duplicate platform delivery, or a replay while the first request is still
    // running, hits the server reservation for this same message and answers 409
    // IDEMPOTENCY_IN_PROGRESS. The original call is about to commit its result, so
    // wait for it with the same key instead of surfacing 操作未完成 to the player.
    if (error instanceof BackendAPIError && error.code === 'IDEMPOTENCY_IN_PROGRESS') {
      for (let attempt = 0; ; attempt++) {
        if (attempt >= inFlightRetryDelays.length) {
          throw error;
        }
        await delay(inFlightRetryDelays[attempt]);
        try {
          const recovery = capturePrivateTargetRecovery(event, input);
          const result = await requestBackend(event.UserId, 'post_v2_robot_business_operation', parameters);

          return parse(result, recovery);
        } catch (retryError) {
          // Only keep waiting on the caller's own in-flight reservation. Any other
          // failure, including key reuse, keeps its original status.
          if (!(retryError instanceof BackendAPIError) || retryError.code !== 'IDEMPOTENCY_IN_PROGRESS') {
            throw retryError;
          }
        }
      }
    }
    const recoverable =
      operation === 'pvp.robbery.triple' ||
      operation === 'skill-books.batch-decompose' ||
      operation === 'skill-books.batch-decompose-confirm-reference' ||
      (operation === 'cave.accelerate' && args.mode === 'all' && args.accelerator === 'ripen');

    if (!recoverable || !(error instanceof BackendAPIError) || (error.code !== 'SDK_TIMEOUT' && error.status !== 504)) {
      throw error;
    }
    // Only query the original operation. The write route is never called again.
    for (const wait of [0, 500, 1500]) {
      if (wait) {
        await delay(wait);
      }
      try {
        const recovery = capturePrivateTargetRecovery(event, input);
        const result = await requestBackend(event.UserId, 'post_v2_robot_business_receipt', { ...parameters, timeoutMs: 1500 });

        return parse(result, recovery?.scope === originalRecovery?.scope ? originalRecovery : undefined);
      } catch (lookupError) {
        if (!(lookupError instanceof BackendAPIError) || lookupError.code !== 'ROBOT_RECEIPT_NOT_READY') {
          break;
        }
      }
    }
    throw new BackendAPIError('暂未查到本次回执。', 'ROBOT_RECEIPT_UNAVAILABLE');
  }

  return parse(result, originalRecovery);
}

// All combined business APIs share branch validation; each API still validates
// its own business payload, using the identity resolved in this same request.
export function parseRobotBusinessEnvelope<T>(
  value: unknown,
  bid: string,
  decode: (data: unknown, uid: number) => T,
  publicRead = false
): RobotBusinessResult<T> {
  const invalid = (): never => {
    throw new BackendAPIError('机器人业务响应不完整', 'SDK_INVALID_RESPONSE');
  };

  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return invalid();
  }
  const result = value as Record<string, unknown>;

  if (typeof result.success !== 'boolean' || !['business', 'middleware'].includes(String(result.branch))) {
    return invalid();
  }
  const middleware = parseRobotMiddlewareResult(result.middleware, bid, false, publicRead);

  if (middleware.resourceSettlement !== undefined) {
    return invalid();
  }
  if (!result.success) {
    if (
      result.data !== undefined ||
      !((result.branch === 'middleware' && middleware.outcome === 'reject') || (result.branch === 'business' && middleware.outcome === 'allow'))
    ) {
      return invalid();
    }

    return { success: false, branch: result.branch, middleware };
  }
  if (result.branch === 'middleware') {
    if (middleware.reason === 'TASK_ERROR' || (middleware.outcome === 'allow' && middleware.reason !== 'UNREGISTERED') || result.data !== undefined) {
      return invalid();
    }

    return { success: true, branch: 'middleware', middleware };
  }
  const uid = middleware.identity.account.playerId;

  if (middleware.outcome !== 'allow' || (uid === null && !publicRead)) {
    return invalid();
  }

  // Public entries may complete without an existing actor; identity.playerId stays null.
  const data = decode(result.data, uid ?? 0);
  const followup: RobotBusinessFollowup = {};

  if (typeof result.springHint === 'string' && /^新春：[一-龥， ·]{1,64}$/u.test(result.springHint)) {
    followup.springHint = result.springHint;
  }

  if (result.onboardingPending !== undefined && result.onboardingPending !== false) {
    followup.onboardingPending = true;
  }
  if (result.onboarding !== undefined && !followup.onboardingPending) {
    try {
      const view = parseOnboarding(result.onboarding);

      if (!['active', 'soft', 'completed'].includes(view.status)) {
        throw new Error('结算后的指引状态无效');
      }
      followup.onboarding = view;
    } catch (error) {
      // The core result already validates. Never discard a committed receipt
      // or suggest replaying the write because optional guidance is malformed.
      logger.warn('[onboarding] 结算后的指引无法解析，保留实际业务回执', error);
      followup.onboardingPending = true;
    }
  }

  return { success: true, branch: 'business', middleware, data, ...followup };
}

export function parseRobotBusinessResult(value: unknown, bid: string): RobotBusinessResult<HomeOverviewData> {
  return parseRobotBusinessEnvelope(value, bid, (data, uid) => validateHomeOverview(data as HomeOverviewData, uid));
}

// One call, with neither a UID lookup nor a fallback to a second endpoint.
export async function getRobotHomeOverview(event: GameEvent): Promise<RobotBusinessResult<HomeOverviewData>> {
  const input = measureTransportStageSync(
    'home.api.input',
    () => ({
      body: businessInputFromEvent(event),
      ...writeContext(createBackendRequestContext(event))
    }),
    event
  );
  const bid = event.UserId;
  const recovery = capturePrivateTargetRecovery(event, input.body);
  const result = await requestBackend(bid, 'post_v2_robot_home_overview', input);
  const parsed = measureTransportStageSync('home.response.validate', () => parseRobotBusinessResult(result, bid), event);

  trackTeachingReceipt(result, parsed.middleware.identity.account.playerId);
  recovery?.record(parsed.middleware);
  if (parsed.success && parsed.branch === 'business' && parsed.data.presentationAccess) {
    seedPresentationAccess(event, bid, parsed.data.presentationAccess.features);
  }

  return parsed;
}
