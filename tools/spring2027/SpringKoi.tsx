import * as React from 'react';

const designs = [
  ['赤尾', '鸿运', '愿你踏雪出山，所行皆有路。', '#ad4635'],
  ['金鳞', '丰收', '愿你今岁耕耘，来岁满仓。', '#94601b'],
  ['银尾', '平安', '愿你远行有伴，归来有灯。', '#445d88'],
  ['三色合绘', '团圆', '三色同游，愿此岁常相逢。', '#394f71']
];

export default function SpringKoi({ data }: { data: { original: string; sheet: string; index: number } }) {
  const { original, sheet, index } = data;
  const header = index === -1;
  const all = index === 3;
  const [name, stamp, wish, ink] = designs[index] ?? designs[0];
  const width = header || all ? 1000 : 600;
  const height = header ? 500 : all ? 680 : 970;

  return <html><body style={{ margin: 0, width, height }}>
    <div style={{ position: 'relative', width, height, overflow: 'hidden', background: '#fffaf0', color: '#213957', fontFamily: '"Songti SC","Noto Serif CJK SC",serif' }}>
      {header ? <>
        <img src={original} style={{ width, height, position: 'absolute' }} />
        <div style={{ position: 'absolute', left: 48, top: 114 }}>
          <div style={{ fontSize: 23, letterSpacing: 4, fontWeight: 700 }}><span style={{ background: '#ad4939', color: '#fff8ea', padding: '5px 6px 5px 10px', borderRadius: 4 }}>初章</span>&#x3000;仙岁长歌&#x3000;12.28</div>
          <div style={{ fontFamily: '"Kaiti SC",STKaiti,serif', fontSize: 83, letterSpacing: 3, fontWeight: 700, margin: '23px auto 10px' }}>锦鲤衔笺</div>
          <div style={{ fontSize: 28, fontWeight: 600, letterSpacing: 2 }}>一尾锦鲤，一封来信。</div>
        </div>
      </> : <>
        <img src={sheet} style={{ position: 'absolute', width: all ? width : 1824, left: all ? 0 : -608 * index - 4, top: 0 }} />
        <div style={{ position: 'absolute', inset: 0, background: 'linear-gradient(transparent 65%,#fffbf3f5 86%,#fffaf0 100%)' }} />
        <div style={{ position: 'absolute', inset: 16, border: '2px solid #b78a4caa', outline: '1px solid #fff8e4', outlineOffset: 4 }} />
        <div style={{ position: 'absolute', left: 42, top: 0, padding: '36px 10px 14px', writingMode: 'vertical-rl', fontSize: 23, letterSpacing: 5, background: ink, color: '#fff5dc' }}>锦鲤衔笺</div>
        <div style={{ position: 'absolute', bottom: 41, width, color: ink, textAlign: 'center', fontWeight: 600 }}>
          <div style={{ fontSize: 61, letterSpacing: 6, fontFamily: '"Kaiti SC",STKaiti,serif' }}>{name}<span style={{ fontSize: 22, border: '2px solid', borderRadius: 6, padding: '5px 2px 5px 7px', marginLeft: 15, verticalAlign: 'middle' }}>{stamp}</span></div>
          <div style={{ margin: '8px auto 16px', fontSize: 28, letterSpacing: 1 }}>{wish}</div>
          <div style={{ letterSpacing: 4, fontSize: 18 }}>仙岁长歌&#x3000;·&#x3000;渡口藏笺&#x3000;{all ? '全卷' : '0' + (index + 1) + ' / 03'}</div>
        </div>
      </>}
    </div>
  </body></html>;
}
