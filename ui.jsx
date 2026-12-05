import React, { createContext, useContext, useEffect, useRef, useState } from 'react'

// ---------------------------------------------------------------- icons (Material, Apache-2.0 paths)
const P = {
  home: 'M10 20v-6h4v6h5v-8h3L12 3 2 12h3v8z',
  search: 'M15.5 14h-.79l-.28-.27C15.41 12.59 16 11.11 16 9.5 16 5.91 13.09 3 9.5 3S3 5.91 3 9.5 5.91 16 9.5 16c1.61 0 3.09-.59 4.23-1.57l.27.28v.79l5 4.99L20.49 19l-4.99-5zm-6 0C7.01 14 5 11.99 5 9.5S7.01 5 9.5 5 14 7.01 14 9.5 11.99 14 9.5 14z',
  add: 'M19 13h-6v6h-2v-6H5v-2h6V5h2v6h6v2z',
  close: 'M19 6.41L17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12z',
  bell: 'M12 22c1.1 0 2-.9 2-2h-4c0 1.1.89 2 2 2zm6-6v-5c0-3.07-1.64-5.64-4.5-6.32V4c0-.83-.67-1.5-1.5-1.5s-1.5.67-1.5 1.5v.68C7.63 5.36 6 7.92 6 11v5l-2 2v1h16v-1l-2-2z',
  flight: 'M21 16v-2l-8-5V3.5c0-.83-.67-1.5-1.5-1.5S10 2.67 10 3.5V9l-8 5v2l8-2.5V19l-2 1.5V22l3.5-1 3.5 1v-1.5L13 19v-5.5l8 2.5z',
  check: 'M9 16.17L4.83 12l-1.42 1.41L9 19 21 7l-1.41-1.41z',
  back: 'M20 11H7.83l5.59-5.59L12 4 4 12l8 8 1.41-1.41L7.83 13H20v-2z',
  send: 'M2.01 21L23 12 2.01 3 2 10l15 2-15 2z',
  tune: 'M3 17v2h6v-2H3zM3 5v2h10V5H3zm10 16v-2h8v-2h-8v-2h-2v6h2zM7 9v2H3v2h4v2h2V9H7zm14 4v-2H11v2h10zm-6-4h2V7h4V5h-4V3h-2v6z',
  chart: 'M5 9.2h3V19H5zM10.6 5h2.8v14h-2.8zm5.6 8H19v6h-2.8z',
  person: 'M12 12c2.21 0 4-1.79 4-4s-1.79-4-4-4-4 1.79-4 4 1.79 4 4 4zm0 2c-2.67 0-8 1.34-8 4v2h16v-2c0-2.66-5.33-4-8-4z',
  logout: 'M17 7l-1.41 1.41L18.17 11H8v2h10.17l-2.58 2.58L17 17l5-5zM4 5h8V3H4c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h8v-2H4V5z',
  warning: 'M1 21h22L12 2 1 21zm12-3h-2v-2h2v2zm0-4h-2v-4h2v4z',
  help: 'M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm1 17h-2v-2h2v2zm2.07-7.75l-.9.92C13.45 12.9 13 13.5 13 15h-2v-.5c0-1.1.45-2.1 1.17-2.83l1.24-1.26c.37-.36.59-.86.59-1.41 0-1.1-.9-2-2-2s-2 .9-2 2H8c0-2.21 1.79-4 4-4s4 1.79 4 4c0 .88-.36 1.68-.93 2.25z',
  event: 'M17 12h-5v5h5v-5zM16 1v2H8V1H6v2H5c-1.11 0-1.99.9-1.99 2L3 19c0 1.1.89 2 2 2h14c1.1 0 2-.9 2-2V5c0-1.1-.9-2-2-2h-1V1h-2zm3 18H5V8h14v11z',
  cancel: 'M12 2C6.47 2 2 6.47 2 12s4.47 10 10 10 10-4.47 10-10S17.53 2 12 2zm5 13.59L15.59 17 12 13.41 8.41 17 7 15.59 10.59 12 7 8.41 8.41 7 12 10.59 15.59 7 17 8.41 13.41 12 17 15.59z',
  wallet: 'M21 18v1c0 1.1-.9 2-2 2H5c-1.11 0-2-.9-2-2V5c0-1.1.89-2 2-2h14c1.1 0 2 .9 2 2v1h-9c-1.11 0-2 .9-2 2v8c0 1.1.89 2 2 2h9zm-9-2h10V8H12v8zm4-2.5c-.83 0-1.5-.67-1.5-1.5s.67-1.5 1.5-1.5 1.5.67 1.5 1.5-.67 1.5-1.5 1.5z',
  luggage: 'M17 6h-2V3c0-.55-.45-1-1-1h-4c-.55 0-1 .45-1 1v3H7c-1.1 0-2 .9-2 2v11c0 1.1.9 2 2 2 0 .55.45 1 1 1s1-.45 1-1h6c0 .55.45 1 1 1s1-.45 1-1c1.1 0 2-.9 2-2V8c0-1.1-.9-2-2-2zM9.5 18H8V9h1.5v9zm3.25 0h-1.5V9h1.5v9zm.75-12h-3V3.5h3V6zM16 18h-1.5V9H16v9z',
  doc: 'M14 2H6c-1.1 0-1.99.9-1.99 2L4 20c0 1.1.89 2 1.99 2H18c1.1 0 2-.9 2-2V8l-6-6zm2 16H8v-2h8v2zm0-4H8v-2h8v2zm-3-5V3.5L18.5 9H13z',
  edit: 'M3 17.25V21h3.75L17.81 9.94l-3.75-3.75L3 17.25zM20.71 7.04c.39-.39.39-1.02 0-1.41l-2.34-2.34c-.39-.39-1.02-.39-1.41 0l-1.83 1.83 3.75 3.75 1.83-1.83z',
  spark: 'M19 9l1.25-2.75L23 5l-2.75-1.25L19 1l-1.25 2.75L15 5l2.75 1.25L19 9zm-7.5.5L9 4 6.5 9.5 1 12l5.5 2.5L9 20l2.5-5.5L17 12l-5.5-2.5zM19 15l-1.25 2.75L15 19l2.75 1.25L19 23l1.25-2.75L23 19l-2.75-1.25L19 15z',
  list: 'M3 13h2v-2H3v2zm0 4h2v-2H3v2zm0-8h2V7H3v2zm4 4h14v-2H7v2zm0 4h14v-2H7v2zM7 7v2h14V7H7z',
  book: 'M4 6H2v14c0 1.1.9 2 2 2h14v-2H4V6zm16-4H8c-1.1 0-2 .9-2 2v12c0 1.1.9 2 2 2h12c1.1 0 2-.9 2-2V4c0-1.1-.9-2-2-2zm-1 9H9V9h10v2zm-4 4H9v-2h6v2zm4-8H9V5h10v2z',
  moon: 'M10 2c-1.82 0-3.53.5-5 1.35C7.99 5.08 10 8.3 10 12s-2.01 6.92-5 8.65C6.47 21.5 8.18 22 10 22c5.52 0 10-4.48 10-10S15.52 2 10 2z',
  sun: 'M6.76 4.84l-1.8-1.79-1.41 1.41 1.79 1.79 1.42-1.41zM4 10.5H1v2h3v-2zm9-9.95h-2V3.5h2V.55zm7.45 3.91l-1.41-1.41-1.79 1.79 1.41 1.41 1.79-1.79zm-3.21 13.7l1.79 1.8 1.41-1.41-1.8-1.79-1.4 1.4zM20 10.5v2h3v-2h-3zm-8-5c-3.31 0-6 2.69-6 6s2.69 6 6 6 6-2.69 6-6-2.69-6-6-6zm-1 16.95h2V19.5h-2v2.95zm-7.45-3.91l1.41 1.41 1.79-1.8-1.41-1.41-1.79 1.8z',
  download: 'M19 9h-4V3H9v6H5l7 7 7-7zM5 18v2h14v-2H5z',
  upload: 'M9 16h6v-6h4l-7-7-7 7h4zm-4 2h14v2H5z',
  star: 'M12 17.27L18.18 21l-1.64-7.03L22 9.24l-7.19-.61L12 2 9.19 8.63 2 9.24l5.46 4.73L5.82 21z',
  lock: 'M18 8h-1V6c0-2.76-2.24-5-5-5S7 3.24 7 6v2H6c-1.1 0-2 .9-2 2v10c0 1.1.9 2 2 2h12c1.1 0 2-.9 2-2V10c0-1.1-.9-2-2-2zm-6 9c-1.1 0-2-.9-2-2s.9-2 2-2 2 .9 2 2-.9 2-2 2zm3.1-9H8.9V6c0-1.71 1.39-3.1 3.1-3.1 1.71 0 3.1 1.39 3.1 3.1v2z',
  agent: 'M12 1c-4.97 0-9 4.03-9 9v7c0 1.66 1.34 3 3 3h3v-8H5v-2c0-3.87 3.13-7 7-7s7 3.13 7 7v2h-4v8h4v1h-7v2h6c1.66 0 3-1.34 3-3V10c0-4.97-4.03-9-9-9z',
  clock: 'M11.99 2C6.47 2 2 6.48 2 12s4.47 10 9.99 10C17.52 22 22 17.52 22 12S17.52 2 11.99 2zM12 20c-4.42 0-8-3.58-8-8s3.58-8 8-8 8 3.58 8 8-3.58 8-8 8zm.5-13H11v6l5.25 3.15.75-1.23-4.5-2.67z',
  refresh: 'M17.65 6.35C16.2 4.9 14.21 4 12 4c-4.42 0-7.99 3.58-7.99 8s3.57 8 7.99 8c3.73 0 6.84-2.55 7.73-6h-2.08c-.82 2.33-3.04 4-5.65 4-3.31 0-6-2.69-6-6s2.69-6 6-6c1.66 0 3.14.69 4.22 1.78L13 11h7V4l-2.35 2.35z',
  swap: 'M6.99 11L3 15l3.99 4v-3H14v-2H6.99v-3zM21 9l-3.99-4v3H10v2h7.01v3L21 9z',
  info: 'M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm1 15h-2v-6h2v6zm0-8h-2V7h2v2z',
  more: 'M6 10c-1.1 0-2 .9-2 2s.9 2 2 2 2-.9 2-2-.9-2-2-2zm12 0c-1.1 0-2 .9-2 2s.9 2 2 2 2-.9 2-2-.9-2-2-2zm-6 0c-1.1 0-2 .9-2 2s.9 2 2 2 2-.9 2-2-.9-2-2-2z',
  shield: 'M12 1L3 5v6c0 5.55 3.84 10.74 9 12 5.16-1.26 9-6.45 9-12V5l-9-4z',
  delete: 'M6 19c0 1.1.9 2 2 2h8c1.1 0 2-.9 2-2V7H6v12zM19 4h-3.5l-1-1h-5l-1 1H5v2h14V4z',
  inbox: 'M19 3H4.99C3.88 3 3.01 3.89 3.01 5L3 19c0 1.1.88 2 1.99 2H19c1.1 0 2-.9 2-2V5c0-1.11-.9-2-2-2zm0 12h-4c0 1.66-1.35 3-3 3s-3-1.34-3-3H4.99V5H19v10z',
  bolt: 'M11 21h-1l1-7H7.5c-.58 0-.57-.32-.38-.66.19-.34.05-.08.07-.12C8.48 10.94 10.42 7.54 13 3h1l-1 7h3.5c.49 0 .56.33.47.51l-.07.15C12.96 17.55 11 21 11 21z',
  copy: 'M16 1H4c-1.1 0-2 .9-2 2v14h2V3h12V1zm3 4H8c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h11c1.1 0 2-.9 2-2V7c0-1.1-.9-2-2-2zm0 16H8V7h11v14z',
  table: 'M3 3v18h18V3H3zm8 16H5v-6h6v6zm0-8H5V5h6v6zm8 8h-6v-6h6v6zm0-8h-6V5h6v6z',
  users: 'M16 11c1.66 0 2.99-1.34 2.99-3S17.66 5 16 5c-1.66 0-3 1.34-3 3s1.34 3 3 3zm-8 0c1.66 0 2.99-1.34 2.99-3S9.66 5 8 5C6.34 5 5 6.34 5 8s1.34 3 3 3zm0 2c-2.33 0-7 1.17-7 3.5V19h14v-2.5c0-2.33-4.67-3.5-7-3.5zm8 0c-.29 0-.62.02-.97.05 1.16.84 1.97 1.97 1.97 3.45V19h6v-2.5c0-2.33-4.67-3.5-7-3.5z',
  filter: 'M10 18h4v-2h-4v2zM3 6v2h18V6H3zm3 7h12v-2H6v2z',
}
export function Icon({ name, size = 24, style, title }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden={title ? undefined : true} role={title ? 'img' : undefined} style={{ flex: 'none', ...style }}>
      {title && <title>{title}</title>}
      <path d={P[name] || P.info} />
    </svg>
  )
}

// Brand mark (original): four-colour orbit around a plane
export function Logo({ size = 40, word = false }) {
  return (
    <div className="row" style={{ gap: 10, flexWrap: 'nowrap' }}>
      <svg width={size} height={size} viewBox="0 0 48 48" aria-label="TravelDesk AI">
        <circle cx="24" cy="24" r="22" fill="var(--surface)" stroke="var(--outline)" />
        <path d="M24 6a18 18 0 0 1 18 18" stroke="var(--g-blue)" strokeWidth="5" fill="none" strokeLinecap="round" />
        <path d="M42 24a18 18 0 0 1-18 18" stroke="var(--g-green)" strokeWidth="5" fill="none" strokeLinecap="round" />
        <path d="M24 42A18 18 0 0 1 6 24" stroke="var(--g-yellow)" strokeWidth="5" fill="none" strokeLinecap="round" />
        <path d="M6 24A18 18 0 0 1 24 6" stroke="var(--g-red)" strokeWidth="5" fill="none" strokeLinecap="round" />
        <g transform="translate(12 12) scale(1)"><path fill="var(--text-2)" d={P.flight} /></g>
      </svg>
      {word && <div style={{ fontSize: 20, lineHeight: 1.1 }}><span style={{ fontWeight: 500 }}>TravelDesk</span> <span className="muted">AI</span></div>}
    </div>
  )
}

// ---------------------------------------------------------------- domain meta
export const INTENT = {
  booking: { label: 'Booking', icon: 'flight', color: 'var(--s1)', hint: 'New flights, seats & fares' },
  amendment: { label: 'Change', icon: 'swap', color: 'var(--s2)', hint: 'Dates, names, itinerary' },
  cancellation: { label: 'Cancel', icon: 'cancel', color: 'var(--s3)', hint: 'Cancel a trip or ticket' },
  refund: { label: 'Refund', icon: 'wallet', color: 'var(--s4)', hint: 'Money back & charges' },
  baggage: { label: 'Baggage', icon: 'luggage', color: 'var(--s5)', hint: 'Lost, delayed, allowance' },
  documents: { label: 'Visa & docs', icon: 'doc', color: 'var(--s6)', hint: 'Visa, passport, entry' },
  disruption: { label: 'Disruption', icon: 'warning', color: 'var(--s7)', hint: 'Delays & missed flights' },
  general: { label: 'General', icon: 'help', color: 'var(--s8)', hint: 'Hours, contact, services' },
}
export const QUEUE_INTENT = { Reservations: 'booking', Amendments: 'amendment', Cancellations: 'cancellation', Finance: 'refund', Baggage: 'baggage', Documentation: 'documents', Disruptions: 'disruption', General: 'general' }
export const STATUS = {
  open: { label: 'Open', cls: 'info' }, assigned: { label: 'Assigned', cls: '' }, pending: { label: 'Pending', cls: 'warn' },
  resolved: { label: 'Resolved', cls: 'good' }, closed: { label: 'Closed', cls: '' },
}
const AV = ['#1a73e8', '#e8710a', '#1e8e3e', '#d93025', '#9334e6', '#12a4af', '#e52592', '#b06000']
export function Avatar({ name = '?', size, color }) {
  const h = [...name].reduce((a, c) => a + c.charCodeAt(0), 0)
  return <div className={'avatar' + (size === 'sm' ? ' sm' : '')} style={{ background: color || AV[h % AV.length] }} aria-hidden>{name.trim()[0]?.toUpperCase()}</div>
}
export function IntentAvatar({ intent, size = 40 }) {
  const m = INTENT[intent] || INTENT.general
  return <div className="avatar" style={{ background: m.color, width: size, height: size }} title={m.label}><Icon name={m.icon} size={size * 0.5} /></div>
}
export const StatusTag = ({ s }) => <span className={'tag ' + (STATUS[s]?.cls || '')}>{STATUS[s]?.label || s}</span>
export const PriorityTag = ({ p }) => p === 'high' ? <span className="tag bad"><Icon name="bolt" size={14} />High</span> : <span className="tag">Normal</span>
export function QueueTag({ q }) {
  if (q === 'Manual Review') return <span className="tag warn"><Icon name="person" size={14} />Manual review</span>
  const i = QUEUE_INTENT[q]
  return <span className="tag"><span className="dot" style={{ background: INTENT[i]?.color }} />{q}</span>
}

export const pct = (x, d = 0) => (x == null ? '—' : (x * 100).toFixed(d) + '%')
export function ago(iso) {
  const s = (Date.now() - new Date(iso).getTime()) / 1000
  if (s < 60) return 'just now'
  if (s < 3600) return Math.floor(s / 60) + ' min ago'
  if (s < 86400) return Math.floor(s / 3600) + ' h ago'
  if (s < 86400 * 7) return Math.floor(s / 86400) + ' d ago'
  return new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })
}
export function dueIn(iso) {
  const h = (new Date(iso).getTime() - Date.now()) / 36e5
  if (h < 0) return { text: `Overdue ${Math.ceil(-h)} h`, cls: 'bad' }
  if (h < 2) return { text: `Due in ${Math.max(1, Math.round(h * 60))} min`, cls: 'warn' }
  return { text: h < 24 ? `Due in ${Math.round(h)} h` : `Due in ${Math.round(h / 24)} d`, cls: '' }
}
export const fmtDate = (iso) => new Date(iso).toLocaleString(undefined, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })

// ---------------------------------------------------------------- toast + dialog
const ToastCtx = createContext(() => {})
export const useToast = () => useContext(ToastCtx)
export function ToastHost({ children }) {
  const [t, setT] = useState(null)
  const timer = useRef()
  const show = (text, kind = 'info') => { clearTimeout(timer.current); setT({ text, kind }); timer.current = setTimeout(() => setT(null), 3800) }
  return (
    <ToastCtx.Provider value={show}>
      {children}
      {t && <div className={'toast ' + (t.kind === 'error' ? 'error' : '')} role="status">{t.text}<button className="btn text sm" style={{ color: 'inherit' }} onClick={() => setT(null)}>Dismiss</button></div>}
    </ToastCtx.Provider>
  )
}
export function Dialog({ title, onClose, children, wide, actions }) {
  useEffect(() => { const k = (e) => e.key === 'Escape' && onClose(); addEventListener('keydown', k); return () => removeEventListener('keydown', k) }, [onClose])
  return (
    <div className="scrim" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className={'dialog' + (wide ? ' wide' : '')} role="dialog" aria-modal="true" aria-label={title}>
        <div className="row between" style={{ marginBottom: 16, flexWrap: 'nowrap' }}>
          <h2>{title}</h2>
          <button className="icon-btn" onClick={onClose} aria-label="Close"><Icon name="close" /></button>
        </div>
        {children}
        {actions && <div className="row" style={{ justifyContent: 'flex-end', marginTop: 20 }}>{actions}</div>}
      </div>
    </div>
  )
}
export function Empty({ icon = 'inbox', title, children }) {
  return <div className="empty"><div className="icon-big"><Icon name={icon} size={32} /></div><h3 style={{ color: 'var(--text)' }}>{title}</h3><div style={{ marginTop: 6 }}>{children}</div></div>
}
export function Stat({ label, value, hint, icon, tone }) {
  return (
    <div className="stat" style={tone ? { background: `var(--${tone}-bg)` } : undefined}>
      <div className="label">{icon && <Icon name={icon} size={16} />}{label}</div>
      <div className="value">{value}</div>
      {hint && <div className="hint">{hint}</div>}
    </div>
  )
}

// ---------------------------------------------------------------- charts
function useTip() {
  const [tip, setTip] = useState(null)
  const el = tip && <div className="tip" style={{ left: tip.x, top: tip.y }}>{tip.content}</div>
  return [setTip, el]
}
// Card wrapper with a table-view toggle (accessibility relief for low-contrast hues)
export function ChartCard({ title, icon, sub, table, children, extra }) {
  const [asTable, setAsTable] = useState(false)
  return (
    <div className="card">
      <div className="card-head">
        <div><h3>{icon && <Icon name={icon} size={20} style={{ color: 'var(--primary)' }} />}{title}</h3>{sub && <div className="small muted">{sub}</div>}</div>
        <div className="row">{extra}{table && <button className="icon-btn" title={asTable ? 'Show chart' : 'Show table'} aria-label={asTable ? 'Show chart' : 'Show data table'} onClick={() => setAsTable(!asTable)}><Icon name={asTable ? 'chart' : 'table'} size={20} /></button>}</div>
      </div>
      {asTable && table ? (
        <div className="table-wrap"><table className="t"><thead><tr>{table.cols.map((c, i) => <th key={c} className={i ? 'num' : ''}>{c}</th>)}</tr></thead>
          <tbody>{table.rows.map((r, i) => <tr key={i}>{r.map((v, j) => <td key={j} className={j ? 'num' : ''}>{v}</td>)}</tr>)}</tbody></table></div>
      ) : children}
    </div>
  )
}

export function Donut({ data, size = 180, centerLabel = 'Total' }) {
  const [setTip, tipEl] = useTip()
  const total = data.reduce((a, d) => a + d.value, 0)
  const r = 70, c = 2 * Math.PI * r, gap = total > 0 && data.filter((d) => d.value).length > 1 ? 2 : 0
  let acc = 0
  return (
    <div className="row" style={{ gap: 20, alignItems: 'center', flexWrap: 'wrap' }}>
      <div className="chart" style={{ width: size, flex: 'none' }} onMouseLeave={() => setTip(null)}>
        <svg viewBox="0 0 180 180" role="img" aria-label={`${centerLabel}: ${total}`}>
          <circle cx="90" cy="90" r={r} fill="none" stroke="var(--surface-4)" strokeWidth="22" />
          {total > 0 && data.map((d) => {
            const len = (d.value / total) * c
            const seg = <circle key={d.label} cx="90" cy="90" r={r} fill="none" stroke={d.color} strokeWidth="22"
              strokeDasharray={`${Math.max(0, len - gap)} ${c}`} strokeDashoffset={-acc} transform="rotate(-90 90 90)"
              style={{ cursor: 'pointer' }}
              onMouseMove={(e) => { const b = e.currentTarget.ownerSVGElement.getBoundingClientRect(); setTip({ x: e.clientX - b.left, y: e.clientY - b.top, content: <><b>{d.label}</b> · {d.value} ({pct(d.value / total)})</> }) }} />
            acc += len
            return seg
          })}
          <text x="90" y="88" textAnchor="middle" style={{ fontSize: 30, fill: 'var(--text)' }}>{total}</text>
          <text x="90" y="110" textAnchor="middle" style={{ fontSize: 12, fill: 'var(--text-3)' }}>{centerLabel}</text>
        </svg>
        {tipEl}
      </div>
      <div style={{ flex: 1, minWidth: 140 }}>
        {data.map((d) => (
          <div key={d.label} className="row between" style={{ fontSize: 13, padding: '3px 0', flexWrap: 'nowrap' }}>
            <span className="row" style={{ flexWrap: 'nowrap' }}><span className="dot" style={{ background: d.color }} />{d.label}</span>
            <span className="muted" style={{ fontVariantNumeric: 'tabular-nums' }}>{d.value} · {total ? pct(d.value / total) : '0%'}</span>
          </div>
        ))}
      </div>
    </div>
  )
}

export function HBars({ data, format = (v) => v, max }) {
  const m = max ?? Math.max(1, ...data.map((d) => d.value))
  return (
    <div role="list">
      {data.map((d) => (
        <div className="hbar" key={d.label} role="listitem" title={`${d.label}: ${format(d.value)}`}>
          <span className="row" style={{ flexWrap: 'nowrap', overflow: 'hidden' }}>{d.icon}<span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{d.label}</span></span>
          <div className="track"><div className="fill" style={{ width: `${(d.value / m) * 100}%`, background: d.color || 'var(--s1)', minWidth: d.value ? 4 : 0 }} /></div>
          <span className="num" style={{ fontVariantNumeric: 'tabular-nums' }}>{format(d.value)}</span>
        </div>
      ))}
    </div>
  )
}

export function AreaChart({ data, height = 240, color = 'var(--s1)', label = 'Tickets' }) {
  const [hover, setHover] = useState(null)
  const W = 1000, H = height, L = 32, R = 8, T = 12, B = 26
  const max = Math.max(1, ...data.map((d) => d.value))
  const step = Math.ceil(max / 4)
  const top = step * 4
  const x = (i) => L + (i * (W - L - R)) / Math.max(1, data.length - 1)
  const y = (v) => T + (1 - v / top) * (H - T - B)
  const line = data.map((d, i) => `${i ? 'L' : 'M'}${x(i)},${y(d.value)}`).join(' ')
  const area = `${line} L${x(data.length - 1)},${y(0)} L${x(0)},${y(0)} Z`
  const move = (e) => {
    const b = e.currentTarget.getBoundingClientRect()
    const px = ((e.clientX - b.left) / b.width) * W
    const i = Math.max(0, Math.min(data.length - 1, Math.round(((px - L) / (W - L - R)) * (data.length - 1))))
    setHover(i)
  }
  return (
    <div className="chart">
      <svg viewBox={`0 0 ${W} ${H}`} onMouseMove={move} onMouseLeave={() => setHover(null)} role="img" aria-label={`${label} per day`}>
        <defs><linearGradient id="ag" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor={color} stopOpacity=".28" /><stop offset="1" stopColor={color} stopOpacity="0" /></linearGradient></defs>
        {[0, 1, 2, 3, 4].map((k) => <g key={k}><line className="grid-line" x1={L} x2={W - R} y1={y(k * step)} y2={y(k * step)} /><text className="axis" x={L - 6} y={y(k * step) + 4} textAnchor="end">{k * step}</text></g>)}
        <path d={area} fill="url(#ag)" />
        <path d={line} fill="none" stroke={color} strokeWidth="2" strokeLinejoin="round" />
        {data.map((d, i) => (i % 2 === 0 || i === data.length - 1) && <text key={i} className="axis" x={x(i)} y={H - 6} textAnchor="middle">{d.label}</text>)}
        {hover != null && <g><line x1={x(hover)} x2={x(hover)} y1={T} y2={y(0)} stroke="var(--text-3)" strokeDasharray="3 3" /><circle cx={x(hover)} cy={y(data[hover].value)} r="5" fill={color} stroke="var(--surface)" strokeWidth="2" /></g>}
      </svg>
      {hover != null && <div className="tip" style={{ left: `${(x(hover) / W) * 100}%`, top: `${(y(data[hover].value) / H) * 100}%` }}><b>{data[hover].full || data[hover].label}</b> · {data[hover].value} {label.toLowerCase()}</div>}
    </div>
  )
}

export function LineChart({ series, xs, height = 220, yMax = 1, format = pct, marker }) {
  const [hover, setHover] = useState(null)
  const W = 600, H = height, L = 40, R = 12, T = 12, B = 28
  const x = (i) => L + (i * (W - L - R)) / Math.max(1, xs.length - 1)
  const y = (v) => T + (1 - v / yMax) * (H - T - B)
  const move = (e) => {
    const b = e.currentTarget.getBoundingClientRect()
    const px = ((e.clientX - b.left) / b.width) * W
    setHover(Math.max(0, Math.min(xs.length - 1, Math.round(((px - L) / (W - L - R)) * (xs.length - 1)))))
  }
  return (
    <div className="chart">
      <svg viewBox={`0 0 ${W} ${H}`} onMouseMove={move} onMouseLeave={() => setHover(null)} role="img" aria-label={series.map((s) => s.name).join(' and ')}>
        {[0, 0.25, 0.5, 0.75, 1].map((k) => <g key={k}><line className="grid-line" x1={L} x2={W - R} y1={y(k * yMax)} y2={y(k * yMax)} /><text className="axis" x={L - 6} y={y(k * yMax) + 4} textAnchor="end">{format(k * yMax)}</text></g>)}
        {xs.map((v, i) => i % 2 === 0 && <text key={i} className="axis" x={x(i)} y={H - 8} textAnchor="middle">{v}</text>)}
        {marker != null && <g><line x1={x(marker)} x2={x(marker)} y1={T} y2={y(0)} stroke="var(--bad)" strokeDasharray="5 4" strokeWidth="1.5" /><text x={x(marker) + 4} y={T + 10} style={{ fontSize: 11, fill: 'var(--bad)' }}>threshold</text></g>}
        {series.map((s) => <path key={s.name} d={s.values.map((v, i) => (v == null ? '' : `${i && s.values[i - 1] != null ? 'L' : 'M'}${x(i)},${y(v)}`)).join(' ')} fill="none" stroke={s.color} strokeWidth="2" />)}
        {series.map((s) => s.values.map((v, i) => v != null && <circle key={s.name + i} cx={x(i)} cy={y(v)} r={hover === i ? 5 : 3} fill={s.color} stroke="var(--surface)" strokeWidth="1.5" />))}
        {hover != null && <line x1={x(hover)} x2={x(hover)} y1={T} y2={y(0)} stroke="var(--text-3)" strokeDasharray="3 3" />}
      </svg>
      {hover != null && <div className="tip" style={{ left: `${(x(hover) / W) * 100}%`, top: '20%' }}><b>{xs[hover]}</b>{series.map((s) => <div key={s.name}><span className="dot" style={{ background: s.color, marginRight: 6 }} />{s.name}: {format(s.values[hover])}</div>)}</div>}
      <div className="legend">{series.map((s) => <span key={s.name}><span className="dot" style={{ background: s.color }} />{s.name}</span>)}</div>
    </div>
  )
}

export function Heatmap({ matrix, labels, short = (l) => l }) {
  const [setTip, tipEl] = useTip()
  const n = labels.length, cell = 44, L = 96, T = 8, W = L + n * cell + 4, H = T + n * cell + 70
  const max = Math.max(1, ...matrix.flat())
  const ramp = ['var(--surface-3)', 'var(--seq-0)', 'var(--seq-1)', 'var(--seq-2)', 'var(--seq-3)', 'var(--seq-4)']
  const col = (v) => (v === 0 ? ramp[0] : ramp[Math.min(5, 1 + Math.floor((v / max) * 4.999))])
  return (
    <div className="chart" onMouseLeave={() => setTip(null)}>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Confusion matrix, rows are true labels, columns are predicted labels">
        {labels.map((l, i) => <text key={'r' + l} className="axis" x={L - 6} y={T + i * cell + cell / 2 + 4} textAnchor="end">{short(l)}</text>)}
        {labels.map((l, j) => <text key={'c' + l} className="axis" transform={`translate(${L + j * cell + cell / 2},${T + n * cell + 8}) rotate(45)`}>{short(l)}</text>)}
        {matrix.map((row, i) => row.map((v, j) => (
          <g key={i + '-' + j} onMouseMove={(e) => { const b = e.currentTarget.ownerSVGElement.getBoundingClientRect(); setTip({ x: e.clientX - b.left, y: e.clientY - b.top, content: <><b>{labels[i]}</b> → {labels[j]}: {v}</> }) }}>
            <rect x={L + j * cell + 1} y={T + i * cell + 1} width={cell - 2} height={cell - 2} rx="6" fill={col(v)} stroke={i === j ? 'var(--primary)' : 'none'} strokeWidth={i === j ? 1.5 : 0} />
            {v > 0 && <text x={L + j * cell + cell / 2} y={T + i * cell + cell / 2 + 4} textAnchor="middle" style={{ fontSize: 12, fill: v / max > 0.55 ? '#fff' : 'var(--text)' }}>{v}</text>}
          </g>
        )))}
      </svg>
      {tipEl}
      <div className="small muted">Rows: true intent · Columns: predicted intent · Diagonal outlined = correct</div>
    </div>
  )
}

export function ConfidenceRing({ value, threshold }) {
  const r = 36, c = 2 * Math.PI * r
  const color = value >= threshold ? 'var(--good)' : 'var(--warn)'
  return (
    <div className="confidence-ring" role="img" aria-label={`Confidence ${pct(value)}`}>
      <svg viewBox="0 0 84 84" width="84" height="84">
        <circle cx="42" cy="42" r={r} fill="none" stroke="var(--surface-4)" strokeWidth="8" />
        <circle cx="42" cy="42" r={r} fill="none" stroke={color} strokeWidth="8" strokeLinecap="round" strokeDasharray={`${value * c} ${c}`} transform="rotate(-90 42 42)" />
        <line x1="42" y1="2" x2="42" y2="12" stroke="var(--text-2)" strokeWidth="2" transform={`rotate(${threshold * 360} 42 42)`} />
      </svg>
      <span>{pct(value)}</span>
    </div>
  )
}

export function download(name, content, type = 'text/plain') {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob([content], { type }))
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 1000)
}
