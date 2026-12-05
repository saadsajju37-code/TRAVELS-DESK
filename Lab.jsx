import React, { useEffect, useState } from 'react'
import { LABELS, MODEL, api } from '../lib/api.js'
import { ChartCard, Heatmap, HBars, INTENT, Icon, LineChart, QueueTag, PriorityTag, Stat, download, pct, useToast } from '../ui.jsx'
import AiPanel from './AiPanel.jsx'

const EXAMPLES = [
  'My flight to Doha was cancelled and I am stuck at the airport',
  'Can I bring my golf clubs on the plane?',
  'Please move my return flight to next Friday',
  'I was charged twice for the same ticket',
  'Do I need a transit visa for Frankfurt?',
  'Cancel my booking and also tell me the baggage allowance',
  'hello',
]
const M = MODEL.metrics

function Playground() {
  const toast = useToast()
  const [text, setText] = useState(EXAMPLES[0])
  const [a, setA] = useState(null)
  const [ms, setMs] = useState(null)
  const run = async (t = text) => {
    if (!t.trim()) return
    const s = performance.now()
    try { setA(await api.predict(t)); setMs(performance.now() - s) } catch (e) { toast(e.message, 'error') }
  }
  useEffect(() => { run() }, [])
  return (
    <div className="grid g2" style={{ alignItems: 'start' }}>
      <div className="card">
        <div className="card-head"><h3><Icon name="edit" size={20} style={{ color: 'var(--primary)' }} />Try any enquiry</h3></div>
        <textarea className="textarea" value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && (e.ctrlKey || e.metaKey) && run()} aria-label="Enquiry text" />
        <div className="row" style={{ margin: '10px 0' }}><button className="btn" onClick={() => run()}><Icon name="spark" size={18} />Analyse</button>{ms != null && <span className="small muted">Round trip {ms.toFixed(1)} ms</span>}</div>
        <div className="small muted" style={{ margin: '12px 0 6px' }}>Examples</div>
        <div className="row">{EXAMPLES.map((e) => <button key={e} className="chip" onClick={() => { setText(e); run(e) }}>{e.length > 38 ? e.slice(0, 36) + '…' : e}</button>)}</div>
      </div>
      <div className="card"><div className="card-head"><h3><Icon name="spark" size={20} style={{ color: 'var(--primary)' }} />Explanation</h3></div>{a ? <AiPanel a={a} /> : <div className="skeleton" style={{ height: 200 }} />}</div>
    </div>
  )
}

function Batch() {
  const toast = useToast()
  const [text, setText] = useState('Lost my luggage in Heathrow\nI need to cancel my hotel\nMy flight was delayed 4 hours\nWhat time do you open?\nCan I change my name on the ticket?')
  const [res, setRes] = useState(null)
  const run = async () => {
    const lines = text.split('\n').map((l) => l.trim()).filter(Boolean)
    if (!lines.length) return
    try { setRes(await api.batch(lines.slice(0, 500))) } catch (e) { toast(e.message, 'error') }
  }
  const upload = async (f) => {
    if (!f) return
    let s = await f.text()
    if (f.name.endsWith('.csv')) {
      const rows = s.split(/\r?\n/).filter(Boolean)
      const head = rows[0].toLowerCase().split(',')
      const col = Math.max(0, head.indexOf('text'))
      s = rows.slice(head.includes('text') ? 1 : 0).map((r) => (r.match(/("([^"]|"")*"|[^,]*)/g) || []).filter((_, i) => i % 2 === 0)[col]?.replace(/^"|"$/g, '').replace(/""/g, '"') || '').join('\n')
    }
    setText(s)
  }
  const exportRes = () => {
    const q = (v) => (/[",\n]/.test(String(v)) ? `"${String(v).replace(/"/g, '""')}"` : String(v))
    download('traveldesk-batch.csv', ['text,intent,confidence,queue,priority,manual_reasons', ...res.results.map((r) => [r.text, r.intent, r.confidence.toFixed(4), r.queue, r.priority, r.manual_reasons.join('; ')].map(q).join(','))].join('\n'), 'text/csv')
  }
  return (
    <div className="stack">
      <div className="card">
        <div className="card-head"><h3><Icon name="upload" size={20} style={{ color: 'var(--primary)' }} />Classify many enquiries at once</h3><span className="small muted">One per line · up to 500 · or upload .txt / .csv with a “text” column</span></div>
        <textarea className="textarea" style={{ minHeight: 140 }} value={text} onChange={(e) => setText(e.target.value)} aria-label="Enquiries, one per line" />
        <div className="row" style={{ marginTop: 10 }}>
          <button className="btn" onClick={run}><Icon name="spark" size={18} />Run batch</button>
          <label className="btn outline" style={{ cursor: 'pointer' }}><Icon name="upload" size={18} />Upload file<input type="file" accept=".txt,.csv" hidden onChange={(e) => upload(e.target.files[0])} /></label>
          {res && <button className="btn text" onClick={exportRes}><Icon name="download" size={18} />Download results</button>}
        </div>
      </div>
      {res && (
        <div className="grid" style={{ gridTemplateColumns: 'minmax(0,2fr) minmax(260px,1fr)', alignItems: 'start' }}>
          <div className="card" style={{ padding: 0 }}><div className="table-wrap"><table className="t">
            <thead><tr><th>Enquiry</th><th>Intent</th><th className="num">Conf.</th><th>Queue</th><th>Priority</th></tr></thead>
            <tbody>{res.results.map((r, i) => <tr key={i}><td style={{ maxWidth: 360 }}>{r.text}</td><td><span className="row" style={{ flexWrap: 'nowrap' }}><span className="dot" style={{ background: INTENT[r.intent].color }} />{INTENT[r.intent].label}</span></td><td className="num">{pct(r.confidence)}</td><td><QueueTag q={r.queue} /></td><td><PriorityTag p={r.priority} /></td></tr>)}</tbody>
          </table></div></div>
          <ChartCard title="Routing summary" table={{ cols: ['Queue', 'Enquiries'], rows: Object.entries(res.summary) }}>
            <HBars data={Object.entries(res.summary).map(([q, v]) => ({ label: q, value: v, color: q === 'Manual Review' ? 'var(--outline-2)' : INTENT[Object.entries(MODEL.queues).find(([, x]) => x === q)?.[0]]?.color }))} />
          </ChartCard>
        </div>
      )}
    </div>
  )
}

function Evaluation() {
  const comp = Object.entries(M.comparison)
  const sets = [['v1_test', 'Original v1 test', 'var(--s2)'], ['v2_test', 'v2 grouped test', 'var(--s1)'], ['challenge', 'Hand-written challenge', 'var(--s6)']]
  const cc = M.coverage_curve
  const ti = cc.findIndex((c) => Math.abs(c.threshold - MODEL.threshold) < 1e-6)
  const short = (l) => INTENT[l].label.split(' ')[0]
  return (
    <div className="stack">
      <div className="grid g4">
        <Stat icon="spark" label="Challenge accuracy" value={pct(M.challenge_accuracy, 1)} hint={`was ${pct(M.baseline_challenge_accuracy)} with original baseline`} />
        <Stat icon="check" label="Original v1 test" value={pct(M.v1_test_accuracy, 1)} hint={`was ${pct(M.baseline_v1_test_accuracy, 1)} (baseline)`} />
        <Stat icon="refresh" label="Grouped 6-fold CV" value={pct(M.cv_accuracy_mean, 1)} hint={`± ${pct(M.cv_accuracy_sd, 1)} across folds`} />
        <Stat icon="person" label="Challenge → manual review" value={pct(M.challenge_manual_rate, 1)} hint="0 wrong auto-routes at chosen threshold" />
      </div>
      <ChartCard title="Model comparison – accuracy" icon="chart" sub="Every model evaluated on phrase groups it never saw in training"
        table={{ cols: ['Model', ...sets.map((s) => s[1])], rows: comp.map(([n, v]) => [n, ...sets.map(([k]) => (v[k] ? pct(v[k].accuracy, 1) : '—'))]) }}>
        {comp.map(([name, v]) => (
          <div key={name} style={{ marginBottom: 14 }}>
            <div className="small" style={{ fontWeight: 500, marginBottom: 2 }}>{name}</div>
            <HBars max={1} format={(x) => pct(x)} data={sets.filter(([k]) => v[k]).map(([k, l, c]) => ({ label: l, value: v[k].accuracy, color: c }))} />
          </div>
        ))}
      </ChartCard>
      <div className="grid g2">
        <ChartCard title="Confusion – challenge set" icon="table" sub="80 hand-written enquiries, 10 per intent" table={{ cols: ['True \\ Pred', ...LABELS.map(short)], rows: M.confusion_challenge.map((r, i) => [short(LABELS[i]), ...r]) }}>
          <Heatmap matrix={M.confusion_challenge} labels={LABELS} short={short} />
        </ChartCard>
        <ChartCard title="Confusion – v2 grouped test" icon="table" sub="Unseen phrase groups" table={{ cols: ['True \\ Pred', ...LABELS.map(short)], rows: M.confusion_test.map((r, i) => [short(LABELS[i]), ...r]) }}>
          <Heatmap matrix={M.confusion_test} labels={LABELS} short={short} />
        </ChartCard>
        <ChartCard title="Confidence threshold trade-off" icon="tune" sub="Raising the threshold sends more tickets to humans"
          table={{ cols: ['Threshold', 'Coverage', 'Auto accuracy'], rows: cc.map((c) => [c.threshold.toFixed(2), pct(c.coverage, 1), pct(c.auto_accuracy, 1)]) }}>
          <LineChart xs={cc.map((c) => c.threshold.toFixed(2))} marker={ti >= 0 ? ti : undefined}
            series={[{ name: 'Coverage (auto-routed share)', color: 'var(--s1)', values: cc.map((c) => c.coverage) }, { name: 'Accuracy of auto-routed', color: 'var(--s6)', values: cc.map((c) => c.auto_accuracy) }]} />
        </ChartCard>
        <ChartCard title="Per-intent F1" icon="spark" sub="Challenge set" table={{ cols: ['Intent', 'Test F1', 'Challenge F1'], rows: LABELS.map((l) => [INTENT[l].label, M.per_class_test[l], M.per_class_challenge[l]]) }}>
          <HBars max={1} format={(x) => x.toFixed(2)} data={LABELS.map((l) => ({ label: INTENT[l].label, value: M.per_class_challenge[l], color: INTENT[l].color }))} />
        </ChartCard>
      </div>
      <ChartCard title="Grouped cross-validation (6 folds, 96 phrase groups)" icon="refresh" table={{ cols: ['Config', 'Mean acc', 'SD', 'Macro F1'], rows: Object.entries(M.cv).map(([k, v]) => [k, pct(v.accuracy_mean, 1), pct(v.accuracy_sd, 1), pct(v.macro_f1_mean, 1)]) }}>
        <HBars max={1} format={(x) => pct(x, 1)} data={Object.entries(M.cv).map(([k, v], i) => ({ label: { word_only: 'Word n-grams only', word_char: 'Word + char n-grams', hybrid: 'Hybrid (+ concepts)' }[k] || k, value: v.accuracy_mean, color: ['var(--s2)', 'var(--s3)', 'var(--s1)'][i] }))} />
        <div className="small muted">Ablation: adding character n-grams and then the travel concept lexicon each improves generalisation to unseen phrasings.</div>
      </ChartCard>
    </div>
  )
}

function ModelCard() {
  return (
    <div className="grid g2" style={{ alignItems: 'start' }}>
      <div className="card">
        <h3 style={{ marginBottom: 10 }}>Model card · {MODEL.version}</h3>
        <table className="t"><tbody>
          {[['Algorithm', 'Multinomial logistic regression (C = 4)'], ['Features', `Word 1–2 gram TF-IDF (${MODEL.word.idf.length}) + char_wb 2–5 gram TF-IDF (${MODEL.char.idf.length}) + ${Object.keys(MODEL.concepts).length} travel concepts`],
            ['Classes', MODEL.labels.length + ' intents → 8 queues + Manual Review'], ['Confidence threshold', `${MODEL.threshold} (chosen on out-of-fold grouped CV, utility = correct − 2×wrong)`],
            ['Manual review triggers', 'Low confidence · multiple intent concepts joined by and/also · no known vocabulary'], ['Priority rule', 'High if disruption or urgency cue (urgent, stranded, asap, today…) · SLA 4 h vs 24 h'],
            ['Training data', 'Synthetic dataset v2 – 2,304 sentences, 96 phrase groups (8/2/2 train/val/test per intent)'], ['Latency', `${M.latency_ms} ms per analysed message (Python, incl. explanation)`], ['Trained', M.trained_at]]
            .map(([k, v]) => <tr key={k}><td className="muted" style={{ width: 160 }}>{k}</td><td>{v}</td></tr>)}
        </tbody></table>
      </div>
      <div className="stack">
        <div className="card">
          <h3 style={{ marginBottom: 8 }}>Travel concept lexicon</h3>
          {Object.entries(MODEL.concepts).map(([k, v]) => <div key={k} style={{ marginBottom: 8 }}><b style={{ fontWeight: 500 }}>{k.replace('_', ' ')}</b><div className="small muted">{v.join(', ')}</div></div>)}
        </div>
        <div className="card filled">
          <h3 style={{ marginBottom: 8 }}>Limitations</h3>
          <ul className="small" style={{ paddingLeft: 18, margin: 0 }}>
            <li>Training data is template-generated; real customer language is messier.</li>
            <li>Lexicon and challenge set were written by the developer – results are likely optimistic. An independent test set is needed.</li>
            <li>Confidence is not calibrated; it is used as a routing control.</li>
            <li>English only. No transformer comparison was run (no pretrained checkpoint offline).</li>
          </ul>
        </div>
      </div>
    </div>
  )
}

export default function Lab() {
  const [tab, setTab] = useState('play')
  const tabs = [['play', 'Playground'], ['batch', 'Batch classify'], ['eval', 'Evaluation'], ['card', 'Model card']]
  return (
    <div className="stack" style={{ marginTop: 8 }}>
      <div><h1>AI Lab</h1><div className="muted">Inspect, test and evaluate the triage model</div></div>
      <div className="tabs" role="tablist">{tabs.map(([k, l]) => <button key={k} role="tab" aria-selected={tab === k} className={'tab' + (tab === k ? ' on' : '')} onClick={() => setTab(k)}>{l}</button>)}</div>
      {tab === 'play' && <Playground />}
      {tab === 'batch' && <Batch />}
      {tab === 'eval' && <Evaluation />}
      {tab === 'card' && <ModelCard />}
    </div>
  )
}
