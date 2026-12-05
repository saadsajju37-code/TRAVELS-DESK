import React, { useEffect, useState } from 'react'
import { useApp } from '../App.jsx'
import { ALL_QUEUES, LABELS, api } from '../lib/api.js'
import { AreaChart, ChartCard, Donut, Empty, HBars, INTENT, Icon, QUEUE_INTENT, Stat, download, pct, useToast } from '../ui.jsx'

const STATUS_COL = { open: 'var(--s1)', assigned: 'var(--s3)', pending: 'var(--s4)', resolved: 'var(--s6)', closed: 'var(--outline-2)' }
const CH_COL = { web: 'var(--s1)', email: 'var(--s2)', whatsapp: 'var(--s6)' }

export default function Insights() {
  const { user, tick, refresh } = useApp()
  const toast = useToast()
  const [a, setA] = useState(null)
  useEffect(() => { api.analytics().then(setA).catch((e) => toast(e.message, 'error')) }, [tick])
  if (!a) return <div className="skeleton" style={{ height: 400, marginTop: 16 }} />

  const daily = a.daily.map((d) => ({ label: new Date(d.date).toLocaleDateString(undefined, { day: 'numeric', month: 'short' }), full: new Date(d.date).toDateString(), value: d.count }))
  const statusData = ['open', 'assigned', 'pending', 'resolved', 'closed'].map((s) => ({ label: s[0].toUpperCase() + s.slice(1), value: a.by_status[s] || 0, color: STATUS_COL[s] }))
  const intentData = LABELS.map((l) => ({ label: INTENT[l].label, value: a.by_intent[l] || 0, color: INTENT[l].color })).sort((x, y) => y.value - x.value)
  const queueData = ALL_QUEUES.map((q) => ({ label: q, value: a.by_queue[q] || 0, color: QUEUE_INTENT[q] ? INTENT[QUEUE_INTENT[q]].color : 'var(--outline-2)' })).sort((x, y) => y.value - x.value)
  const chData = Object.entries(a.by_channel).map(([k, v]) => ({ label: k[0].toUpperCase() + k.slice(1), value: v, color: CH_COL[k] || 'var(--s7)' }))
  const seed = async () => { const r = await api.seed(40); toast(`Created ${r.created} demo tickets`); refresh() }
  const exportCsv = async () => download('traveldesk-tickets.csv', await api.exportCsv(), 'text/csv')
  const exportAudit = async () => download('traveldesk-audit.json', JSON.stringify(await api.exportAudit(), null, 2), 'application/json')

  return (
    <div className="stack" style={{ marginTop: 8 }}>
      <div className="row between">
        <div><h1>Insights</h1><div className="muted">{user.role === 'admin' ? 'All tickets' : 'Your tickets and the unassigned pool'} · last 14 days volume</div></div>
        {user.role === 'admin' && <div className="row">
          <button className="btn outline sm" onClick={exportCsv}><Icon name="download" size={18} />Tickets CSV</button>
          <button className="btn outline sm" onClick={exportAudit}><Icon name="download" size={18} />Audit JSON</button>
          <button className="btn tonal sm" onClick={seed}><Icon name="spark" size={18} />Add demo data</button>
        </div>}
      </div>
      {a.total === 0 ? <div className="card"><Empty icon="chart" title="No data yet">{user.role === 'admin' ? <button className="btn" onClick={seed}>Load demo data</button> : 'Tickets you work on will show here.'}</Empty></div> : <>
        <div className="grid g3">
          <Stat icon="inbox" label="Total tickets" value={a.total} hint={`${a.by_priority.high || 0} high priority`} />
          <Stat icon="person" label="Manual review rate" value={pct(a.manual_rate)} hint="Low confidence or multi-intent" />
          <Stat icon="clock" label="SLA breached (open)" value={a.sla_breached} hint="High 4 h · normal 24 h" tone={a.sla_breached ? 'bad' : undefined} />
          <Stat icon="check" label="Avg. resolution time" value={a.avg_resolution_hours != null ? a.avg_resolution_hours + ' h' : '—'} hint={`${(a.by_status.resolved || 0) + (a.by_status.closed || 0)} resolved`} />
          <Stat icon="star" label="Customer satisfaction" value={a.csat_avg != null ? a.csat_avg + ' / 5' : '—'} hint={`${a.csat_count} ratings`} />
          <Stat icon="spark" label="AI agreement with staff" value={pct(a.ai_agreement)} hint={`${a.corrections.length} intent corrections · avg conf ${pct(a.avg_confidence)}`} />
        </div>
        <ChartCard title="Ticket volume" icon="chart" sub="New tickets per day" table={{ cols: ['Date', 'Tickets'], rows: a.daily.map((d) => [d.date, d.count]) }}>
          <AreaChart data={daily} />
        </ChartCard>
        <div className="grid g2">
          <ChartCard title="By status" icon="list" table={{ cols: ['Status', 'Tickets'], rows: statusData.map((d) => [d.label, d.value]) }}><Donut data={statusData} /></ChartCard>
          <ChartCard title="By channel" icon="send" table={{ cols: ['Channel', 'Tickets'], rows: chData.map((d) => [d.label, d.value]) }}><Donut data={chData} /></ChartCard>
          <ChartCard title="By intent" icon="spark" sub="Final intent after any staff correction" table={{ cols: ['Intent', 'Tickets'], rows: intentData.map((d) => [d.label, d.value]) }}><HBars data={intentData} /></ChartCard>
          <ChartCard title="By queue" icon="inbox" table={{ cols: ['Queue', 'Tickets'], rows: queueData.map((d) => [d.label, d.value]) }}><HBars data={queueData} /></ChartCard>
        </div>
        <div className="grid g2">
          <ChartCard title="Team workload" icon="users" table={{ cols: ['Agent', 'Open', 'Resolved'], rows: a.workload.map((w) => [w.agent, w.open, w.resolved]) }}>
            {a.workload.map((w) => (
              <div key={w.name} style={{ marginBottom: 10 }}>
                <div className="row between small"><b style={{ fontWeight: 500 }}>{w.agent}</b><span className="muted">{w.open} open · {w.resolved} resolved</span></div>
                <div style={{ display: 'flex', gap: 2, height: 12, marginTop: 4 }}>
                  <div style={{ flex: w.open || 0.001, background: 'var(--s1)', borderRadius: '4px 0 0 4px' }} title={`Open ${w.open}`} />
                  <div style={{ flex: w.resolved || 0.001, background: 'var(--s6)', borderRadius: '0 4px 4px 0' }} title={`Resolved ${w.resolved}`} />
                </div>
              </div>
            ))}
            <div className="legend"><span><span className="dot" style={{ background: 'var(--s1)' }} />Open</span><span><span className="dot" style={{ background: 'var(--s6)' }} />Resolved</span></div>
          </ChartCard>
          <div className="card">
            <div className="card-head"><h3><Icon name="edit" size={20} style={{ color: 'var(--primary)' }} />Recent AI corrections</h3><span className="small muted">Feedback for retraining</span></div>
            {a.corrections.length ? (
              <table className="t"><thead><tr><th>Ticket</th><th>AI predicted</th><th>Staff set</th></tr></thead>
                <tbody>{a.corrections.map((c) => <tr key={c.id}><td className="mono">{c.id}</td><td>{INTENT[c.from].label}</td><td><b style={{ fontWeight: 500 }}>{INTENT[c.to].label}</b></td></tr>)}</tbody></table>
            ) : <Empty icon="check" title="No corrections">Staff have not overridden any AI intent.</Empty>}
          </div>
        </div>
      </>}
    </div>
  )
}
