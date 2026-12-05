import React, { createContext, useCallback, useContext, useEffect, useState } from 'react'
import { api, OFFLINE } from './lib/api.js'
import { Avatar, Icon, Logo, ago, useToast } from './ui.jsx'
import Login from './pages/Login.jsx'
import Home from './pages/Home.jsx'
import Tickets from './pages/Tickets.jsx'
import TicketDetail from './pages/TicketDetail.jsx'
import NewTicket from './pages/NewTicket.jsx'
import Insights from './pages/Insights.jsx'
import Lab from './pages/Lab.jsx'
import Help from './pages/Help.jsx'
import Settings from './pages/Settings.jsx'

const Ctx = createContext(null)
export const useApp = () => useContext(Ctx)

function useHashRoute() {
  const read = () => (location.hash.replace(/^#\/?/, '') || 'home').split('?')[0]
  const [route, setRoute] = useState(read)
  useEffect(() => { const f = () => setRoute(read()); addEventListener('hashchange', f); return () => removeEventListener('hashchange', f) }, [])
  return [route, (r) => { location.hash = '/' + r }]
}

export default function App() {
  const toast = useToast()
  const [user, setUser] = useState(null)
  const [booting, setBooting] = useState(true)
  const [route, go] = useHashRoute()
  const [theme, setTheme] = useState(() => localStorage.getItem('td-theme') || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'))
  const [tick, setTick] = useState(0)
  const [compose, setCompose] = useState(null)
  const [notes, setNotes] = useState([])
  const [drawer, setDrawer] = useState(false)
  const [q, setQ] = useState('')
  const refresh = useCallback(() => setTick((t) => t + 1), [])

  useEffect(() => { document.documentElement.dataset.theme = theme; localStorage.setItem('td-theme', theme) }, [theme])
  useEffect(() => { api.me().then(setUser).catch(() => {}).finally(() => setBooting(false)) }, [])
  useEffect(() => {
    if (!user) return
    const load = () => api.notifications().then(setNotes).catch(() => {})
    load()
    const id = setInterval(load, 20000)
    return () => clearInterval(id)
  }, [user, tick])
  useEffect(() => {
    const k = (e) => {
      if (['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName)) return
      if (e.key === '/') { e.preventDefault(); document.getElementById('global-search')?.focus() }
      if (e.key === 'n' && user?.role === 'customer') setCompose({})
    }
    addEventListener('keydown', k); return () => removeEventListener('keydown', k)
  }, [user])

  if (booting) return <div style={{ display: 'grid', placeItems: 'center', height: '100%' }}><Logo size={56} /></div>
  if (!user) return <Login onLogin={(u) => { setUser(u); go('home'); toast(`Signed in as ${u.display}`) }} theme={theme} setTheme={setTheme} />

  const staff = user.role !== 'customer'
  const nav = [
    { id: 'home', label: 'Home', icon: 'home' },
    { id: 'tickets', label: staff ? 'Tickets' : 'Enquiries', icon: 'list' },
    ...(staff ? [{ id: 'insights', label: 'Insights', icon: 'chart' }, { id: 'lab', label: 'AI Lab', icon: 'spark' }] : []),
    { id: 'help', label: 'Help', icon: 'book' },
    { id: 'settings', label: 'Settings', icon: 'tune' },
  ]
  const base = route.split('/')[0]
  const active = base === 't' ? 'tickets' : base
  const unread = notes.filter((n) => !n.seen).length
  const logout = async () => { await api.logout(); setUser(null); location.hash = '' }
  const ctx = { user, go, refresh, tick, compose: (pre) => setCompose(pre || {}), theme, setTheme, logout, search: q, setSearch: setQ }

  let page
  if (base === 't') page = <TicketDetail id={route.split('/')[1]} key={route} />
  else if (base === 'tickets') page = <Tickets />
  else if (base === 'insights' && staff) page = <Insights />
  else if (base === 'lab' && staff) page = <Lab />
  else if (base === 'help') page = <Help />
  else if (base === 'settings') page = <Settings />
  else page = <Home />

  const NavItems = () => nav.map((n) => (
    <button key={n.id} className={'rail-item' + (active === n.id ? ' active' : '')} onClick={() => go(n.id)} aria-current={active === n.id ? 'page' : undefined}>
      <span className="pill"><Icon name={n.icon} /></span>{n.label}
    </button>
  ))

  return (
    <Ctx.Provider value={ctx}>
      <div className="shell">
        <nav className="rail" aria-label="Main">
          <div className="logo"><Logo size={44} /></div>
          <NavItems />
          <div className="spacer" />
          <button className="icon-btn" onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')} aria-label="Toggle dark mode" title="Toggle dark mode"><Icon name={theme === 'dark' ? 'sun' : 'moon'} /></button>
        </nav>
        <div className="main">
          <header className="topbar">
            <form className="search" role="search" onSubmit={(e) => { e.preventDefault(); go('tickets') }}>
              <Icon name="search" />
              <input id="global-search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={staff ? 'Search tickets, IDs or messages' : 'Search your enquiries'} aria-label="Search" />
              {q ? <button type="button" className="icon-btn" aria-label="Clear search" onClick={() => setQ('')}><Icon name="close" size={20} /></button> : <span className="kbd" style={{ marginRight: 10 }}>/</span>}
            </form>
            <span className="mode-badge" title={OFFLINE ? 'In-browser model and local storage' : 'Connected to FastAPI backend'}>{OFFLINE ? 'Offline edition' : 'Live API'}</span>
            <button className="icon-btn" aria-label={`Notifications, ${unread} unread`} onClick={() => { setDrawer(true); api.notificationsRead().then(refresh) }}>
              <Icon name="bell" />{unread > 0 && <span className="badge">{unread}</span>}
            </button>
            <button className="icon-btn" onClick={() => go('settings')} aria-label="Account" title={`${user.display} · ${user.role}`}><Avatar name={user.display} size="sm" /></button>
          </header>
          <main className="page" id="main">{page}</main>
        </div>
        <nav className="bottom-nav" aria-label="Main mobile"><NavItems /></nav>
      </div>
      {user.role === 'customer' && base !== 't' && (
        <button className="fab" onClick={() => setCompose({})}><Icon name="edit" />New enquiry</button>
      )}
      {compose && <NewTicket preset={compose} onClose={() => setCompose(null)} onCreated={(t) => { setCompose(null); refresh(); go('t/' + t.id) }} />}
      {drawer && (
        <>
          <div className="scrim" style={{ background: 'rgba(0,0,0,.2)' }} onClick={() => setDrawer(false)} />
          <aside className="drawer" aria-label="Notifications">
            <div className="row between" style={{ marginBottom: 12 }}><h2>Notifications</h2><button className="icon-btn" aria-label="Close" onClick={() => setDrawer(false)}><Icon name="close" /></button></div>
            {notes.length === 0 && <div className="empty"><div className="icon-big"><Icon name="bell" size={30} /></div>You're all caught up</div>}
            <div className="list">
              {notes.map((n) => (
                <button key={n.id} className="li" onClick={() => { setDrawer(false); go('t/' + n.ticket) }}>
                  <div className="avatar" style={{ background: n.seen ? 'var(--outline-2)' : 'var(--primary)' }}><Icon name="bell" size={18} /></div>
                  <div className="body"><div className="title" style={{ whiteSpace: 'normal' }}>{n.body}</div><div className="sub">{ago(n.created)}</div></div>
                </button>
              ))}
            </div>
          </aside>
        </>
      )}
    </Ctx.Provider>
  )
}
