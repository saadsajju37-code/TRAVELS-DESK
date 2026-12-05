// Data layer. Same method surface for both modes:
//   remote  -> FastAPI backend under /api
//   local   -> offline edition: in-browser model + localStorage (mirrors app.py rules)
import M from '../model.json'
import { analyse } from './model.js'

export const OFFLINE = typeof __OFFLINE__ !== 'undefined' && __OFFLINE__
export const MODEL = M
export const QUEUES = M.queues
export const ALL_QUEUES = [...Object.values(M.queues), 'Manual Review']
export const LABELS = M.labels
export const TRANSITIONS = { open: ['assigned', 'resolved'], assigned: ['pending', 'resolved'], pending: ['assigned', 'resolved'], resolved: ['closed', 'open'], closed: [] }
export const SLA_HOURS = { high: 4, normal: 24 }

// ------------------------------------------------------------------ remote
function remote() {
  let token = sessionStorage.getItem('td-token') || ''
  async function call(path, method = 'GET', body) {
    const r = await fetch('/api' + path, {
      method,
      headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    })
    const ct = r.headers.get('content-type') || ''
    const data = ct.includes('json') ? await r.json() : await r.text()
    if (!r.ok) {
      const d = data?.detail
      const msg = typeof d === 'string' ? d : Array.isArray(d) ? d.map((x) => x.msg).join('; ') : 'Request failed'
      const err = new Error(msg); err.status = r.status; throw err
    }
    return data
  }
  const qs = (o) => new URLSearchParams(Object.entries(o || {}).filter(([, v]) => v)).toString()
  return {
    mode: 'api',
    async login(name, password) { const d = await call('/auth/login', 'POST', { name, password }); token = d.token; sessionStorage.setItem('td-token', token); return d.user },
    async logout() { try { await call('/auth/logout', 'POST') } catch {} token = ''; sessionStorage.removeItem('td-token') },
    me: () => (token ? call('/auth/me') : Promise.reject(new Error('no session'))),
    users: () => call('/users'),
    tickets: (f) => call('/tickets?' + qs(f)),
    ticket: (id) => call('/tickets/' + id),
    create: (b) => call('/tickets', 'POST', b),
    update: (id, b) => call('/tickets/' + id, 'PATCH', b),
    message: (id, body, priv) => call(`/tickets/${id}/messages`, 'POST', { body, private: !!priv }),
    rate: (id, score, comment) => call(`/tickets/${id}/rating`, 'POST', { score, comment }),
    predict: (text) => call('/ai/predict', 'POST', { text }),
    batch: (texts) => call('/ai/batch', 'POST', { texts }),
    model: () => call('/ai/model'),
    analytics: () => call('/analytics'),
    kb: (intent) => call('/kb' + (intent ? '?intent=' + intent : '')),
    kbAdd: (a) => call('/kb', 'POST', a),
    kbDelete: (id) => call('/kb/' + id, 'DELETE'),
    notifications: () => call('/notifications'),
    notificationsRead: () => call('/notifications/read', 'POST'),
    exportCsv: () => call('/export/tickets.csv'),
    exportAudit: () => call('/export/audit.json'),
    seed: (n = 40) => call('/admin/seed-demo?count=' + n, 'POST'),
    reset: null,
  }
}

// ------------------------------------------------------------------ local (offline)
const KEY = 'traveldesk-offline-v2'
const USERS = [
  { name: 'customer', display: 'Aisha Rahman', role: 'customer', email: 'aisha@example.test' },
  { name: 'customer2', display: 'Daniel Okafor', role: 'customer', email: 'daniel@example.test' },
  { name: 'agent', display: 'Priya Nair', role: 'agent', email: 'priya@traveldesk.test' },
  { name: 'agent2', display: 'Tom Walker', role: 'agent', email: 'tom@traveldesk.test' },
  { name: 'admin', display: 'Operations Admin', role: 'admin', email: 'admin@traveldesk.test' },
]
export const KB_SEED = [
  ['booking', 'How to book a new trip', 'Share route, dates, passenger names and budget. A consultant confirms availability and holds seats for 24 hours before payment.'],
  ['amendment', 'Changing dates or names', 'Date changes depend on fare rules; a fare difference and change fee may apply. Name corrections of up to 3 letters are usually free.'],
  ['cancellation', 'Cancellation policy', 'Cancellations within 24 hours of booking are free. After that, the refundable amount depends on the fare conditions on your e-ticket.'],
  ['refund', 'Refund timelines', 'Approved refunds reach the original payment method in 7–14 working days. You will receive an email when the refund is issued.'],
  ['baggage', 'Lost or delayed baggage', 'File a Property Irregularity Report (PIR) at the airport, keep receipts for essentials and send us the PIR reference.'],
  ['documents', 'Visa and passport checks', 'Most countries require 6 months passport validity. Always confirm transit visa rules for every connection airport.'],
  ['disruption', 'Delays, cancellations and missed connections', 'Keep your boarding pass and receipts. For long delays you may be entitled to meals, rebooking or compensation; we will rebook you first.'],
  ['general', 'Opening hours and contact', 'Our support team is available Monday–Saturday, 9:00–18:00. Urgent disruption cases are monitored 24/7.'],
]
export const REPLY_TEMPLATES = {
  booking: 'Hello {name}, thank you for choosing us. We are checking availability for your trip and will share the best options shortly.',
  amendment: 'Hello {name}, we have received your change request. We will confirm any fare difference before making the change.',
  cancellation: 'Hello {name}, we have received your cancellation request and will confirm the refundable amount before we proceed.',
  refund: 'Hello {name}, we are checking the status of your refund with the provider and will update you within one working day.',
  baggage: 'Hello {name}, sorry about the trouble with your baggage. Please share your PIR reference so we can follow up with the airline.',
  documents: 'Hello {name}, we are checking the latest entry and visa rules for your itinerary and will reply with a checklist.',
  disruption: 'Hello {name}, we are sorry about the disruption. Your case is high priority and an agent is reviewing rebooking options now.',
  general: 'Hello {name}, thank you for contacting TravelDesk. A member of our team will get back to you shortly.',
}
const SAMPLE = [
  'My flight to Dubai was delayed by 5 hours, what are my options?', 'I need to change my return date to the 20th',
  'Please cancel my hotel booking for next week', 'When will I receive my refund for the cancelled trip?',
  'My suitcase did not arrive in London', 'Do I need a transit visa for Doha?', 'What are your office hours on Saturday?',
  'I want to book two tickets to Singapore in March', 'I missed my connection in Frankfurt and I am stuck',
  'Can I bring an extra bag of 23kg?', 'Please correct the spelling of my surname on the ticket',
  'Is my passport valid enough for Thailand?', 'Cancel my booking and also tell me about baggage fees',
  'How much is a business class fare to New York?', 'I was charged twice, please refund', 'hello is anyone there',
]

const iso = (d = new Date()) => d.toISOString().replace(/\.\d+Z$/, 'Z')
const rid = (n = 10) => Array.from(crypto.getRandomValues(new Uint8Array(n)), (b) => b.toString(16).padStart(2, '0')).join('')
const tid = () => 'TD-' + Array.from({ length: 6 }, () => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[Math.floor(Math.random() * 32)]).join('')
const fail = (status, msg) => { const e = new Error(msg); e.status = status; throw e }

export function summarise(rows, agents) {
  const n = rows.length || 1
  const C = (f) => rows.reduce((a, r) => ((a[f(r)] = (a[f(r)] || 0) + 1), a), {})
  const today = new Date()
  const days = Array.from({ length: 14 }, (_, i) => new Date(today.getTime() - (13 - i) * 864e5).toISOString().slice(0, 10))
  const vol = C((r) => r.created.slice(0, 10))
  const res = rows.filter((r) => r.resolved)
  const hrs = res.map((r) => (new Date(r.resolved) - new Date(r.created)) / 36e5)
  const rated = rows.filter((r) => r.csat).map((r) => r.csat)
  const corrected = rows.filter((r) => r.intent !== r.predicted_intent)
  const reviewed = rows.filter((r) => ['resolved', 'closed'].includes(r.status) || r.intent !== r.predicted_intent)
  return {
    total: rows.length, by_status: C((r) => r.status), by_queue: C((r) => r.queue), by_intent: C((r) => r.intent),
    by_priority: C((r) => r.priority), by_channel: C((r) => r.channel),
    daily: days.map((d) => ({ date: d, count: vol[d] || 0 })),
    avg_confidence: rows.reduce((a, r) => a + r.confidence, 0) / n,
    manual_rate: rows.filter((r) => r.queue === 'Manual Review').length / n,
    sla_breached: rows.filter((r) => r.sla_breached).length,
    avg_resolution_hours: hrs.length ? +(hrs.reduce((a, b) => a + b, 0) / hrs.length).toFixed(1) : null,
    csat_avg: rated.length ? +(rated.reduce((a, b) => a + b, 0) / rated.length).toFixed(2) : null,
    csat_count: rated.length,
    ai_agreement: reviewed.length ? 1 - corrected.length / reviewed.length : null,
    corrections: corrected.slice(0, 20).map((r) => ({ id: r.id, from: r.predicted_intent, to: r.intent })),
    workload: agents.map((a) => ({
      agent: a.display, name: a.name,
      open: rows.filter((r) => r.assignee === a.name && ['assigned', 'pending'].includes(r.status)).length,
      resolved: rows.filter((r) => r.assignee === a.name && ['resolved', 'closed'].includes(r.status)).length,
    })),
  }
}

function local() {
  let db
  const load = () => {
    try { db = JSON.parse(localStorage.getItem(KEY) || 'null') } catch { db = null }
    if (!db) db = { tickets: [], messages: [], audit: [], notes: [], kb: KB_SEED.map(([intent, title, body]) => ({ id: rid(6), intent, title, body })) }
  }
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(db)) } catch {} }
  load()
  let me = null
  try { me = JSON.parse(sessionStorage.getItem('td-offline-user') || 'null') } catch {}
  const need = () => me || fail(401, 'Sign in required')
  const isStaff = () => need().role !== 'customer' || fail(403, 'Staff only')
  const isAdmin = () => need().role === 'admin' || fail(403, 'Admin only')
  const out = (t) => ({ ...t, sla_breached: !['resolved', 'closed'].includes(t.status) && t.due < iso() })
  const visible = (t) => me.role === 'admin' || (me.role === 'customer' ? t.owner === me.name : !t.assignee || t.assignee === me.name)
  const find = (id) => { const t = db.tickets.find((x) => x.id === id); return t && visible(t) ? t : fail(404, 'Ticket not found') }
  const log = (t, action) => db.audit.push({ id: rid(), ticket: t, actor: me.name, action, created: iso() })
  const notify = (user, ticket, body) => user && db.notes.push({ id: rid(), username: user, ticket, body, seen: 0, created: iso() })
  const make = (owner, message, extra = {}) => {
    const a = analyse(M, message)
    const created = extra.created || new Date()
    const t = {
      id: tid(), owner, subject: extra.subject || message.slice(0, 80), message, booking_ref: extra.booking_ref || '', channel: extra.channel || 'web',
      intent: a.intent, predicted_intent: a.intent, confidence: a.confidence, margin: a.margin, queue: a.queue, priority: a.priority,
      status: 'open', assignee: null, created: iso(created), updated: iso(created), due: iso(new Date(created.getTime() + SLA_HOURS[a.priority] * 36e5)),
      resolved: null, csat: null, csat_comment: null, analysis: a, model_version: a.model_version,
    }
    db.tickets.unshift(t)
    db.audit.push({ id: rid(), ticket: t.id, actor: owner, created: iso(created),
      action: `Created via ${t.channel}. AI: ${a.intent} (${Math.round(a.confidence * 100)}%) → ${a.queue}` + (a.manual_reasons.length ? ` [${a.manual_reasons.join('; ')}]` : '') })
    return t
  }
  const delay = (v) => new Promise((r) => setTimeout(() => r(v), 60))
  return {
    mode: 'offline',
    async login(name, password) {
      const u = USERS.find((x) => x.name === name.toLowerCase())
      if (!u || password !== 'DemoOnly123!') fail(401, 'Invalid credentials')
      me = u; sessionStorage.setItem('td-offline-user', JSON.stringify(u)); return delay(u)
    },
    async logout() { me = null; sessionStorage.removeItem('td-offline-user') },
    async me() { return need() },
    async users() { isStaff(); return USERS },
    async tickets(f = {}) {
      need(); load()
      return delay(db.tickets.filter(visible).filter((t) =>
        (!f.status || t.status === f.status) && (!f.queue || t.queue === f.queue) && (!f.priority || t.priority === f.priority) &&
        (!f.q || [t.message, t.id, t.subject].join(' ').toLowerCase().includes(f.q.toLowerCase()))).map(out))
    },
    async ticket(id) {
      need(); load()
      const t = out(find(id))
      t.messages = db.messages.filter((m) => m.ticket === id && (me.role !== 'customer' || !m.private))
      if (me.role !== 'customer') {
        t.audit = db.audit.filter((a) => a.ticket === id).sort((a, b) => a.created.localeCompare(b.created))
        t.kb = db.kb.filter((k) => k.intent === t.intent)
        const owner = USERS.find((u) => u.name === t.owner)?.display || t.owner
        t.suggested_reply = REPLY_TEMPLATES[t.intent].replace('{name}', owner.split(' ')[0])
      }
      return delay(t)
    },
    async create({ message, subject = '', booking_ref = '' }) {
      need(); load()
      if (me.role !== 'customer') fail(403, 'Only customers create enquiries')
      const msg = (message || '').split(/\s+/).filter(Boolean).join(' ')
      if (msg.length < 3 || msg.length > 2000) fail(422, 'Enter 3–2000 characters')
      if (db.tickets.some((t) => t.owner === me.name && t.message === msg && !['resolved', 'closed'].includes(t.status))) fail(409, 'You already have an open enquiry with this message')
      const t = make(me.name, msg, { subject: subject.trim(), booking_ref: booking_ref.trim() })
      notify('admin', t.id, `New ${t.priority} priority ticket ${t.id} → ${t.queue}`)
      save(); return delay(out(t))
    },
    async update(id, b) {
      isStaff(); load()
      const t = find(id), changes = [], sets = {}
      if (b.status && b.status !== t.status) {
        if (!TRANSITIONS[t.status].includes(b.status)) fail(409, `Cannot move from ${t.status} to ${b.status}`)
        if (b.status === 'assigned' && !(b.assignee || t.assignee)) { if (me.role === 'agent') b.assignee = me.name; else fail(422, 'Choose an agent before assigning') }
        sets.status = b.status
        if (b.status === 'resolved') sets.resolved = iso()
      }
      if (b.assignee !== undefined && b.assignee !== null && b.assignee !== (t.assignee || '')) {
        if (me.role === 'agent' && !['', me.name].includes(b.assignee)) fail(403, 'Agents can only assign tickets to themselves')
        if (b.assignee && !USERS.some((u) => u.role === 'agent' && u.name === b.assignee)) fail(422, 'Unknown agent')
        sets.assignee = b.assignee || null
        if (b.assignee) notify(b.assignee, id, `${id} was assigned to you`)
        if (t.status === 'open' && b.assignee && !sets.status) sets.status = 'assigned'
      }
      if (b.intent) {
        if (!LABELS.includes(b.intent)) fail(422, 'Unknown intent')
        if (b.intent !== t.intent) { sets.intent = b.intent; changes.push(`intent corrected ${t.intent} → ${b.intent} (AI said ${t.predicted_intent})`) }
        else if (t.queue === 'Manual Review') changes.push(`intent confirmed by reviewer: ${b.intent}`)
        if (!b.queue && (b.intent !== t.intent || t.queue === 'Manual Review')) b.queue = QUEUES[b.intent]
      }
      if (b.queue && b.queue !== t.queue) { if (!ALL_QUEUES.includes(b.queue)) fail(422, 'Unknown queue'); sets.queue = b.queue }
      if (b.priority && b.priority !== t.priority) {
        if (!SLA_HOURS[b.priority]) fail(422, 'Unknown priority')
        sets.priority = b.priority; sets.due = iso(new Date(new Date(t.created).getTime() + SLA_HOURS[b.priority] * 36e5))
      }
      if (!Object.keys(sets).length) return out(t)
      for (const k of ['status', 'queue', 'priority', 'assignee']) if (k in sets) changes.push(`${k}: ${t[k] || '—'} → ${sets[k] || '—'}`)
      Object.assign(t, sets, { updated: iso() })
      log(id, changes.join('; '))
      if (sets.status) notify(t.owner, id, `Your enquiry ${id} is now ${sets.status}`)
      save(); return delay(out(t))
    },
    async message(id, body, priv) {
      need(); load()
      if (me.role === 'customer' && priv) fail(403, 'Customers cannot add private notes')
      const t = find(id)
      if (t.status === 'closed') fail(409, 'Ticket is closed')
      if (!body?.trim()) fail(422, 'Message is empty')
      db.messages.push({ id: rid(), ticket: id, actor: me.name, private: priv ? 1 : 0, body: body.trim(), created: iso() })
      log(id, priv ? 'private note added' : 'public reply sent')
      if (me.role === 'customer') {
        notify(t.assignee, id, `Customer replied on ${id}`)
        if (t.status === 'resolved') { t.status = 'open'; log(id, 'status: resolved → open (customer replied)') }
      } else if (!priv) notify(t.owner, id, `New reply from TravelDesk on ${id}`)
      t.updated = iso(); save(); return delay({ ok: true })
    },
    async rate(id, score, comment = '') {
      need(); load()
      const t = find(id)
      if (me.role !== 'customer' || !['resolved', 'closed'].includes(t.status)) fail(409, 'Only the customer can rate a resolved enquiry')
      Object.assign(t, { csat: score, csat_comment: comment }); log(id, `customer rating ${score}/5`); save(); return { ok: true }
    },
    async predict(text) { need(); return analyse(M, text) },
    async batch(texts) {
      isStaff()
      const results = texts.slice(0, 500).map((t) => { const a = analyse(M, t.slice(0, 2000)); return { text: t, intent: a.intent, confidence: a.confidence, queue: a.queue, priority: a.priority, manual_reasons: a.manual_reasons } })
      return { results, summary: results.reduce((a, r) => ((a[r.queue] = (a[r.queue] || 0) + 1), a), {}) }
    },
    async model() {
      need()
      return { version: M.version, threshold: M.threshold, labels: M.labels, queues: M.queues, concepts: M.concepts, metrics: M.metrics,
        features: { word: M.word.idf.length, char: M.char.idf.length, concepts: Object.keys(M.concepts).length } }
    },
    async analytics() {
      isStaff(); load()
      return delay(summarise(db.tickets.filter(visible).map(out), USERS.filter((u) => u.role === 'agent')))
    },
    async kb(intent) { need(); load(); return db.kb.filter((k) => !intent || k.intent === intent) },
    async kbAdd(a) { isAdmin(); load(); if (!LABELS.includes(a.intent) || a.title.length < 3 || a.body.length < 3) fail(422, 'Complete all fields'); db.kb.push({ id: rid(6), ...a }); save(); return { ok: true } },
    async kbDelete(id) { isAdmin(); load(); db.kb = db.kb.filter((k) => k.id !== id); save(); return { ok: true } },
    async notifications() { need(); load(); return db.notes.filter((n) => n.username === me.name).sort((a, b) => b.created.localeCompare(a.created)).slice(0, 50) },
    async notificationsRead() { need(); load(); db.notes.forEach((n) => n.username === me.name && (n.seen = 1)); save(); return { ok: true } },
    async exportCsv() {
      isAdmin(); load()
      const cols = ['id', 'owner', 'subject', 'message', 'booking_ref', 'channel', 'intent', 'predicted_intent', 'confidence', 'margin', 'queue', 'priority', 'status', 'assignee', 'created', 'updated', 'due', 'resolved', 'csat', 'csat_comment', 'model_version']
      const q = (v) => (v == null ? '' : /[",\n]/.test(String(v)) ? `"${String(v).replace(/"/g, '""')}"` : String(v))
      return [cols.join(','), ...db.tickets.map((t) => cols.map((c) => q(t[c])).join(','))].join('\n')
    },
    async exportAudit() { isAdmin(); load(); return db.audit },
    async seed(count = 40) {
      isAdmin(); load()
      for (let i = 0; i < count; i++) {
        const r = Math.random()
        // resolved tickets spread over 14 days; still-open ones are recent (realistic SLA mix)
        const created = new Date(Date.now() - (r > 0.5 ? Math.random() * 13 * 864e5 + Math.random() * 20 * 36e5 : (0.2 + Math.random() * 29.8) * 36e5))
        const prev = me
        const owner = Math.random() < 0.5 ? 'customer' : 'customer2'
        const t = make(owner, SAMPLE[Math.floor(Math.random() * SAMPLE.length)], { created, channel: ['web', 'web', 'email', 'whatsapp'][Math.floor(Math.random() * 4)] })
        me = prev
        const agent = Math.random() < 0.5 ? 'agent' : 'agent2'
        if (r > 0.25) Object.assign(t, { status: 'assigned', assignee: agent })
        if (r > 0.5) Object.assign(t, { status: 'resolved', resolved: iso(new Date(Math.min(Date.now(), created.getTime() + (0.5 + Math.random() * 29.5) * 36e5))), csat: [null, 3, 4, 4, 5, 5][Math.floor(Math.random() * 6)] })
      }
      save(); return { created: count }
    },
    async reset() { isAdmin(); localStorage.removeItem(KEY); load(); save(); return { ok: true } },
  }
}

export const api = OFFLINE ? local() : remote()
