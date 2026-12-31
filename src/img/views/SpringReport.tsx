import * as React from 'react';
import scene from '@src/assets/spring-report/lantern.png';
import fishing from '@src/assets/spring-report/fishing_catch.webp';
import alchemy from '@src/assets/spring-report/alchemy.webp';
import forge from '@src/assets/spring-report/forge_craft.webp';
import dungeon from '@src/assets/spring-report/dungeon_clear.webp';
import titles from '@src/assets/spring-report/titles.ttf';
import extended from '@src/assets/spring-report/extended.ttf';

import lotus from '@src/assets/spring-report/lotus.webp';
import battle from '@src/assets/spring-report/battle.webp';
import guild from '@src/assets/spring-report/main.webp';
import shop from '@src/assets/spring-report/shop.webp';
import pet from '@src/assets/spring-report/pet.webp';

const chapters = [
  { title: '问道修行', icon: lotus, labels: ['炼体结算', '迎战天劫', '参与渡劫', '宝录解锁', '达成成就'] },
  { title: '仗剑山河', icon: battle, labels: ['主线挑战', '挑战三星', '主线扫荡', '来源未标记', '镇妖塔历练', '凶兽出击', '组队出战', '带队出战'] },
  { title: '寻幽访灵', icon: pet, labels: ['探索启程', '到访秘境', '偶遇灵宠', '邂逅灵宠'] },
  { title: '同门知交', icon: guild, labels: ['道侣同行', '授业有成', '随师修行', '宗门签到', '宗门挖矿', '宗门主线', '年内初识', '赠礼道友'] },
  { title: '百艺生财', icon: shop, labels: ['渔网捕捞', '实际炼丹', '炼制丹方', '锻造图纸', '珍宝楼买入', '珍宝楼卖出'] }
];
const icons = new Map([
  ['垂钓收竿', fishing],
  ['炼丹记录', alchemy],
  ['锻造记录', forge],
  ['秘境历练', dungeon]
]);
const css = `
@font-face{font-family:Ink;src:url("${titles}")}
@font-face{font-family:InkMore;src:url("${extended}")}
*{box-sizing:border-box}
body{margin:0}
#root{position:relative;
  width:1000px;
  overflow:hidden;
  background:linear-gradient(#fcf0df 52%,#faecd6 100%);
  color:#223f42;
  font:32px Ink,InkMore,"Songti SC","Noto Serif CJK SC",serif}
.scene{display:block;width:100%;mask-image:linear-gradient(black 82%,transparent 100%)}
header{position:absolute;left:62px;top:92px;text-align:center}
.year{color:#ad3525;font:italic 68px/1 Georgia,serif;letter-spacing:4px;display:flex;align-items:center;gap:16px}
.year:before,.year:after,.wish:before,.wish:after{content:"";height:1px;background:#b78144;flex:1}
h1{font:inherit;font-size:94px;margin:6px 0 15px;letter-spacing:-3px}
.seal{display:inline-block;
  background:#b33323;
  color:#fff3d6;
  font-size:28px;
  letter-spacing:6px;
  padding:5px 9px 5px 15px;
  border-radius:5px;
  outline:2px solid #b33323;
  outline-offset:3px}
main{position:relative;margin:-103px 54px 0}
.panel{border:2px solid #d2a467;
  outline:1px solid #d2a467;
  outline-offset:-8px;
  background:#fff7e7ed;
  box-shadow:0 8px 22px #81421612;
  border-radius:8px;
  padding:24px 30px}
.keywords{text-align:center;color:#855633;font-size:29px;letter-spacing:5px;padding:0 0 28px}
.keywords strong{display:block;font-weight:normal;color:#a4321d;font-size:63px;letter-spacing:5px;margin:5px 0}
.portrait{border-bottom:1px solid #d4ae76;padding:25px 0 31px;text-align:center;font-size:34px;line-height:1.56}
.portrait h2{font:inherit;color:#9a3627;font-size:43px;letter-spacing:7px;margin:0 0 8px}
.days{position:relative;
  display:flex;
  align-items:center;
  justify-content:center;
  gap:25px;
  color:#fff1cd;
  background:linear-gradient(110deg,#852e23,#bb4130 48%,#922a20);
  height:127px;
  margin:-12px -18px 8px;
  outline:1px solid #eed39a;
  outline-offset:-7px;
  border-radius:4px;
  font-size:40px;
  letter-spacing:3px}
.days:before,.days:after{content:"✦";font:32px serif;color:#efc884;margin:0 25px}
b{font: bold 55px/1.1 Georgia,"Times New Roman",serif;color:#a63422;font-variant-numeric:lining-nums}
.days b{font-size:80px;color:#ffe0a2}
.grid{display:grid;grid-template-columns:repeat(2,1fr)}
article{display:flex;align-items:center;justify-content:center;gap:20px;min-height:194px;position:relative}
article:nth-child(2n):before{content:"";position:absolute;left:0;height:63%;border-left:1px solid #dbc399}
article:nth-child(n+3){border-top:1px solid #dbc399}
article:last-child:nth-child(odd){grid-column:span 2}
article img{width:137px;height:137px;object-fit:contain}
.label{font-size:37px;letter-spacing:3px;margin-bottom:7px}
.count{white-space:nowrap;font-size:29px}
.item{min-width:164px}
.moments{display:flex;justify-content:space-evenly;padding:22px 0 26px;text-align:center;border-bottom:1px solid #d7b477}
.moments div{flex:1;color:#785d47;font-size:28px}
.moments div+div{border-left:1px solid #d7b477}
.moments strong{display:block;margin-top:6px;color:#9d3521;font-size:35px;font-weight:normal}
.chapter{display:flex;align-items:center;gap:20px;padding:30px 6px;border-top:1px solid #d4ae76}
.chapter aside{width:186px;text-align:center;font-size:38px;color:#9a3627}
.chapter img{display:block;width:152px;height:108px;object-fit:contain;margin:0 auto 6px}
.memories{border-top:1px solid #d4ae76;text-align:center;color:#9a3627;font-size:44px;padding:32px 0 8px}
ol{display:grid;grid-template-columns:1fr;list-style:none;padding:0 0 0 46px;margin:16px 0;text-align:left}
li{color:#223f42;font-size:30px;line-height:1.6;position:relative;padding:10px 0 10px 27px;border-left:1px solid #d7b477}
li:before{content:"";width:12px;height:12px;transform:rotate(45deg);background:#b13825;position:absolute;left:-6px;top:24px}
time{display:inline-block;font:italic 29px Georgia,serif;width:100px;color:#a63422}
.facts:has(.fact:nth-child(4):last-child) .fact{flex-basis:50%}
.facts{display:flex;flex-wrap:wrap;flex:1;row-gap:22px;text-align:center}
.fact{font-size:32px;flex:1 0 33.33%;line-height:1.35}
.fact b{display:inline-block;font-size:44px;font-weight:normal;color:#a63422;margin-right:5px}
.fact small{font-size:26px;color:#815b3c}
.extra{text-align:center;font-size:34px;line-height:1.6;margin:26px 12px;overflow-wrap:anywhere}
.wish{display:flex;align-items:center;gap:24px;color:#973624;font-size:39px;letter-spacing:5px;margin:40px 8px 26px}
.note{text-align:center;font:23px/1.5 "Songti SC","Noto Serif CJK SC",serif;letter-spacing:2px;color:#785d47;margin:0 0 29px}
`;

export default function SpringReport({ lines, title }: { lines: string[]; title: string }) {
  const stories = new Map([
    ['踏上主线征途', '你踏上征途，向主线关卡发起挑战。'],
    ['完成秘境历练', '你从秘境归来，记下这一趟历练。'],
    ['开炉锻造', '炉火初燃，你挥下了新年的第一锤。'],
    ['结交新道友', '这一天，你认识了一位新道友。'],
    ['迎战天劫', '天雷落下，你迎战了今年的第一场天劫。'],
    ['与灵宠相遇', '这一日，你和灵宠不期而遇。']
  ]);
  const year = title.match(/\d{4}/)?.[0];
  const records: { label: string; amount: string; icon: string }[] = [];
  const facts = new Map<string, { amount: string; unit: string }>();
  const moments: { label: string; value: string }[] = [];
  const extra: string[] = [];
  const notes: string[] = [];
  const growth: string[] = [];
  const bonds: string[] = [];
  const keywords: string[] = [];
  let reason = '';
  const memories: { date: string; story: string }[] = [];
  let days: string | undefined;

  for (const line of lines) {
    const checkIn = /^签到：(\d+) 天$/.exec(line);
    const count = /^(.+?)：(\d+) (.)$/u.exec(line);
    const first = /^年内首次：(\d{2}\.\d{2}) · (.+)$/u.exec(line);
    const moment = /^(年度首签|最长连签|签到最多)：(.+)$/.exec(line);
    const icon = count && icons.get(count[1]);

    if (line.startsWith('年度关键词：')) {
      keywords.push(...line.slice(6).split(' · '));
    } else if (line.startsWith('关键词依据：')) {
      reason = line.slice(6);
    } else if (line.startsWith('成长：')) {
      growth.push(line.slice(3));
    } else if (line.startsWith('仙缘：')) {
      bonds.push(line.slice(3));
    } else if (checkIn) {
      days = checkIn[1];
    } else if (first) {
      memories.push({ date: first[1], story: first[2] });
    } else if (moment) {
      moments.push({ label: moment[1], value: moment[2] });
    } else if (count && chapters.some(c => c.labels.includes(count[1]))) {
      facts.set(count[1], { amount: count[2], unit: count[3] });
    } else if (count && icon && count[3] === '次') {
      records.push({ label: count[1], amount: count[2], icon });
    } else if (line.startsWith('说明：')) {
      notes.push(line.slice(3));
    } else {
      extra.push(line.replace(/^寄语：/, ''));
    }
  }

  return (
    <html lang='zh-CN'>
      <head>
        <style>{css}</style>
      </head>
      <body>
        <div id='root'>
          <img className='scene' src={scene} alt='' />
          <header>
            {year && <div className='year'>{year}</div>}
            <h1>修仙年报</h1>
            <span className='seal'>仙岁长歌</span>
          </header>
          <main>
            <div className='panel'>
              {keywords.length > 0 && (
                <section className='keywords'>
                  <div>年度关键词</div>
                  <strong style={{ fontSize: keywords.length > 2 ? 49 : 63 }}>{keywords.join(' · ')}</strong>
                  {reason && <div className='note'>{reason}</div>}
                </section>
              )}
              {days && (
                <div className='days'>
                  签到 <b>{days}</b> 天
                </div>
              )}
              {moments.length > 0 && (
                <div className='moments'>
                  {moments.map(({ label, value }) => (
                    <div key={label}>
                      {label}
                      <strong>{value}</strong>
                    </div>
                  ))}
                </div>
              )}
              {[
                { heading: '修行足迹', lines: growth },
                { heading: '此间仙缘', lines: bonds }
              ].map(
                ({ heading, lines }) => lines.length > 0 && (
                    <section className='portrait' key={heading}>
                      <h2>{heading}</h2>
                      {lines.map(line => (
                        <div key={line}>{line}</div>
                      ))}
                    </section>
                  )
              )}
              <div className='grid'>
                {records.map(({ label, amount, icon }) => (
                  <article key={label}>
                    <img src={icon} alt='' />
                    <div className='item'>
                      <div className='label'>{label}</div>
                      <div className='count'>
                        <b style={{ fontSize: Math.min(55, 270 / amount.length) }}>{amount}</b> 次
                      </div>
                    </div>
                  </article>
                ))}
              </div>
              {chapters.map(chapter => {
                const rows = chapter.labels.flatMap(label => {
                  const fact = facts.get(label);

                  return fact ? [{ label, ...fact }] : [];
                });

                if (!rows.length) {
                  return null;
                }

                return (
                  <section key={chapter.title} className='chapter'>
                    <aside>
                      <img src={chapter.icon} alt='' />
                      {chapter.title}
                    </aside>
                    <div className='facts'>
                      {rows.map(({ label, amount, unit }) => (
                        <div className='fact' key={label}>
                          <div>{label}</div>
                          <b style={{ fontSize: Math.min(44, 246 / amount.length) }}>{amount}</b>
                          <small>{unit}</small>
                        </div>
                      ))}
                    </div>
                  </section>
                );
              })}
              {memories.length > 0 && (
                <section className='memories'>
                  <div>仙途拾忆</div>
                  <div className='note'>按本服留存记录，回看年内首次经历</div>
                  <ol>
                    {memories.map(({ date, story }) => (
                      <li key={story}>
                        <time>{date}</time>
                        {stories.get(story) ?? story}
                      </li>
                    ))}
                  </ol>
                </section>
              )}
              {extra.map((line, i) => (
                <div className='extra' key={i}>
                  {line}
                </div>
              ))}
            </div>
            <div className='wish'>灯火长明 · 岁岁长安</div>
            {notes.map((line, i) => (
              <div key={i} className='note'>
                {line}
              </div>
            ))}
          </main>
        </div>
      </body>
    </html>
  );
}
