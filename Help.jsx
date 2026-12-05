import React, { useEffect, useState } from 'react'
import { useApp } from '../App.jsx'
import { LABELS, api } from '../lib/api.js'
import { Dialog, Empty, INTENT, Icon, IntentAvatar, useToast } from '../ui.jsx'

const FAQ = [
  ['How fast will I get a reply?', 'Disruption and urgent enquiries are high priority with a 4-hour target. Everything else is answered within 24 hours.'],
  ['How does the AI decide where my enquiry goes?', 'A text classifier reads your message and picks one of eight travel topics. If it is not confident, or you ask about two things at once, a person reviews it first.'],
  ['Can I reopen a resolved enquiry?', 'Yes – simply reply to it and it moves back to open.'],
  ['Is my data safe?', 'This is a research prototype that should only contain synthetic data. Never enter real card, passport or password details.'],
]

export default function Help() {
  const { user, tick, refresh, compose } = useApp()
  const toast = useToast()
  const [kb, setKb] = useState([])
  const [f, setF] = useState('')
  const [q, setQ] = useState('')
  const [open, setOpen] = useState(null)
  const [add, setAdd] = useState(false)
  const [draft, setDraft] = useState({ intent: 'general', title: '', body: '' })
  useEffect(() => { api.kb().then(setKb) }, [tick])
  const list = kb.filter((k) => (!f || k.intent === f) && (!q || (k.title + k.body).toLowerCase().includes(q.toLowerCase())))
  const save = async () => { try { await api.kbAdd(draft); toast('Article published'); setAdd(false); setDraft({ intent: 'general', title: '', body: '' }); refresh() } catch (e) { toast(e.message, 'error') } }
  const del = async (id) => { await api.kbDelete(id); toast('Article removed'); refresh() }
  return (
    <div className="stack" style={{ marginTop: 8 }}>
      <section className="hero">
        <h1>Help centre</h1>
        <p style={{ margin: '6px 0 16px' }}>Guides for every stage of your journey</p>
        <div className="search" style={{ background: 'var(--surface)', maxWidth: 560 }}><Icon name="search" /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search articles" aria-label="Search articles" /></div>
      </section>
      <div className="row">
        <button className={'chip' + (!f ? ' on' : '')} onClick={() => setF('')}>All</button>
        {LABELS.map((l) => <button key={l} className={'chip' + (f === l ? ' on' : '')} onClick={() => setF(l)}><span className="dot" style={{ background: INTENT[l].color }} />{INTENT[l].label}</button>)}
        {user.role === 'admin' && <button className="btn sm" style={{ marginLeft: 'auto' }} onClick={() => setAdd(true)}><Icon name="add" size={18} />New article</button>}
      </div>
      {list.length === 0 ? <div className="card"><Empty icon="book" title="No articles found">Try another topic.</Empty></div> : (
        <div className="grid g3">
          {list.map((a) => (
            <div key={a.id} className="card" style={{ cursor: 'pointer' }} onClick={() => setOpen(a)}>
              <div className="row between"><IntentAvatar intent={a.intent} size={40} /><span className="tag">{INTENT[a.intent].label}</span></div>
              <h3 style={{ marginTop: 12 }}>{a.title}</h3>
              <p className="small muted" style={{ marginBottom: 0 }}>{a.body.length > 110 ? a.body.slice(0, 108) + '…' : a.body}</p>
            </div>
          ))}
        </div>
      )}
      <div className="section-title"><h2>Frequently asked questions</h2></div>
      <div className="card" style={{ padding: 8 }}>
        {FAQ.map(([qq, aa]) => <details key={qq} style={{ padding: '12px 14px', borderRadius: 12 }}><summary style={{ cursor: 'pointer', fontWeight: 500 }}>{qq}</summary><p className="muted" style={{ marginBottom: 0 }}>{aa}</p></details>)}
      </div>
      {user.role === 'customer' && <div className="banner"><Icon name="agent" size={20} /><div style={{ flex: 1 }}>Can't find what you need?</div><button className="btn sm" onClick={() => compose({})}>Contact us</button></div>}
      {open && <Dialog title={open.title} onClose={() => setOpen(null)} actions={user.role === 'admin' ? <button className="btn danger" onClick={() => { del(open.id); setOpen(null) }}><Icon name="delete" size={18} />Delete</button> : user.role === 'customer' ? <button className="btn" onClick={() => { setOpen(null); compose({}) }}>Still need help?</button> : null}>
        <div className="row" style={{ marginBottom: 12 }}><IntentAvatar intent={open.intent} size={32} /><span className="tag">{INTENT[open.intent].label}</span></div>
        <p style={{ fontSize: 15 }}>{open.body}</p>
      </Dialog>}
      {add && <Dialog title="New article" onClose={() => setAdd(false)} actions={<><button className="btn text" onClick={() => setAdd(false)}>Cancel</button><button className="btn" onClick={save} disabled={draft.title.length < 3 || draft.body.length < 3}>Publish</button></>}>
        <div className="field"><label>Topic</label><select className="select" value={draft.intent} onChange={(e) => setDraft({ ...draft, intent: e.target.value })}>{LABELS.map((l) => <option key={l} value={l}>{INTENT[l].label}</option>)}</select></div>
        <div className="field"><label>Title</label><input className="input" value={draft.title} onChange={(e) => setDraft({ ...draft, title: e.target.value })} /></div>
        <div className="field"><label>Body</label><textarea className="textarea" value={draft.body} onChange={(e) => setDraft({ ...draft, body: e.target.value })} /></div>
      </Dialog>}
    </div>
  )
}
