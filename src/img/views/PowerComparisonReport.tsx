import type { PowerPlayer, PowerReport, PowerRow } from '@src/api/bot/battle-power-comparison';
import * as React from 'react';
import { PanelCard, PanelFailure, PanelFooterBar, PanelPowerBadge, PanelShell, SectionTitle, ThemeContext, type TTokens } from './_panelShared';

const num = new Intl.NumberFormat('zh-CN', { maximumFractionDigits: 2 });
const fmt = (value: number) => num.format(Math.abs(value) < 0.005 ? 0 : value);
const diff = (value: number, unit = '') => (Math.abs(value) < 0.005 ? '—' : `${value > 0 ? '+' : ''}${fmt(value)}${unit}`);
const leaderColor = (tokens: TTokens, value: number) => (Math.abs(value) < 0.005 ? tokens.inkLight : value > 0 ? tokens.green : tokens.cinnabar);
const numeric: React.CSSProperties = { fontFamily: 'tttgbnumber, monospace', fontVariantNumeric: 'tabular-nums' };

function Player({ data, self }: { data: PowerPlayer; self?: boolean }) {
  const T = React.useContext(ThemeContext);

  return (
    <div className='flex min-w-0 flex-col items-start gap-1 px-[12px] py-[10px]' style={{ background: T.headerBg }}>
      <span className='text-[13px]' style={{ color: T.inkLight }}>
        {self ? '我' : '对方'} · UID {data.uid}
      </span>
      <strong className='text-[22px] leading-tight' style={{ color: T.inkDark, overflowWrap: 'anywhere' }}>
        {data.name}
      </strong>
      <span className='rounded px-2 py-[2px] text-[14px] font-bold' style={{ background: T.cinnabar, color: '#fff' }}>
        {data.realm}
      </span>
      <div className='mt-[4px] max-w-full'>
        <PanelPowerBadge value={fmt(data.power)} />
      </div>
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <PanelCard>
      <SectionTitle title={title} />
      {children}
    </PanelCard>
  );
}

function Note({ children }: { children: React.ReactNode }) {
  const T = React.useContext(ThemeContext);

  return (
    <p className='m-0 px-[14px] py-2 text-left text-[13px] leading-relaxed' style={{ color: T.inkMid }}>
      {children}
    </p>
  );
}

function ComparisonTable({ rows, shares = false }: { rows: PowerRow[]; shares?: boolean }) {
  const T = React.useContext(ThemeContext);
  const cell: React.CSSProperties = { padding: '6px', borderBottom: `1px solid ${T.divider}`, textAlign: 'right', overflowWrap: 'anywhere' };
  const firstCell: React.CSSProperties = { ...cell, paddingLeft: 13, textAlign: 'left', color: T.inkMid, width: '36%' };
  const edgeCell: React.CSSProperties = { ...cell, paddingRight: 13, borderLeft: `1px solid ${T.divider}` };

  return (
    <table style={{ width: '100%', borderCollapse: 'collapse', tableLayout: 'fixed', color: T.inkDark }}>
      <thead style={{ color: T.inkLight, background: T.zebraRow, fontSize: 13 }}>
        <tr>
          <th style={firstCell} scope='col'>
            {shares ? '来源' : '项目'}
          </th>
          <th style={cell} scope='col'>
            我
          </th>
          <th style={cell} scope='col'>
            对方
          </th>
          <th style={edgeCell} scope='col'>
            我 − 对方
          </th>
        </tr>
      </thead>
      <tbody>
        {rows.map(row => (
          <tr key={row.label} className='text-[15px]'>
            <td style={firstCell}>{row.label}</td>
            <td style={{ ...cell, ...numeric }}>
              {fmt(row.self)}
              {row.unit}
              {shares && (
                <span className='block text-[12px]' style={{ color: T.inkLight }}>
                  {fmt(row.selfShare)}%
                </span>
              )}
            </td>
            <td style={{ ...cell, ...numeric }}>
              {fmt(row.target)}
              {row.unit}
              {shares && (
                <span className='block text-[12px]' style={{ color: T.inkLight }}>
                  {fmt(row.targetShare)}%
                </span>
              )}
            </td>
            <td style={{ ...edgeCell, ...numeric, color: leaderColor(T, row.delta), fontWeight: 700 }}>{diff(row.delta)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function ReportContent({ data }: { data: PowerReport }) {
  const T = React.useContext(ThemeContext);
  const power = data.powerDelta === 0 ? '两人战力相同' : `${data.powerDelta > 0 ? '我' : '对方'}领先 ${fmt(Math.abs(data.powerDelta))} 战力`;
  const maxDriver = Math.max(1, ...data.drivers.map(row => Math.abs(row.delta)));

  return (
    <>
      <PanelCard margin='12px 12px 0'>
        <SectionTitle title='战力对比' extra={power} />
        <div className='grid grid-cols-2 gap-px text-left' style={{ background: T.divider }}>
          <Player data={data.self} self />
          <Player data={data.target} />
        </div>
      </PanelCard>
      {data.drivers.length > 0 && (
        <Section title='战力差在哪'>
          {data.drivers.map(row => (
            <div key={row.label} className='px-[14px] py-2 text-left' style={{ borderBottom: `1px solid ${T.divider}` }}>
              <div className='flex items-center gap-2 text-[15px]'>
                <strong className='min-w-[82px]' style={{ color: T.inkDark }}>
                  {row.label}
                </strong>
                <div className='h-[6px] flex-1 overflow-hidden rounded' style={{ background: T.warmTagBg }}>
                  <div className='h-full rounded' style={{ width: `${(Math.abs(row.delta) * 100) / maxDriver}%`, background: leaderColor(T, row.delta) }} />
                </div>
                <strong className='text-right' style={{ color: leaderColor(T, row.delta), ...numeric }}>
                  {row.delta > 0 ? '我' : '对方'}多 {fmt(Math.abs(row.delta))} 战力
                </strong>
              </div>
              {row.facts.length > 0 && (
                <div className='mt-1 flex flex-wrap gap-x-[10px] gap-y-[2px] text-[13px]' style={{ color: T.inkMid }}>
                  {row.facts.map(fact => (
                    <span key={fact.label}>
                      {fact.label} {fmt(fact.self)}
                      {fact.unit} / {fmt(fact.target)}
                      {fact.unit}
                    </span>
                  ))}
                </div>
              )}
            </div>
          ))}
        </Section>
      )}
      {data.matchup.length > 0 && (
        <Section title='双方互打时'>
          <ComparisonTable rows={data.matchup} />
          <Note>按开战面板和境界算。技能、临场增益和灵宠会影响胜负。</Note>
        </Section>
      )}
      <Section title='战斗属性'>
        <ComparisonTable rows={data.panel} />
        <Note>百分比项目的差值以百分点表示，按原数值计算。</Note>
      </Section>
      <Section title='战力构成（折算）'>
        <ComparisonTable rows={data.sources} shares />
        <Note>占比按各自总战力计算。叠加收益分摊到各项，同一项放进不同配装会算出不同的战力贡献。</Note>
      </Section>
      <Section title='实际养成'>
        {data.swaps.length > 0 && (
          <div className='px-[14px] py-2 text-left text-[14px]' style={{ background: T.warmTagBg, color: T.inkMid }}>
            <strong style={{ color: T.inkDark }}>保持我的配装，只换对方的一项数值</strong>
            {data.swaps.map(swap => (
              <div key={swap.label}>
                换成对方的{swap.label}，我
                <strong style={{ color: leaderColor(T, swap.powerDelta) }}>
                  {swap.powerDelta === 0 ? '的战力不变' : `${swap.powerDelta > 0 ? '会多' : '会少'} ${fmt(Math.abs(swap.powerDelta))} 战力`}
                </strong>
              </div>
            ))}
          </div>
        )}
        <ComparisonTable rows={data.training} />
      </Section>
      <div className='mt-[10px]'>
        <PanelFooterBar text='/战力对比 UID · /我的资料' />
      </div>
    </>
  );
}

export default function PowerComparisonReport({ data }: { data?: PowerReport }) {
  if (!data) {
    return <PanelFailure />;
  }

  return (
    <PanelShell>
      <ReportContent data={data} />
    </PanelShell>
  );
}
