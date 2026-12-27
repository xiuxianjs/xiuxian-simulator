import type { Binding } from '@src/api/bot/master-actions';

export const back = { label: '返回师门', command: '/我的师门' };
export function bindingLines(b: Binding) {
  return [
    '师父：' + b.masterName + ' #' + b.masterId + ' · ' + b.masterRealm,
    '收徒名额：已用 ' + b.active + '/' + b.cap,
    ...(b.discipleId ? ['申请人：' + b.discipleName + ' #' + b.discipleId + ' · ' + b.discipleRealm] : [])
  ];
}
export function applicationStatus(text: string) {
  if (/暂时不可用|暂不可用|待核对|需要核对|内部错误|不完整|超时|无法确认|未配置/.test(text)) {
    return '结果待核对';
  }
  if (/已向对方发起过|请等待回应/.test(text)) {
    return '重复申请 · 等待审核';
  }
  if (/等待对方同意/.test(text)) {
    return '申请成功 · 等待审核';
  }
  if (/不存在|没有来自|过期|已变更/.test(text)) {
    return '申请已失效';
  }
  if (/境界|上限|名额|已出师|已有|不可|不能|等待|方可|仅可/.test(text)) {
    return '资格不符';
  }

  return '操作未完成';
}
