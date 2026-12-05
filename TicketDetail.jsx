import React, { useEffect, useState } from 'react'
import { useApp } from '../App.jsx'
import { ALL_QUEUES, LABELS, TRANSITIONS, api } from '../lib/api.js'
import { Avatar, Empty, INTENT, Icon, IntentAvatar, PriorityTag, QueueTag, StatusTag, ago, dueIn, fmtDate, pct, useToast } from '../ui.jsx'
import AiPanel from './AiPanel.jsx'

const FLOW = ['open', 'assigned', 'pending', 'resolved']

function Stepper({ status }) {
  const idx = status === 'closed' ? 4 : FLOW.indexOf(status)
  return (
    <div className="stepper" aria-label={`Status ${status}`}>
      {FLOW.map((s, i) => (
        <React.Fragment key={s}>
          {i > 0 && <div className={'step-line' + (i <= idx ? ' done' : '')} />}
          <div className={'step' + (i <= idx ? ' done' : '')}><span className="n">{i < idx || status === 'closed' ? <Icon name="check" size={14} /> : i + 1}</span><span>{s[0].toUpperCase() + s.slice(1)}</span></div>
        </React.Fragment>
      ))}
    </div>
  )
}

function Stars({ value, onChange }) {
  return <div className="stars" role="radiogroup" aria-label="Rating">{[1, 2, 3, 4, 5].map((n) => <button key={n} role="radio" aria-checked={value === n} aria-label={`${n} star`} className={n <= value ? 'on' : ''} onClick={() => onChange(n)}><Icon name="star" size={32} /></button>)}</div>
}

export default function TicketDetail({ id }) {
  const { user, go, refresh, tick } = useApp()
  const toast = useToast()
  const staff = user.role !== 'customer'
  const [t, setT] = useState(null)
  const [err, setErr] = useState('')
  const [reply, setReply] = useState('')
  const [priv, setPriv] = useState(false)
  const [agents, setAgents] = useState([])
  const [form, setForm] = useState({})
  const [rating, setRating] = useState(0)
  const [comment, setComment] = useState('')
  const [tab, setTab] = useState('ai')

  const load = () => api.ticket(id).then((x) => { setT(x); setForm({ status: x.status, queue: x.queue, priority: x.priority, assignee: x.assignee || '', intent: x.intent }); setRating(x.csat || 0) }).catch((e) => setErr(e.message))
  useEffect(() => { load() }, [id, tick])
  useEffect(() => { if (staff) api.users().then((u) => setAgents(u.filter((x) => x.role === 'agent'))).catch(() => {}) }, [])

  if (err) return <div className="card" style={{ marginTop: 16 }}><Empty icon="warning" title="Ticket unavailable">{err}<div style={{ marginTop: 12 }}><button className="btn" onClick={() => go('tickets')}>Back to list</button></div></Empty></div>
  if (!t) return <div className="skeleton" style={{ height: 400, marginTop: 16 }} />

  const done = ['resolved', 'closed'].includes(t.status)
  const d = dueIn(t.due)
  const save = async (patch, msg = 'Ticket updated') => {
    try { await api.update(id, patch); toast(msg); refresh() } catch (e) { toast(e.message, 'error') }
  }
  const saveForm = () => {
    const p = {}
    for (const k of ['status', 'queue', 'priority', 'intent']) if (form[k] !== t[k]) p[k] = form[k]
    if ((form.assignee || '') !== (t.assignee || '')) p.assignee = form.assignee
    if (!Object.keys(p).length) return toast('No changes to save')
    save(p)
  }
  const send = async () => {
    if (!reply.trim()) return
    try { await api.message(id, reply, priv); setReply(''); toast(priv ? 'Private note added' : 'Reply sent'); refresh() } catch (e) { toast(e.message, 'error') }
  }
  const rate = async () => { try { await api.rate(id, rating, comment); toast('Thanks for your feedback!'); refresh() } catch (e) { toast(e.message, 'error') } }
  const nameOf = (n) => (n === user.name ? 'You' : n === t.owner ? (staff ? t.owner : 'You') : 'TravelDesk')

  return (
    <div className="stack" style={{ marginTop: 8 }}>
      <div className="row" style={{ flexWrap: 'nowrap', alignItems: 'flex-start' }}>
        <button className="icon-btn" onClick={() => history.length > 1 ? history.back() : go('tickets')} aria-label="Back"><Icon name="back" /></button>
        <IntentAvatar intent={t.intent} size={48} />
        <div style={{ flex: 1, minWidth: 0 }}>
          <div className="row"><span className="mono muted">{t.id}</span><StatusTag s={t.status} /><PriorityTag p={t.priority} /><QueueTag q={t.queue} />{t.sla_breached && <span className="tag bad"><Icon name="clock" size={14} />SLA breached</span>}</div>
          <h1 style={{ fontSize: 22, lineHeight: '30px', marginTop: 4, overflowWrap: 'anywhere' }}>{t.subject || t.message}</h1>
          <div className="small muted">Opened {fmtDate(t.created)} via {t.channel}{t.booking_ref ? ` · booking ${t.booking_ref}` : ''}{!done ? ` · ${d.text}` : ''}</div>
        </div>
      </div>
      <div className="card" style={{ padding: '14px 20px' }}><Stepper status={t.status} /></div>

      <div className="grid" style={{ gridTemplateColumns: 'minmax(0, 1.6fr) minmax(300px, 1fr)', alignItems: 'start' }} id="detail-grid">
        <style>{`@media (max-width: 1000px){#detail-grid{grid-template-columns:1fr!important}}`}</style>
        <div className="stack">
          <div className="card">
            <div className="card-head"><h3><Icon name="inbox" size={20} style={{ color: 'var(--primary)' }} />Conversation</h3><span className="small muted">{t.messages.length + 1} message{t.messages.length ? 's' : ''}</span></div>
            <div className="thread">
              <div className={'bubble ' + (user.name === t.owner ? 'me' : 'them')}>{t.message}<div className="meta">{staff ? t.owner : 'You'} · {fmtDate(t.created)}</div></div>
              {t.messages.map((m) => (
                <div key={m.id} className={'bubble ' + (m.private ? 'private' : m.actor === user.name || (!staff && m.actor === t.owner) ? 'me' : 'them')}>
                  {m.private ? <div className="small" style={{ fontWeight: 600, marginBottom: 4 }}><Icon name="shield" size={14} style={{ verticalAlign: -2 }} /> Private note · staff only</div> : null}
                  {m.body}
                  <div className="meta">{m.private ? m.actor : nameOf(m.actor)} · {fmtDate(m.created)}</div>
                </div>
              ))}
            </div>
            {t.status !== 'closed' && (
              <div style={{ marginTop: 16 }}>
                {staff && (
                  <div className="row" style={{ marginBottom: 8 }}>
                    <button className={'chip' + (!priv ? ' on' : '')} onClick={() => setPriv(false)}><Icon name="send" size={16} />Reply to customer</button>
                    <button className={'chip' + (priv ? ' on' : '')} onClick={() => setPriv(true)}><Icon name="shield" size={16} />Private note</button>
                    {t.suggested_reply && !priv && <button className="btn text sm" onClick={() => setReply(t.suggested_reply)}><Icon name="spark" size={16} />Use suggested reply</button>}
                  </div>
                )}
                <div className="composer" style={priv ? { background: 'var(--warn-bg)' } : undefined}>
                  <textarea value={reply} onChange={(e) => setReply(e.target.value)} placeholder={priv ? 'Note visible to staff only' : staff ? 'Write a reply the customer will see' : done ? 'Reply to reopen this enquiry' : 'Add more details'} aria-label="Message"
                    onKeyDown={(e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) send() }} rows={2} />
                  <button className="btn" onClick={send} disabled={!reply.trim()} aria-label="Send" style={{ width: 48, padding: 0 }}><Icon name="send" size={20} /></button>
                </div>
                <div className="small muted" style={{ marginTop: 6 }}>Ctrl/⌘ + Enter to send</div>
              </div>
            )}
          </div>

          {!staff && done && (
            <div className="card tonal">
              <h3>{t.csat ? 'Thanks for rating us' : 'How did we do?'}</h3>
              <Stars value={rating} onChange={setRating} />
              {!t.csat && rating > 0 && <><textarea className="textarea" style={{ minHeight: 70, marginTop: 8 }} placeholder="Anything we could do better? (optional)" value={comment} onChange={(e) => setComment(e.target.value)} /><button className="btn" style={{ marginTop: 8 }} onClick={rate}>Submit rating</button></>}
              {t.csat_comment && <p className="small">“{t.csat_comment}”</p>}
            </div>
          )}
        </div>

        <div className="stack">
          {staff ? (
            <div className="card">
              <div className="card-head"><h3><Icon name="tune" size={20} style={{ color: 'var(--primary)' }} />Actions</h3></div>
              {user.role === 'agent' && !t.assignee && <button className="btn" style={{ width: '100%', marginBottom: 12 }} onClick={() => save({ assignee: user.name }, 'Assigned to you')}><Icon name="person" size={18} />Assign to me</button>}
              <div className="grid g2" style={{ gap: 10 }}>
                <div className="field"><label>Status</label><select className="select" value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })}>{[t.status, ...TRANSITIONS[t.status]].map((s) => <option key={s} value={s}>{s[0].toUpperCase() + s.slice(1)}</option>)}</select></div>
                <div className="field"><label>Priority</label><select className="select" value={form.priority} onChange={(e) => setForm({ ...form, priority: e.target.value })}><option value="normal">Normal · 24 h</option><option value="high">High · 4 h</option></select></div>
              </div>
              <div className="field"><label>Intent {t.intent !== t.predicted_intent && <span className="tag warn">AI said {INTENT[t.predicted_intent].label}</span>}</label><select className="select" value={form.intent} onChange={(e) => setForm({ ...form, intent: e.target.value })}>{LABELS.map((l) => <option key={l} value={l}>{INTENT[l].label}</option>)}</select></div>
              <div className="field"><label>Queue</label><select className="select" value={form.queue} onChange={(e) => setForm({ ...form, queue: e.target.value })}>{ALL_QUEUES.map((q) => <option key={q}>{q}</option>)}</select></div>
              {user.role === 'admin' && <div className="field"><label>Assignee</label><select className="select" value={form.assignee} onChange={(e) => setForm({ ...form, assignee: e.target.value })}><option value="">Unassigned</option>{agents.map((a) => <option key={a.name} value={a.name}>{a.display}</option>)}</select></div>}
              <div className="row">
                <button className="btn" onClick={saveForm}>Save changes</button>
                {t.queue === 'Manual Review' && <button className="btn tonal" onClick={() => save({ intent: form.intent }, `Confirmed as ${INTENT[form.intent].label}`)}><Icon name="check" size={18} />Confirm intent & route</button>}
                {TRANSITIONS[t.status].includes('resolved') && <button className="btn outline" onClick={() => save({ status: 'resolved' }, 'Resolved')}>Resolve</button>}
              </div>
            </div>
          ) : (
            <div className="card">
              <div className="card-head"><h3>Your enquiry</h3></div>
              <div className="list">
                <div className="li" style={{ cursor: 'default' }}><IntentAvatar intent={t.intent} size={36} /><div className="body"><div className="title">{INTENT[t.intent].label}</div><div className="sub">Handled by our {t.queue === 'Manual Review' ? 'specialist review' : t.queue} team</div></div></div>
                <div className="li" style={{ cursor: 'default' }}><div className="avatar" style={{ background: 'var(--surface-4)', color: 'var(--text-2)', width: 36, height: 36 }}><Icon name="clock" size={18} /></div><div className="body"><div className="title">{done ? 'Resolved ' + (t.resolved ? ago(t.resolved) : '') : 'Response target'}</div><div className="sub">{done ? 'Reply any time to reopen' : fmtDate(t.due)}</div></div></div>
                <div className="li" style={{ cursor: 'default' }}><div className="avatar" style={{ background: 'var(--surface-4)', color: 'var(--text-2)', width: 36, height: 36 }}><Icon name="agent" size={18} /></div><div className="body"><div className="title">{t.assignee ? 'An agent is on it' : 'Waiting for an agent'}</div><div className="sub">You'll be notified of every update</div></div></div>
              </div>
            </div>
          )}

          {staff && (
            <div className="card">
              <div className="tabs" role="tablist">
                {[['ai', 'AI analysis'], ['kb', 'Knowledge'], ['audit', 'Audit trail']].map(([k, l]) => <button key={k} role="tab" aria-selected={tab === k} className={'tab' + (tab === k ? ' on' : '')} onClick={() => setTab(k)}>{l}</button>)}
              </div>
              {tab === 'ai' && <AiPanel a={t.analysis} />}
              {tab === 'kb' && (t.kb?.length ? t.kb.map((k) => (
                <div key={k.id} className="card filled" style={{ marginBottom: 10, padding: 14 }}>
                  <h3>{k.title}</h3><p className="small" style={{ margin: '6px 0' }}>{k.body}</p>
                  <button className="btn text sm" onClick={() => { setPriv(false); setReply((r) => (r ? r + '\n\n' : '') + k.body) }}><Icon name="add" size={16} />Insert in reply</button>
                </div>
              )) : <Empty icon="book" title="No articles">Add one from the Help centre.</Empty>)}
              {tab === 'audit' && (
                <div className="list">
                  {t.audit.map((a) => (
                    <div key={a.id} className="li" style={{ cursor: 'default', alignItems: 'flex-start' }}>
                      <Avatar name={a.actor} size="sm" />
                      <div className="body"><div style={{ fontSize: 13, overflowWrap: 'anywhere' }}>{a.action}</div><div className="sub">{a.actor} · {fmtDate(a.created)}</div></div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {staff && (
            <div className="card filled">
              <h3 style={{ marginBottom: 8 }}>Details</h3>
              <table className="t"><tbody>
                {[['Customer', t.owner], ['Channel', t.channel], ['Booking ref', t.booking_ref || '—'], ['Created', fmtDate(t.created)], ['SLA due', fmtDate(t.due)], ['Resolved', t.resolved ? fmtDate(t.resolved) : '—'], ['AI confidence', pct(t.confidence, 1)], ['Model', t.model_version], ['CSAT', t.csat ? `${t.csat}/5` : '—']].map(([k, v]) => <tr key={k}><td className="muted">{k}</td><td>{v}</td></tr>)}
              </tbody></table>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
