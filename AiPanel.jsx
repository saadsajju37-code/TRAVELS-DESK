import React from 'react'
import { MODEL } from '../lib/api.js'
import { ConfidenceRing, INTENT, Icon, QueueTag, PriorityTag, pct } from '../ui.jsx'

const pretty = (f) => {
  const [kind, ...rest] = f.split(':')
  const v = rest.join(':')
  if (kind === 'concept') return { kind: 'Concept', text: v.replace('_', ' '), icon: 'spark' }
  if (kind === 'char') return { kind: 'Chars', text: `“${v.trim()}”`, icon: 'edit' }
  return { kind: 'Word', text: v, icon: 'doc' }
}

export default function AiPanel({ a, compact }) {
  if (!a) return null
  const probs = Object.entries(a.probabilities).sort((x, y) => y[1] - x[1])
  const shown = compact ? probs.slice(0, 3) : probs
  return (
    <div>
      <div className="row" style={{ gap: 16, flexWrap: 'nowrap', alignItems: 'center' }}>
        <ConfidenceRing value={a.confidence} threshold={MODEL.threshold} />
        <div style={{ minWidth: 0 }}>
          <div className="small muted">Predicted intent</div>
          <div style={{ fontSize: 20, fontWeight: 500, display: 'flex', alignItems: 'center', gap: 8 }}>
            <span className="dot" style={{ background: INTENT[a.intent].color, width: 12, height: 12 }} />{INTENT[a.intent].label}
          </div>
          <div className="row" style={{ marginTop: 6 }}><QueueTag q={a.queue} /><PriorityTag p={a.priority} /></div>
        </div>
      </div>
      {a.manual_reasons.length > 0 && (
        <div className="banner warn" style={{ marginTop: 12 }}><Icon name="person" size={18} /><div><b>Sent to a human reviewer</b><div className="small">{a.manual_reasons.join(' · ')}</div></div></div>
      )}
      <div style={{ marginTop: 14 }}>
        <div className="small muted" style={{ marginBottom: 4 }}>Probability by intent {compact ? '(top 3)' : ''}</div>
        {shown.map(([k, p]) => (
          <div className="prob-row" key={k} title={`${INTENT[k].label}: ${pct(p, 1)}`}>
            <span className="row" style={{ flexWrap: 'nowrap' }}><span className="dot" style={{ background: INTENT[k].color }} />{INTENT[k].label}</span>
            <div className="prob-track"><div className="prob-fill" style={{ width: pct(p, 1), background: INTENT[k].color }} /></div>
            <span className="num">{pct(p, p < 0.1 ? 1 : 0)}</span>
          </div>
        ))}
      </div>
      {!compact && (
        <>
          <div className="small muted" style={{ margin: '14px 0 4px' }}>Why – strongest evidence for “{INTENT[a.intent].label}”</div>
          <div>{a.top_features.length ? a.top_features.map((f) => { const p = pretty(f.feature); return <span className="feature" key={f.feature} title={`${p.kind} contribution +${f.weight}`}><Icon name={p.icon} size={14} /><b>{p.text}</b><span className="muted">+{f.weight.toFixed(2)}</span></span> }) : <span className="small muted">No positive evidence – unknown vocabulary.</span>}</div>
          {Object.keys(a.concepts).length > 0 && (
            <>
              <div className="small muted" style={{ margin: '12px 0 4px' }}>Travel concepts detected</div>
              <div>{Object.entries(a.concepts).map(([c, terms]) => <span className="feature" key={c}><b>{c.replace('_', ' ')}</b><span className="muted">{terms.join(', ')}</span></span>)}</div>
            </>
          )}
          {a.urgency_terms.length > 0 && <div className="small" style={{ marginTop: 10 }}><Icon name="bolt" size={14} style={{ verticalAlign: -2, color: 'var(--bad)' }} /> Urgency cues: {a.urgency_terms.join(', ')}</div>}
          <div className="small muted" style={{ marginTop: 10 }}>Margin to runner-up {pct(a.margin)} · {a.features} active features · {a.model_version}</div>
        </>
      )}
    </div>
  )
}
