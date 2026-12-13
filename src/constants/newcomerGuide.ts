export const newcomerArrivalTitle = '角色已创建';
export const newcomerArrivalAction = { label: '引气入体', command: '/跳过引导', autoEnter: true };
// 灵晶数量必须与服务端 internal/service/newcomer_guide_game_service.go 的
// newcomerGuideSpiritCrystals 保持一致（2026-12-10 由 200 调整为 1600）。
export const newcomerArrivalPreview = '引气成功后进入炼气一层，并领取更名卡 ×1、改性卡 ×1、灵晶 ×1600。';

export function newcomerArrivalLines(playerName: string) {
  return [`道号：${playerName}`, '当前境界：凡人', newcomerArrivalPreview];
}
