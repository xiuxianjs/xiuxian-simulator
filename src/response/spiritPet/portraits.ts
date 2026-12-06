import wandudiaoFan from '@src/assets/spirit-pets/wandudiao-fan.png';
import wandudiaoLing from '@src/assets/spirit-pets/wandudiao-ling.png';
import wandudiaoZhen from '@src/assets/spirit-pets/wandudiao-zhen.png';
import wandudiaoQi from '@src/assets/spirit-pets/wandudiao-qi.png';
import wandudiaoShen from '@src/assets/spirit-pets/wandudiao-shen.png';
import jinjialuFan from '@src/assets/spirit-pets/jinjialu-fan.png';
import jinjialuLing from '@src/assets/spirit-pets/jinjialu-ling.png';
import jinjialuZhen from '@src/assets/spirit-pets/jinjialu-zhen.png';
import jinjialuQi from '@src/assets/spirit-pets/jinjialu-qi.png';
import jinjialuShen from '@src/assets/spirit-pets/jinjialu-shen.png';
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
import diyuanyanyuanFan from '@src/assets/spirit-pets/diyuanyanyuan-fan.png';
import diyuanyanyuanLing from '@src/assets/spirit-pets/diyuanyanyuan-ling.png';
import diyuanyanyuanZhen from '@src/assets/spirit-pets/diyuanyanyuan-zhen.png';
import diyuanyanyuanQi from '@src/assets/spirit-pets/diyuanyanyuan-qi.png';
import diyuanyanyuanShen from '@src/assets/spirit-pets/diyuanyanyuan-shen.png';

const portraits = new Map<string, readonly string[]>([
  ['wandudiao', [wandudiaoFan, wandudiaoLing, wandudiaoZhen, wandudiaoQi, wandudiaoShen]],
  ['jinjialu', [jinjialuFan, jinjialuLing, jinjialuZhen, jinjialuQi, jinjialuShen]],
  ['mingyuya', [mingyuyaFan, mingyuyaLing, mingyuyaZhen, mingyuyaQi, mingyuyaShen]],
  ['qingyuying', [qingyuyingFan, qingyuyingLing, qingyuyingZhen, qingyuyingQi, qingyuyingShen]],
  ['diyuanyanyuan', [diyuanyanyuanFan, diyuanyanyuanLing, diyuanyanyuanZhen, diyuanyanyuanQi, diyuanyanyuanShen]]
]);

export function spiritPetPortraitPath(species: unknown, bloodline: unknown): string | undefined {
  if (typeof species !== 'string' || typeof bloodline !== 'number' || !Number.isInteger(bloodline) || bloodline < 1 || bloodline > 5) {
    return;
  }

  return portraits.get(species)?.[bloodline - 1];
}
