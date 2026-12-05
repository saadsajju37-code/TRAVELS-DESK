import React, { useState } from 'react'
import { api, OFFLINE } from '../lib/api.js'
import { Avatar, Icon, INTENT, Logo } from '../ui.jsx'

const ACCOUNTS = [
  { name: 'customer', display: 'Aisha Rahman', role: 'Customer', note: 'Raise and track enquiries' },
  { name: 'customer2', display: 'Daniel Okafor', role: 'Customer', note: 'Shows ticket isolation' },
  { name: 'agent', display: 'Priya Nair', role: 'Agent', note: 'Works assigned tickets' },
  { name: 'agent2', display: 'Tom Walker', role: 'Agent', note: 'Second agent for workload' },
  { name: 'admin', display: 'Operations Admin', role: 'Admin', note: 'Routing, analytics, AI lab' },
]

export default function Login({ onLogin, theme, setTheme }) {
  const [name, setName] = useState('customer')
  const [pw, setPw] = useState('DemoOnly123!')
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const submit = async (e) => {
    e.preventDefault(); setBusy(true); setErr('')
    try { onLogin(await api.login(name, pw)) } catch (x) { setErr(x.message) } finally { setBusy(false) }
  }
  return (
    <div className="login-wrap">
      <section className="login-art" aria-hidden>
        <div style={{ position: 'absolute', inset: 0 }}>
          {Object.entries(INTENT).map(([k, m], i) => (
            <div key={k} style={{ position: 'absolute', left: `${12 + (i % 4) * 21}%`, top: `${14 + Math.floor(i / 4) * 22 + (i % 2) * 6}%`, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8 }}>
              <div style={{ width: 64, height: 64, borderRadius: '50%', background: m.color, display: 'grid', placeItems: 'center', color: '#fff', boxShadow: '0 6px 20px rgba(0,0,0,.15)' }}><Icon name={m.icon} size={30} /></div>
              <span style={{ fontSize: 12, fontWeight: 500 }}>{m.label}</span>
            </div>
          ))}
        </div>
        <div style={{ position: 'relative' }}>
          <h1 style={{ fontSize: 36, lineHeight: '44px', maxWidth: 460 }}>Every travel enquiry, routed to the right team in milliseconds.</h1>
          <p style={{ fontSize: 16, maxWidth: 460, opacity: .85 }}>Hybrid AI triage with explanations, confidence-gated human review, SLAs and full audit trail.</p>
        </div>
      </section>
      <section className="login-form">
        <div className="row between" style={{ marginBottom: 28 }}>
          <Logo size={44} word />
          <button className="icon-btn" onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')} aria-label="Toggle dark mode"><Icon name={theme === 'dark' ? 'sun' : 'moon'} /></button>
        </div>
        <h2 style={{ fontSize: 28, marginBottom: 6 }}>Sign in</h2>
        <p className="muted" style={{ marginTop: 0 }}>Choose a demo account{OFFLINE ? ' · offline edition (runs fully in your browser)' : ''}</p>
        <form onSubmit={submit}>
          <div role="radiogroup" aria-label="Demo account" style={{ margin: '16px 0' }}>
            {ACCOUNTS.map((a) => (
              <button type="button" role="radio" aria-checked={name === a.name} key={a.name} className={'account' + (name === a.name ? ' on' : '')} onClick={() => setName(a.name)}>
                <Avatar name={a.display} />
                <div style={{ flex: 1 }}><div style={{ fontWeight: 500 }}>{a.display}</div><div className="small muted">{a.role} · {a.note}</div></div>
                {name === a.name && <Icon name="check" style={{ color: 'var(--primary)' }} />}
              </button>
            ))}
          </div>
          <div className="field">
            <label htmlFor="pw">Password</label>
            <input id="pw" className="input" type="password" value={pw} onChange={(e) => setPw(e.target.value)} autoComplete="current-password" />
          </div>
          {err && <div className="banner warn" role="alert" style={{ marginBottom: 12 }}><Icon name="warning" size={20} />{err}</div>}
          <button className="btn" style={{ width: '100%', height: 48, borderRadius: 24 }} disabled={busy}>{busy ? 'Signing in…' : 'Continue'}</button>
        </form>
        <div className="banner" style={{ marginTop: 20 }}><Icon name="lock" size={20} /><span>Research prototype. Demo password <b>DemoOnly123!</b>. Synthetic data only – never enter real personal, passport or payment details.</span></div>
      </section>
    </div>
  )
}
