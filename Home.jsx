import React, { useEffect, useState } from 'react'
import { useApp } from '../App.jsx'
import { api, MODEL } from '../lib/api.js'
import { Empty, Icon, INTENT, IntentAvatar, PriorityTag, QUEUE_INTENT, QueueTag, StatusTag, ago, dueIn, pct, useToast } from '../ui.jsx'

const PRESETS = {
  booking: 'I would like to book a flight from ',
  amendment: 'I need to change the date of my flight to ',
  cancellation: 'Please cancel my booking ',
  refund: 'When will I receive my refund for ',
  baggage: 'My suitcase did not arrive at ',
  documents: 'Do I need a visa to travel to ',
  disruption: 'My flight has been delayed and ',
  general: 'What are your office opening hours on ',
}

function greet() {
  const h = new Date().getHours()
  return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening'
}

export function TicketRow({ t, onClick, staff, action }) {
  const d = dueIn(t.due)
  return (
    <div className="li" role="button" tabIndex={0} onClick={onClick} onKeyDown={(e) => e.key === 'Enter' && onClick()}>
      <IntentAvatar intent={t.intent} />
      <div className="body">
        <div className="title">{t.subject || t.message}</div>
        <div className="sub">{t.id} · {ago(t.created)}{staff ? ` · ${t.owner}` : ''}{t.assignee ? ` · ${t.assignee}` : ''}</div>
      </div>
      <div className="end">
        <div className="row" style={{ flexWrap: 'nowrap' }}>{t.priority === 'high' && <PriorityTag p="high" />}<StatusTag s={t.status} /></div>
        {staff && !['resolved', 'closed'].includes(t.status) && <span className={'small ' + (d.cls === 'bad' ? '' : 'muted')} style={d.cls === 'bad' ? { color: 'var(--bad)' } : undefined}>{d.text}</span>}
        {action}
      </div>
    </div>
  )
}

export default function Home() {
  const { user, go, compose, tick, refresh } = useApp()
  const toast = useToast()
  const [rows, setRows] = useState(null)
  const [kb, setKb] = useState([])
  const staff = user.role !== 'customer'
  useEffect(() => { api.tickets().then(setRows).catch((e) => toast(e.message, 'error')); api.kb().then(setKb).catch(() => {}) }, [tick])
  const first = user.display.split(' ')[0]
  if (!rows) return <div className="stack" style={{ marginTop: 16 }}><div className="skeleton" style={{ height: 180 }} /><div className="skeleton" style={{ height: 120 }} /></div>

  const open = rows.filter((t) => !['resolved', 'closed'].includes(t.status))
  const Dots = () => (
    <div className="dots" aria-hidden>
      <span style={{ width: 120, height: 120, right: -30, top: -30, background: 'var(--g-blue)', opacity: .18 }} />
      <span style={{ width: 70, height: 70, right: 90, top: 30, background: 'var(--g-yellow)', opacity: .35 }} />
      <span style={{ width: 46, height: 46, right: 40, bottom: 20, background: 'var(--g-green)', opacity: .35 }} />
      <span style={{ width: 28, height: 28, right: 160, bottom: 40, background: 'var(--g-red)', opacity: .35 }} />
    </div>
  )

  if (!staff) {
    return (
      <div className="stack" style={{ gap: 0 }}>
        <section className="hero" style={{ marginTop: 8 }}>
          <Dots />
          <div style={{ position: 'relative' }}>
            <div className="small" style={{ fontWeight: 500, opacity: .8 }}>{greet()}</div>
            <h1>Hi {first}, how can we help with your trip?</h1>
            <div className="hero-stats">
              <div><b>{open.length}</b><small>Open enquiries</small></div>
              <div><b>{rows.filter((t) => t.status === 'pending').length}</b><small>Waiting on you</small></div>
              <div><b>{rows.filter((t) => ['resolved', 'closed'].includes(t.status)).length}</b><small>Resolved</small></div>
            </div>
          </div>
        </section>
        <div className="section-title"><h2>Start an enquiry</h2><span className="small muted">Our AI routes it to the right team instantly</span></div>
        <div className="card" style={{ padding: 16 }}>
          <div className="quick">
            {Object.entries(INTENT).map(([k, m]) => (
              <button key={k} className="qa" onClick={() => compose({ message: PRESETS[k] })} title={m.hint}>
                <span className="circle" style={{ background: m.color }}><Icon name={m.icon} /></span>{m.label}
              </button>
            ))}
          </div>
        </div>
        <div className="section-title"><h2>Recent activity</h2>{rows.length > 0 && <button className="btn text" onClick={() => go('tickets')}>See all</button>}</div>
        <div className="card" style={{ padding: 8 }}>
          {rows.length === 0 ? (
            <Empty icon="flight" title="No enquiries yet">Tap a shortcut above or <button className="btn text sm" onClick={() => compose({})}>write a new enquiry</button></Empty>
          ) : <div className="list">{rows.slice(0, 6).map((t) => <TicketRow key={t.id} t={t} onClick={() => go('t/' + t.id)} />)}</div>}
        </div>
        <div className="section-title"><h2>Helpful guides</h2><button className="btn text" onClick={() => go('help')}>Help centre</button></div>
        <div className="grid g4">
          {kb.slice(0, 4).map((a) => (
            <div key={a.id} className="card filled" style={{ cursor: 'pointer' }} onClick={() => go('help')}>
              <IntentAvatar intent={a.intent} size={36} />
              <h3 style={{ marginTop: 12 }}>{a.title}</h3>
              <p className="small muted" style={{ marginBottom: 0 }}>{a.body.slice(0, 90)}…</p>
            </div>
          ))}
        </div>
      </div>
    )
  }

  // ---------------- staff
  const mine = rows.filter((t) => t.assignee === user.name && !['resolved', 'closed'].includes(t.status))
  const pool = rows.filter((t) => !t.assignee && !['resolved', 'closed'].includes(t.status))
  const manual = open.filter((t) => t.queue === 'Manual Review')
  const breached = open.filter((t) => t.sla_breached)
  const risk = open.filter((t) => !t.sla_breached && (new Date(t.due) - Date.now()) / 36e5 < 4)
  const attention = [...breached, ...open.filter((t) => t.priority === 'high' && !t.sla_breached), ...manual]
    .filter((t, i, a) => a.findIndex((x) => x.id === t.id) === i).slice(0, 6)
  const queues = Object.values(MODEL.queues).concat('Manual Review')
  const pickUp = async (t) => {
    try { await api.update(t.id, { assignee: user.name }); toast(`${t.id} assigned to you`); refresh() } catch (e) { toast(e.message, 'error') }
  }
  const seed = async () => { const r = await api.seed(40); toast(`Created ${r.created} demo tickets`); refresh() }

  return (
    <div className="stack" style={{ gap: 0 }}>
      <section className="hero" style={{ marginTop: 8 }}>
        <Dots />
        <div style={{ position: 'relative' }}>
          <div className="small" style={{ fontWeight: 500, opacity: .8 }}>{greet()}, {first} · {user.role === 'admin' ? 'Administration console' : 'Agent workspace'}</div>
          <h1>{breached.length ? `${breached.length} ticket${breached.length > 1 ? 's are' : ' is'} past SLA` : open.length ? 'Your queues are under control' : 'All clear – no open tickets'}</h1>
          <div className="hero-stats">
            <div><b>{user.role === 'admin' ? open.length : mine.length}</b><small>{user.role === 'admin' ? 'Open tickets' : 'Assigned to me'}</small></div>
            <div><b>{pool.length}</b><small>Unassigned</small></div>
            <div><b>{manual.length}</b><small>Manual review</small></div>
            <div><b>{risk.length}</b><small>SLA due &lt; 4 h</small></div>
          </div>
        </div>
      </section>
      {rows.length === 0 && user.role === 'admin' && (
        <div className="banner" style={{ marginTop: 16 }}><Icon name="spark" size={20} /><div style={{ flex: 1 }}>No tickets yet. Load realistic demo data to explore dashboards, or sign in as a customer to raise one.</div><button className="btn sm" onClick={seed}>Load demo data</button></div>
      )}
      <div className="section-title"><h2>Queues</h2><span className="small muted">Tap a queue to filter</span></div>
      <div className="card" style={{ padding: 16 }}>
        <div className="quick" style={{ gridTemplateColumns: `repeat(${queues.length}, minmax(0,1fr))` }}>
          {queues.map((q) => {
            const i = QUEUE_INTENT[q], n = open.filter((t) => t.queue === q).length
            return (
              <button key={q} className="qa" onClick={() => go('tickets?queue=' + encodeURIComponent(q))}>
                <span className="circle" style={{ background: i ? INTENT[i].color : 'var(--outline-2)', position: 'relative' }}>
                  <Icon name={i ? INTENT[i].icon : 'person'} />
                  {n > 0 && <span style={{ position: 'absolute', top: -4, right: -4, background: 'var(--surface)', color: 'var(--text)', borderRadius: 10, fontSize: 11, padding: '0 6px', boxShadow: 'var(--shadow-1)', fontWeight: 600 }}>{n}</span>}
                </span>{q === 'Manual Review' ? 'Review' : q}
              </button>
            )
          })}
        </div>
      </div>
      <div className="grid g2" style={{ marginTop: 16 }}>
        <div className="card" style={{ padding: 8 }}>
          <div className="card-head" style={{ padding: '12px 12px 0' }}><h3><Icon name="warning" size={20} style={{ color: 'var(--bad)' }} />Needs attention</h3></div>
          {attention.length ? <div className="list">{attention.map((t) => <TicketRow staff key={t.id} t={t} onClick={() => go('t/' + t.id)} />)}</div> : <Empty icon="check" title="Nothing urgent">No breached, high-priority or review tickets.</Empty>}
        </div>
        <div className="card" style={{ padding: 8 }}>
          <div className="card-head" style={{ padding: '12px 12px 0' }}><h3><Icon name="inbox" size={20} style={{ color: 'var(--primary)' }} />Unassigned pool</h3><span className="tag">{pool.length}</span></div>
          {pool.length ? <div className="list">{pool.slice(0, 6).map((t) => (
            <TicketRow staff key={t.id} t={t} onClick={() => go('t/' + t.id)}
              action={user.role === 'agent' && <button className="btn tonal sm" onClick={(e) => { e.stopPropagation(); pickUp(t) }}>Pick up</button>} />
          ))}</div> : <Empty icon="inbox" title="Pool is empty">Every open ticket has an owner.</Empty>}
        </div>
      </div>
      <div className="grid g3" style={{ marginTop: 16 }}>
        <div className="card tonal"><div className="small" style={{ fontWeight: 500 }}>Model in production</div><h2 style={{ margin: '6px 0' }}>{MODEL.version}</h2><div className="small">Challenge accuracy {pct(MODEL.metrics.challenge_accuracy)} · threshold {pct(MODEL.threshold)}</div><button className="btn sm" style={{ marginTop: 12 }} onClick={() => go('lab')}>Open AI Lab</button></div>
        <div className="card filled"><div className="small muted" style={{ fontWeight: 500 }}>Average AI confidence (open)</div><h2 style={{ margin: '6px 0', fontSize: 32 }}>{pct(open.reduce((a, t) => a + t.confidence, 0) / (open.length || 1))}</h2><div className="small muted">{manual.length} of {open.length} need a human decision</div></div>
        <div className="card filled"><div className="small muted" style={{ fontWeight: 500 }}>High priority open</div><h2 style={{ margin: '6px 0', fontSize: 32 }}>{open.filter((t) => t.priority === 'high').length}</h2><div className="small muted">4-hour SLA · normal tickets 24 h</div></div>
      </div>
    </div>
  )
}
