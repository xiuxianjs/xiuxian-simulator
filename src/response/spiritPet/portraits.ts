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

import wandudiaoFanEntrance from '@src/assets/spirit-pets/wandudiao-fan.gif';
import wandudiaoLingEntrance from '@src/assets/spirit-pets/wandudiao-ling.gif';
import wandudiaoZhenEntrance from '@src/assets/spirit-pets/wandudiao-zhen.gif';
import wandudiaoQiEntrance from '@src/assets/spirit-pets/wandudiao-qi.gif';
import wandudiaoShenEntrance from '@src/assets/spirit-pets/wandudiao-shen.gif';
import jinjialuFanEntrance from '@src/assets/spirit-pets/jinjialu-fan.gif';
import jinjialuLingEntrance from '@src/assets/spirit-pets/jinjialu-ling.gif';
import jinjialuZhenEntrance from '@src/assets/spirit-pets/jinjialu-zhen.gif';
import jinjialuQiEntrance from '@src/assets/spirit-pets/jinjialu-qi.gif';
import jinjialuShenEntrance from '@src/assets/spirit-pets/jinjialu-shen.gif';
import mingyuyaFanEntrance from '@src/assets/spirit-pets/mingyuya-fan.gif';
import mingyuyaLingEntrance from '@src/assets/spirit-pets/mingyuya-ling.gif';
import mingyuyaZhenEntrance from '@src/assets/spirit-pets/mingyuya-zhen.gif';
import mingyuyaQiEntrance from '@src/assets/spirit-pets/mingyuya-qi.gif';
import mingyuyaShenEntrance from '@src/assets/spirit-pets/mingyuya-shen.gif';
import qingyuyingFanEntrance from '@src/assets/spirit-pets/qingyuying-fan.gif';
import qingyuyingLingEntrance from '@src/assets/spirit-pets/qingyuying-ling.gif';
import qingyuyingZhenEntrance from '@src/assets/spirit-pets/qingyuying-zhen.gif';
import qingyuyingQiEntrance from '@src/assets/spirit-pets/qingyuying-qi.gif';
import qingyuyingShenEntrance from '@src/assets/spirit-pets/qingyuying-shen.gif';
import diyuanyanyuanFanEntrance from '@src/assets/spirit-pets/diyuanyanyuan-fan.gif';
import diyuanyanyuanLingEntrance from '@src/assets/spirit-pets/diyuanyanyuan-ling.gif';
import diyuanyanyuanZhenEntrance from '@src/assets/spirit-pets/diyuanyanyuan-zhen.gif';
import diyuanyanyuanQiEntrance from '@src/assets/spirit-pets/diyuanyanyuan-qi.gif';
import diyuanyanyuanShenEntrance from '@src/assets/spirit-pets/diyuanyanyuan-shen.gif';

const portraits = new Map<string, readonly string[]>([
  ['wandudiao', [wandudiaoFan, wandudiaoLing, wandudiaoZhen, wandudiaoQi, wandudiaoShen]],
  ['jinjialu', [jinjialuFan, jinjialuLing, jinjialuZhen, jinjialuQi, jinjialuShen]],
  ['mingyuya', [mingyuyaFan, mingyuyaLing, mingyuyaZhen, mingyuyaQi, mingyuyaShen]],
  ['qingyuying', [qingyuyingFan, qingyuyingLing, qingyuyingZhen, qingyuyingQi, qingyuyingShen]],
  ['diyuanyanyuan', [diyuanyanyuanFan, diyuanyanyuanLing, diyuanyanyuanZhen, diyuanyanyuanQi, diyuanyanyuanShen]]
]);

const entranceAnimations = new Map<string, readonly string[]>([
  ['wandudiao', [wandudiaoFanEntrance, wandudiaoLingEntrance, wandudiaoZhenEntrance, wandudiaoQiEntrance, wandudiaoShenEntrance]],
  ['jinjialu', [jinjialuFanEntrance, jinjialuLingEntrance, jinjialuZhenEntrance, jinjialuQiEntrance, jinjialuShenEntrance]],
  ['mingyuya', [mingyuyaFanEntrance, mingyuyaLingEntrance, mingyuyaZhenEntrance, mingyuyaQiEntrance, mingyuyaShenEntrance]],
  ['qingyuying', [qingyuyingFanEntrance, qingyuyingLingEntrance, qingyuyingZhenEntrance, qingyuyingQiEntrance, qingyuyingShenEntrance]],
  ['diyuanyanyuan', [diyuanyanyuanFanEntrance, diyuanyanyuanLingEntrance, diyuanyanyuanZhenEntrance, diyuanyanyuanQiEntrance, diyuanyanyuanShenEntrance]]
]);

export function spiritPetPortraitPath(species: unknown, bloodline: unknown, style: 'static' | 'animated' = 'static'): string | undefined {
  if (typeof species !== 'string' || typeof bloodline !== 'number' || !Number.isInteger(bloodline) || bloodline < 1 || bloodline > 5) {
    return;
  }

  return (style === 'animated' ? entranceAnimations : portraits).get(species)?.[bloodline - 1];
}
