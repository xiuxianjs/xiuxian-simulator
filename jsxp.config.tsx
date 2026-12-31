import { defineConfig } from 'jsxp';
import SpringReport from '@src/img/views/SpringReport';
import AttributePanel from '@src/img/views/AttributePanel';
import PayQrCode from '@src/img/views/PayQrCode';
import PrivilegesPanel from '@src/img/views/PrivilegesPanel';
import RightsPanel from '@src/img/views/RightsPanel';
import * as React from 'react';

const mockPanelData = {
  daoName: '小玉',
  uid: 1000002,
  realmName: '金丹初期',
  maxAttributeBonus: 3,
  strength: 148,
  maxStrength: 535,
  intelligence: 169,
  maxIntelligence: 535,
  constitution: 157,
  maxConstitution: 535,
  agility: 118,
  maxAgility: 535,
  luck: 56,
  maxLuck: 535,
  combatPower: 1255,
  physicalAttack: 1616,
  physicalDefense: 844,
  magicAttack: 1679,
  magicDefense: 881,
  spiritualPower: 920,
  mentalPower: 100,
  hp: 5630,
  speed: 177,
  critRate: 20,
  critDamage: 164,
  antiCritRate: 0,
  hitRate: 0,
  dodgeRate: 0
};

const mockRightsData = {
  avatarURL: 'https://q1.qlogo.cn/g?b=qq&nk=10000&s=640',
  name: '太初仙帝',
  progressText: '已达最高VIP等级',
  vipLevel: 10,
  totalRechargeAmount: 8888,
  firstRechargeTimeText: '2025-10-01',
  monthCardValid: true,
  monthCardExpireText: '2026-06-30 23:59',
  monthCardRemainingDays: 78,
  monthCardTotalDays: 287,
  monthCardMaxDays: 365,
  monthCardRemainingQuota: 78,
  monthCardInstantRewards: ['道晶×680', '灵晶×2888', '仙品引灵符×3', '天阶功法残卷×1'],
  monthCardDailyClaimable: 3,
  monthCardDailyClaimed: 75,
  monthCardDailyUpcoming: 78,
  seclusionPassValid: true,
  seclusionPassExpireText: '2026-05-18 23:59',
  seclusionPassRemainingDays: 35,
  seclusionPriceText: '98.00元/月',
  seclusionRewards: ['道晶×1280', '灵晶×3888', '九转凝神丹×5', '闭关悟道令×1']
};

const mockPayQrCodeData = {
  data: {
    qrCodeDataUrl:
      'data:image/svg+xml;utf8,' +
      encodeURIComponent(`
        <svg xmlns="http://www.w3.org/2000/svg" width="240" height="240" viewBox="0 0 240 240">
          <rect width="240" height="240" fill="#ffffff"/>
          <rect x="16" y="16" width="56" height="56" fill="#111111"/>
          <rect x="28" y="28" width="32" height="32" fill="#ffffff"/>
          <rect x="168" y="16" width="56" height="56" fill="#111111"/>
          <rect x="180" y="28" width="32" height="32" fill="#ffffff"/>
          <rect x="16" y="168" width="56" height="56" fill="#111111"/>
          <rect x="28" y="180" width="32" height="32" fill="#ffffff"/>
          <rect x="96" y="24" width="12" height="12" fill="#111111"/>
          <rect x="120" y="24" width="12" height="12" fill="#111111"/>
          <rect x="108" y="36" width="12" height="12" fill="#111111"/>
          <rect x="84" y="60" width="12" height="12" fill="#111111"/>
          <rect x="96" y="72" width="12" height="12" fill="#111111"/>
          <rect x="120" y="72" width="12" height="12" fill="#111111"/>
          <rect x="144" y="60" width="12" height="12" fill="#111111"/>
          <rect x="84" y="96" width="12" height="12" fill="#111111"/>
          <rect x="108" y="96" width="12" height="12" fill="#111111"/>
          <rect x="132" y="96" width="12" height="12" fill="#111111"/>
          <rect x="156" y="96" width="12" height="12" fill="#111111"/>
          <rect x="72" y="120" width="12" height="12" fill="#111111"/>
          <rect x="96" y="120" width="12" height="12" fill="#111111"/>
          <rect x="120" y="120" width="12" height="12" fill="#111111"/>
          <rect x="144" y="120" width="12" height="12" fill="#111111"/>
          <rect x="168" y="120" width="12" height="12" fill="#111111"/>
          <rect x="84" y="144" width="12" height="12" fill="#111111"/>
          <rect x="108" y="144" width="12" height="12" fill="#111111"/>
          <rect x="132" y="144" width="12" height="12" fill="#111111"/>
          <rect x="156" y="144" width="12" height="12" fill="#111111"/>
          <rect x="96" y="168" width="12" height="12" fill="#111111"/>
          <rect x="120" y="168" width="12" height="12" fill="#111111"/>
          <rect x="144" y="168" width="12" height="12" fill="#111111"/>
          <rect x="168" y="180" width="12" height="12" fill="#111111"/>
          <rect x="192" y="180" width="12" height="12" fill="#111111"/>
          <rect x="96" y="192" width="12" height="12" fill="#111111"/>
          <rect x="120" y="192" width="12" height="12" fill="#111111"/>
          <rect x="144" y="204" width="12" height="12" fill="#111111"/>
        </svg>
      `),
    packageName: '月卡礼包',
    yuan: '30.00',
    orderNo: 'ORDER-20260421-0001'
  }
};

export default defineConfig({
  routes: {
    '/spring-report': {
      component: <SpringReport title='2026 · 修仙年报' lines={[
        '签到：357 天',
        '年度首签：1月1日',
        '最长连签：96 天',
        '签到最多：3月 · 31 天',
        '垂钓收竿：628 次',
        '炼丹记录：192 次',
        '锻造记录：86 次',
        '秘境历练：315 次',
        '炼体结算：78 次',
        '迎战天劫：6 次',
        '参与渡劫：33 次',
        '宝录解锁：49 项',
        '达成成就：18 项',
        '主线挑战：258 次',
        '挑战三星：87 关',
        '主线扫荡：1000 次',
        '镇妖塔历练：116 天',
        '凶兽出击：426 次',
        '组队出战：113 场',
        '带队出战：52 场',
        '探索启程：97 次',
        '到访秘境：12 处',
        '偶遇灵宠：89 次',
        '邂逅灵宠：14 种',
        '道侣同行：312 天',
        '宗门签到：280 天',
        '宗门挖矿：173 次',
        '宗门主线：68 次',
        '赠礼道友：23 人',
        '渔网捕捞：72 次',
        '实际炼丹：2176 炉',
        '炼制丹方：17 种',
        '锻造图纸：9 种',
        '珍宝楼买入：186 笔',
        '珍宝楼卖出：92 笔',
        '年内初识：17 人',
        '年度关键词：琴瑟相和',
        '关键词依据：入选玩法活跃 312 天 · 至少 12 天',
        '成长：这一年，你达成了18项成就。',
        '成长：有87个主线关卡，留下了你的三星战绩。',
        '仙缘：有312天，你与道侣一同完成了日常。',
        '仙缘：你与队友并肩出战113场。',
        '仙缘：你把心意送给了23位道友。',
        '年内首次：01.01 · 踏上主线征途',
        '年内首次：01.04 · 完成秘境历练',
        '年内首次：01.06 · 开炉锻造',
        '年内首次：01.12 · 结交新道友',
        '年内首次：02.19 · 迎战天劫',
        '年内首次：03.21 · 与灵宠相遇',
        '说明：初识按本服首次建交去重，含后来删除的好友。',
        '说明：仅统计本服留存的年度记录。'
      ]} />
    },
    '/attribute-panel': {
      component: <AttributePanel data={mockPanelData} />
    },
    '/rights-panel': {
      component: <RightsPanel data={mockRightsData} />
    },
    '/pay-qrcode': {
      component: <PayQrCode data={mockPayQrCodeData.data} />
    },
    '/privileges-panel': {
      component: (
        <PrivilegesPanel
          data={{
            avatarURL: 'https://q1.qlogo.cn/g?b=qq&nk=10000&s=640',
            name: '太初仙帝',
            vipLevel: 5,
            totalRechargeAmount: 3000,
            theme: { backgrounds: ['https://oss-files.alemonjs.com/images-proxy/mis/files/2026/04/21/1776761441496853369.png'] },
            hasMonthCard: true,
            vipPrivileges: [
              { text: '万宝楼精力丹/元力丹每日8份（每级+1份）', unlocked: true },
              { text: 'V1+ 签到币双倍（每月1、15号）', unlocked: true },
              { text: 'V3+ 签到币双倍（每月8、22号）', unlocked: true },
              { text: 'V5+ 签到币双倍（每月5、10、20、25号）', unlocked: true },
              { text: 'V3+ 神奇商店九五折', unlocked: true },
              { text: 'V5+ 神奇商店九折', unlocked: true },
              { text: 'V8+ 神奇商店八五折', unlocked: false, needText: '（还需5000元）' },
              { text: 'V10+ 神奇商店八折', unlocked: false, needText: '（还需7000元）' }
            ],
            monthCardPrivileges: [
              { text: '经验加成 +10%', unlocked: true },
              { text: '商店「元力丹」「精力丹」额度 +2', unlocked: true }
            ]
          }}
        />
      )
    }
  }
});
