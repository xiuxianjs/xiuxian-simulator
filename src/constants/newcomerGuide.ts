export const newcomerArrivalTitle = '角色已创建';
export const newcomerArrivalAction = { label: '引气入体', command: '/跳过引导', autoEnter: true };
export const newcomerArrivalPreview = '引气成功后进入炼气一层，并领取更名卡 ×1、改性卡 ×1、灵晶 ×200。';

export function newcomerArrivalLines(playerName: string) {
  return [`道号：${playerName}`, '当前境界：凡人', newcomerArrivalPreview];
}
