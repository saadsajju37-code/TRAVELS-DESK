import React, { useEffect, useMemo, useState } from 'react'
import { MODEL, SLA_HOURS, api } from '../lib/api.js'
import { analyse } from '../lib/model.js'
import { Dialog, Icon, useToast } from '../ui.jsx'
import AiPanel from './AiPanel.jsx'

export default function NewTicket({ preset, onClose, onCreated }) {
  const toast = useToast()
  const [message, setMessage] = useState(preset.message || '')
  const [subject, setSubject] = useState('')
  const [ref, setRef] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [debounced, setDebounced] = useState(message)
  useEffect(() => { const id = setTimeout(() => setDebounced(message), 180); return () => clearTimeout(id) }, [message])
  const a = useMemo(() => (debounced.trim().length >= 6 ? analyse(MODEL, debounced) : null), [debounced])
  const sensitive = /\b\d{12,19}\b|\b[A-Z]\d{7,8}\b|cvv|password/i.test(message)

  const submit = async (e) => {
    e.preventDefault(); setBusy(true); setErr('')
    try {
      const t = await api.create({ message, subject, booking_ref: ref })
      toast(`Enquiry ${t.id} sent to ${t.queue}`)
      onCreated(t)
    } catch (x) { setErr(x.message) } finally { setBusy(false) }
  }
  return (
    <Dialog title="New enquiry" onClose={onClose} wide>
      <form onSubmit={submit} className="grid g2" style={{ alignItems: 'start' }}>
        <div>
          <div className="field">
            <label htmlFor="msg">How can we help? *</label>
            <textarea id="msg" className="textarea" autoFocus maxLength={2000} value={message} onChange={(e) => setMessage(e.target.value)}
              placeholder="e.g. My flight to Dubai was delayed and I missed my connection" style={{ minHeight: 160 }} />
            <div className="row between small muted"><span>Write one request per enquiry for the fastest routing</span><span>{message.length}/2000</span></div>
          </div>
          <div className="grid g2" style={{ gap: 12 }}>
            <div className="field"><label htmlFor="sub">Subject (optional)</label><input id="sub" className="input" maxLength={200} value={subject} onChange={(e) => setSubject(e.target.value)} /></div>
            <div className="field"><label htmlFor="ref">Booking reference (optional)</label><input id="ref" className="input" maxLength={40} value={ref} onChange={(e) => setRef(e.target.value.toUpperCase())} placeholder="e.g. TD8821" /></div>
          </div>
          {sensitive && <div className="banner warn" style={{ marginBottom: 12 }}><Icon name="lock" size={18} />This looks like card, passport or password data. Please remove it – this prototype must only hold synthetic data.</div>}
          {err && <div className="banner warn" role="alert" style={{ marginBottom: 12 }}><Icon name="warning" size={18} />{err}</div>}
          <div className="row">
            <button className="btn" disabled={busy || message.trim().length < 3 || sensitive}><Icon name="send" size={18} />{busy ? 'Sending…' : 'Submit enquiry'}</button>
            <button type="button" className="btn text" onClick={onClose}>Cancel</button>
          </div>
        </div>
        <div className="card filled" aria-live="polite">
          <div className="row" style={{ marginBottom: 12 }}><Icon name="spark" style={{ color: 'var(--primary)' }} /><h3>Live AI routing preview</h3></div>
          {a ? (
            <>
              <AiPanel a={a} compact />
              <div className="divider" />
              <div className="small">Expected first response within <b>{SLA_HOURS[a.priority]} hours</b>{a.priority === 'high' ? ' · flagged as high priority' : ''}.</div>
            </>
          ) : <div className="small muted">Start typing – the model runs in your browser and shows where your enquiry will go before you send it.</div>}
        </div>
      </form>
    </Dialog>
  )
}
