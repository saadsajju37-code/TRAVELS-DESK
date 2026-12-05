import React, { useState } from 'react'
import { useApp } from '../App.jsx'
import { MODEL, OFFLINE, api } from '../lib/api.js'
import { Avatar, Dialog, Icon, download, useToast } from '../ui.jsx'

function Row({ icon, title, sub, children, onClick }) {
  return (
    <div className="li" style={{ cursor: onClick ? 'pointer' : 'default' }} onClick={onClick}>
      <div className="avatar" style={{ background: 'var(--surface-3)', color: 'var(--text-2)' }}><Icon name={icon} size={20} /></div>
      <div className="body"><div className="title">{title}</div>{sub && <div className="sub" style={{ whiteSpace: 'normal' }}>{sub}</div>}</div>
      <div className="end">{children}</div>
    </div>
  )
}

export default function Settings() {
  const { user, theme, setTheme, logout, refresh } = useApp()
  const toast = useToast()
  const [confirm, setConfirm] = useState(false)
  const [shortcuts, setShortcuts] = useState(false)
  const reset = async () => { await api.reset(); setConfirm(false); toast('Local data cleared'); refresh() }
  return (
    <div className="stack" style={{ marginTop: 8, maxWidth: 760 }}>
      <div className="card" style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
        <div style={{ transform: 'scale(1.6)', margin: 14 }}><Avatar name={user.display} /></div>
        <div style={{ flex: 1 }}><h2>{user.display}</h2><div className="muted">{user.email} · {user.role[0].toUpperCase() + user.role.slice(1)}</div></div>
        <button className="btn outline" onClick={logout}><Icon name="logout" size={18} />Sign out</button>
      </div>
      <div className="card" style={{ padding: 8 }}>
        <div className="small muted" style={{ padding: '10px 12px 0', fontWeight: 500 }}>Appearance</div>
        <Row icon={theme === 'dark' ? 'moon' : 'sun'} title="Dark theme" sub="Also follows your device on first visit">
          <button className={'chip' + (theme === 'dark' ? ' on' : '')} role="switch" aria-checked={theme === 'dark'} onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}>{theme === 'dark' ? 'On' : 'Off'}</button>
        </Row>
        <Row icon="bolt" title="Keyboard shortcuts" sub="/ to search · n for new enquiry · Ctrl/⌘ + Enter to send" onClick={() => setShortcuts(true)}><Icon name="more" /></Row>
      </div>
      <div className="card" style={{ padding: 8 }}>
        <div className="small muted" style={{ padding: '10px 12px 0', fontWeight: 500 }}>Workspace</div>
        <Row icon={OFFLINE ? 'lock' : 'refresh'} title={OFFLINE ? 'Offline edition' : 'Connected to API'} sub={OFFLINE ? 'Model runs in this browser; data is kept in local storage on this device only.' : 'FastAPI backend with SQLite/PostgreSQL storage, hashed passwords and expiring sessions.'} />
        <Row icon="spark" title="Triage model" sub={`${MODEL.version} · threshold ${MODEL.threshold} · challenge accuracy ${(MODEL.metrics.challenge_accuracy * 100).toFixed(1)}%`} />
        {user.role === 'admin' && <>
          <Row icon="download" title="Export tickets (CSV)" onClick={async () => download('traveldesk-tickets.csv', await api.exportCsv(), 'text/csv')}><Icon name="download" /></Row>
          <Row icon="download" title="Export audit trail (JSON)" onClick={async () => download('traveldesk-audit.json', JSON.stringify(await api.exportAudit(), null, 2), 'application/json')}><Icon name="download" /></Row>
          <Row icon="spark" title="Load 40 demo tickets" sub="Spread across the last 14 days, with assignments, resolutions and ratings" onClick={async () => { await api.seed(40); toast('Demo data added'); refresh() }}><Icon name="add" /></Row>
          {OFFLINE && <Row icon="delete" title="Reset local data" sub="Removes all tickets, messages and audit entries from this browser" onClick={() => setConfirm(true)}><Icon name="delete" /></Row>}
        </>}
      </div>
      <div className="card filled small">
        <b style={{ fontWeight: 500 }}>About</b>
        <p className="muted" style={{ marginBottom: 0 }}>TravelDesk AI v2 – UWS MSc research prototype for AI-assisted travel enquiry triage. Synthetic enquiries only. Not connected to any airline, booking or payment system.</p>
      </div>
      {confirm && <Dialog title="Reset local data?" onClose={() => setConfirm(false)} actions={<><button className="btn text" onClick={() => setConfirm(false)}>Cancel</button><button className="btn danger" onClick={reset}>Reset</button></>}>
        <p>All tickets, replies, notes, notifications and audit entries stored in this browser will be deleted. This cannot be undone. Export first if you need a copy.</p>
      </Dialog>}
      {shortcuts && <Dialog title="Keyboard shortcuts" onClose={() => setShortcuts(false)}>
        <table className="t"><tbody>{[['/', 'Focus search'], ['n', 'New enquiry (customers)'], ['Ctrl / ⌘ + Enter', 'Send reply · analyse in AI Lab'], ['Esc', 'Close dialogs']].map(([k, v]) => <tr key={k}><td><span className="kbd">{k}</span></td><td>{v}</td></tr>)}</tbody></table>
      </Dialog>}
    </div>
  )
}
