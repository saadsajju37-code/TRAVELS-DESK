import React, { useEffect, useMemo, useState } from 'react'
import { useApp } from '../App.jsx'
import { ALL_QUEUES, LABELS, api } from '../lib/api.js'
import { Empty, INTENT, Icon, IntentAvatar, PriorityTag, QueueTag, StatusTag, ago, download, dueIn, pct, useToast } from '../ui.jsx'
import { TicketRow } from './Home.jsx'

const STATUSES = ['all', 'open', 'assigned', 'pending', 'resolved', 'closed']

export default function Tickets() {
  const { user, go, search, tick, refresh, compose } = useApp()
  const toast = useToast()
  const staff = user.role !== 'customer'
  const params = new URLSearchParams(location.hash.split('?')[1] || '')
  const [rows, setRows] = useState(null)
  const [status, setStatus] = useState('all')
  const [queue, setQueue] = useState(params.get('queue') || '')
  const [priority, setPriority] = useState('')
  const [intent, setIntent] = useState('')
  const [scope, setScope] = useState('all')
  const [sort, setSort] = useState('newest')
  const [view, setView] = useState(() => (staff && innerWidth > 900 ? 'table' : 'list'))
  const [sel, setSel] = useState([])
  const [agents, setAgents] = useState([])

  useEffect(() => { api.tickets().then(setRows).catch((e) => toast(e.message, 'error')) }, [tick])
  useEffect(() => { if (user.role === 'admin') api.users().then((u) => setAgents(u.filter((x) => x.role === 'agent'))) }, [])

  const list = useMemo(() => {
    if (!rows) return []
    const s = search.trim().toLowerCase()
    let r = rows.filter((t) =>
      (status === 'all' || t.status === status) && (!queue || t.queue === queue) && (!priority || t.priority === priority) && (!intent || t.intent === intent) &&
      (scope === 'all' || (scope === 'mine' ? t.assignee === user.name : scope === 'unassigned' ? !t.assignee : t.sla_breached)) &&
      (!s || [t.id, t.message, t.subject, t.owner, t.booking_ref].join(' ').toLowerCase().includes(s)))
    const by = {
      newest: (a, b) => b.created.localeCompare(a.created), oldest: (a, b) => a.created.localeCompare(b.created),
      due: (a, b) => a.due.localeCompare(b.due), confidence: (a, b) => a.confidence - b.confidence,
      priority: (a, b) => (b.priority === 'high') - (a.priority === 'high') || a.due.localeCompare(b.due),
    }
    return [...r].sort(by[sort])
  }, [rows, status, queue, priority, intent, scope, sort, search])

  const counts = useMemo(() => Object.fromEntries(STATUSES.map((s) => [s, (rows || []).filter((t) => s === 'all' || t.status === s).length])), [rows])
  const exportView = () => {
    const cols = ['id', 'status', 'priority', 'intent', 'confidence', 'queue', 'assignee', 'owner', 'created', 'due', 'message']
    const q = (v) => (v == null ? '' : /[",\n]/.test(String(v)) ? `"${String(v).replace(/"/g, '""')}"` : String(v))
    download('traveldesk-view.csv', [cols.join(','), ...list.map((t) => cols.map((c) => q(c === 'confidence' ? t[c].toFixed(4) : t[c])).join(','))].join('\n'), 'text/csv')
  }
  const bulk = async (patch, label) => {
    let ok = 0
    for (const id of sel) { try { await api.update(id, patch); ok++ } catch {} }
    toast(`${label}: ${ok} of ${sel.length} updated`); setSel([]); refresh()
  }
  const clear = () => { setStatus('all'); setQueue(''); setPriority(''); setIntent(''); setScope('all'); location.hash = '/tickets' }
  const filtered = status !== 'all' || queue || priority || intent || scope !== 'all'

  return (
    <div className="stack">
      <div className="row between" style={{ marginTop: 8 }}>
        <div><h1>{staff ? 'Tickets' : 'My enquiries'}</h1><div className="muted">{list.length} shown{search ? ` for “${search}”` : ''}</div></div>
        <div className="row">
          {staff && <div className="row" role="group" aria-label="View" style={{ background: 'var(--surface-3)', borderRadius: 20, padding: 4 }}>
            {['list', 'table'].map((v) => <button key={v} className={'btn sm ' + (view === v ? '' : 'text')} onClick={() => setView(v)} aria-pressed={view === v}><Icon name={v === 'list' ? 'list' : 'table'} size={18} />{v === 'list' ? 'List' : 'Table'}</button>)}
          </div>}
          <button className="btn outline sm" onClick={exportView} disabled={!list.length}><Icon name="download" size={18} />Export view</button>
          {!staff && <button className="btn sm" onClick={() => compose({})}><Icon name="add" size={18} />New</button>}
        </div>
      </div>

      <div className="row" role="toolbar" aria-label="Status filter">
        {STATUSES.map((s) => <button key={s} className={'chip' + (status === s ? ' on' : '')} onClick={() => setStatus(s)} aria-pressed={status === s}>{status === s && <Icon name="check" size={16} />}{s === 'all' ? 'All' : s[0].toUpperCase() + s.slice(1)} <span className="muted">{counts[s]}</span></button>)}
      </div>
      <div className="row">
        {staff && <select className="select" style={{ width: 'auto' }} value={scope} onChange={(e) => setScope(e.target.value)} aria-label="Scope">
          <option value="all">Everything I can see</option>{user.role === 'agent' && <option value="mine">Assigned to me</option>}<option value="unassigned">Unassigned</option><option value="breached">SLA breached</option>
        </select>}
        <select className="select" style={{ width: 'auto' }} value={queue} onChange={(e) => setQueue(e.target.value)} aria-label="Queue"><option value="">All queues</option>{ALL_QUEUES.map((q) => <option key={q}>{q}</option>)}</select>
        <select className="select" style={{ width: 'auto' }} value={intent} onChange={(e) => setIntent(e.target.value)} aria-label="Intent"><option value="">All intents</option>{LABELS.map((l) => <option key={l} value={l}>{INTENT[l].label}</option>)}</select>
        <select className="select" style={{ width: 'auto' }} value={priority} onChange={(e) => setPriority(e.target.value)} aria-label="Priority"><option value="">Any priority</option><option value="high">High</option><option value="normal">Normal</option></select>
        <select className="select" style={{ width: 'auto' }} value={sort} onChange={(e) => setSort(e.target.value)} aria-label="Sort">
          <option value="newest">Newest first</option><option value="oldest">Oldest first</option>{staff && <option value="due">SLA due soonest</option>}{staff && <option value="priority">Priority</option>}{staff && <option value="confidence">Lowest AI confidence</option>}
        </select>
        {filtered && <button className="btn text sm" onClick={clear}>Clear filters</button>}
      </div>

      {sel.length > 0 && user.role === 'admin' && (
        <div className="banner" style={{ alignItems: 'center' }}>
          <b>{sel.length} selected</b>
          {agents.map((a) => <button key={a.name} className="btn tonal sm" onClick={() => bulk({ assignee: a.name }, `Assigned to ${a.display}`)}>Assign to {a.display.split(' ')[0]}</button>)}
          <button className="btn tonal sm" onClick={() => bulk({ priority: 'high' }, 'Priority raised')}>Mark high priority</button>
          <button className="btn text sm" onClick={() => setSel([])}>Cancel</button>
        </div>
      )}

      {!rows ? <div className="skeleton" style={{ height: 300 }} /> : list.length === 0 ? (
        <div className="card"><Empty icon="search" title="No tickets match">{filtered || search ? 'Try clearing the filters or search.' : staff ? 'New enquiries will appear here.' : 'Raise your first enquiry with the New enquiry button.'}</Empty></div>
      ) : view === 'list' || !staff ? (
        <div className="card" style={{ padding: 8 }}><div className="list">{list.map((t) => <TicketRow key={t.id} t={t} staff={staff} onClick={() => go('t/' + t.id)} />)}</div></div>
      ) : (
        <div className="card" style={{ padding: 0 }}>
          <div className="table-wrap">
            <table className="t">
              <thead><tr>
                {user.role === 'admin' && <th><input type="checkbox" aria-label="Select all" checked={sel.length === list.length} onChange={(e) => setSel(e.target.checked ? list.map((t) => t.id) : [])} /></th>}
                <th>Ticket</th><th>Enquiry</th><th>AI intent</th><th className="num">Conf.</th><th>Queue</th><th>Priority</th><th>Status</th><th>Assignee</th><th>SLA</th>
              </tr></thead>
              <tbody>
                {list.map((t) => {
                  const d = dueIn(t.due)
                  return (
                    <tr key={t.id} className="click" onClick={() => go('t/' + t.id)}>
                      {user.role === 'admin' && <td onClick={(e) => e.stopPropagation()}><input type="checkbox" aria-label={'Select ' + t.id} checked={sel.includes(t.id)} onChange={(e) => setSel(e.target.checked ? [...sel, t.id] : sel.filter((x) => x !== t.id))} /></td>}
                      <td className="mono">{t.id}<div className="small muted">{ago(t.created)}</div></td>
                      <td style={{ maxWidth: 320 }}><div style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{t.message}</div><div className="small muted">{t.owner} · {t.channel}</div></td>
                      <td><span className="row" style={{ flexWrap: 'nowrap' }}><IntentAvatar intent={t.intent} size={24} />{INTENT[t.intent].label}{t.intent !== t.predicted_intent && <span className="tag warn" title={`AI predicted ${t.predicted_intent}`}>corrected</span>}</span></td>
                      <td className="num">{pct(t.confidence)}</td>
                      <td><QueueTag q={t.queue} /></td>
                      <td><PriorityTag p={t.priority} /></td>
                      <td><StatusTag s={t.status} /></td>
                      <td>{t.assignee || <span className="muted">—</span>}</td>
                      <td className="small" style={{ whiteSpace: 'nowrap', color: d.cls === 'bad' && !['resolved', 'closed'].includes(t.status) ? 'var(--bad)' : undefined }}>{['resolved', 'closed'].includes(t.status) ? <span className="muted">Done</span> : d.text}</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  )
}
