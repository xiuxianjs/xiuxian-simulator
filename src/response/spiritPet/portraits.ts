import bilinchanFan from '@src/assets/spirit-pets/bilinchan-fan.png';
import bilinchanLing from '@src/assets/spirit-pets/bilinchan-ling.png';
import bilinchanZhen from '@src/assets/spirit-pets/bilinchan-zhen.png';
import bilinchanQi from '@src/assets/spirit-pets/bilinchan-qi.png';
import bilinchanShen from '@src/assets/spirit-pets/bilinchan-shen.png';
import jinjiashouFan from '@src/assets/spirit-pets/jinjiashou-fan.png';
import jinjiashouLing from '@src/assets/spirit-pets/jinjiashou-ling.png';
import jinjiashouZhen from '@src/assets/spirit-pets/jinjiashou-zhen.png';
import jinjiashouQi from '@src/assets/spirit-pets/jinjiashou-qi.png';
import jinjiashouShen from '@src/assets/spirit-pets/jinjiashou-shen.png';
import mingyuyaFan from '@src/assets/spirit-pets/mingyuya-fan.png';
import mingyuyaLing from '@src/assets/spirit-pets/mingyuya-ling.png';
import mingyuyaZhen from '@src/assets/spirit-pets/mingyuya-zhen.png';
import mingyuyaQi from '@src/assets/spirit-pets/mingyuya-qi.png';
import mingyuyaShen from '@src/assets/spirit-pets/mingyuya-shen.png';
import qingyuyingFan from '@src/assets/spirit-pets/qingyuying-fan.png';
import qingyuyingLing from '@src/assets/spirit-pets/qingyuying-ling.png';
import qingyuyingZhen from '@src/assets/spirit-pets/qingyuying-zhen.png';
import qingyuyingQi from '@src/assets/spirit-pets/qingyuying-qi.png';
import qingyuyingShen from '@src/assets/spirit-pets/qingyuying-shen.png';
import xuanbeiyuanFan from '@src/assets/spirit-pets/xuanbeiyuan-fan.png';
import xuanbeiyuanLing from '@src/assets/spirit-pets/xuanbeiyuan-ling.png';
import xuanbeiyuanZhen from '@src/assets/spirit-pets/xuanbeiyuan-zhen.png';
import xuanbeiyuanQi from '@src/assets/spirit-pets/xuanbeiyuan-qi.png';
import xuanbeiyuanShen from '@src/assets/spirit-pets/xuanbeiyuan-shen.png';

const portraits = new Map<string, readonly string[]>([
  ['bilinchan', [bilinchanFan, bilinchanLing, bilinchanZhen, bilinchanQi, bilinchanShen]],
  ['jinjiashou', [jinjiashouFan, jinjiashouLing, jinjiashouZhen, jinjiashouQi, jinjiashouShen]],
  ['mingyuya', [mingyuyaFan, mingyuyaLing, mingyuyaZhen, mingyuyaQi, mingyuyaShen]],
  ['qingyuying', [qingyuyingFan, qingyuyingLing, qingyuyingZhen, qingyuyingQi, qingyuyingShen]],
  ['xuanbeiyuan', [xuanbeiyuanFan, xuanbeiyuanLing, xuanbeiyuanZhen, xuanbeiyuanQi, xuanbeiyuanShen]]
]);

export function spiritPetPortraitPath(species: unknown, bloodline: unknown): string | undefined {
  if (typeof species !== 'string' || typeof bloodline !== 'number' || !Number.isInteger(bloodline) || bloodline < 1 || bloodline > 5) {
    return;
  }

  return portraits.get(species)?.[bloodline - 1];
}
