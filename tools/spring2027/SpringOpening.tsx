import * as React from 'react';

// Offline JSXP source. The bot uses pre-rendered images only.
const snow = 'https://oss-files.alemonjs.com/xiuxian/xiuxian/spring-2027/1227/original-ff08f87264bc799b.png';

const verses = {
  开街: '今夜，你想把灯挂在哪儿？',
  山门: '雪落石阶，灯引归人。',
  渡口: '一灯照水，夜船归岸。',
  长街: '檐下灯暖，围炉添茶。'
};

export type OpeningPlace = keyof typeof verses;

// Four public variants. Personal progress and changing server totals stay in the bubble.
export default function SpringOpening({ data }: { data: { place: OpeningPlace } }) {
  const { place } = data;

  return <html><body style={{ margin: 0, width: 1000, height: 500 }}>
    <div id="root" style={{ position: 'relative', width: 1000, height: 500, overflow: 'hidden', color: '#243f65',
      fontFamily: '"Songti SC","Noto Serif CJK SC",serif', background: '#e5ecfc' }}>
      <img src={snow} style={{ width: '100%', height: '100%', position: 'absolute' }} />
      <div style={{ position: 'absolute', left: 52, top: 105 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 15, fontWeight: 700, fontSize: 23, letterSpacing: 4 }}>
          <span style={{ background: '#ac4737', color: '#fff9ec', padding: '4px 5px 4px 9px', borderRadius: 5 }}>初章</span>
          仙岁长歌 <span style={{ width: 55, height: 1, background: '#8391aa' }} /> 12.27
        </div>
        <div style={{ fontFamily: '"Kaiti SC",STKaiti,"Noto Serif CJK SC",serif', fontSize: 84, fontWeight: 700, letterSpacing: 4, margin: '16px 0 8px' }}>雪夜开街</div>
        <div style={{ fontSize: 28, fontWeight: 600, letterSpacing: 1 }}>{verses[place]}</div>
        <div style={{ display: 'flex', gap: 14, marginTop: 31 }}>
          {['山门', '渡口', '长街'].map(name => <div key={name} style={{ fontSize: 23, border: '1px solid ' + (place === name ? '#ac4737' : '#8395ac'),
            color: place === name ? '#fffaf1' : '#39597b', background: place === name ? '#ac4737' : '#ffffff88',
            padding: '5px 17px', borderRadius: 20, fontWeight: 700 }}>{name}</div>)}
        </div>
      </div>
    </div>
  </body></html>;
}
