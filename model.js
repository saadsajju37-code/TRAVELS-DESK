// In-browser re-implementation of backend/ml/engine.py (HybridIntentModel.analyse).
// Parity with the Python model is checked by backend/tests/test_parity.py.

const TOKEN = /[\p{L}\p{N}\p{M}_]+/gu

export function tokens(text) {
  return (text.toLowerCase().match(TOKEN) || []).filter((t) => t.length >= 2)
}

function has(term, toks, joined) {
  if (term.includes(' ') || term.includes("'")) return joined.includes(` ${term} `)
  return toks.includes(term)
}

export function conceptHits(M, text) {
  const toks = tokens(text)
  const joinedApos = ' ' + (text.toLowerCase().match(/[\p{L}\p{N}\p{M}_']+/gu) || []).join(' ') + ' '
  const joinedPlain = ' ' + toks.join(' ') + ' '
  const out = {}
  for (const [name, terms] of Object.entries(M.concepts)) {
    const hit = terms.filter((t) => has(t, toks, t.includes("'") ? joinedApos : joinedPlain))
    if (hit.length) out[name] = hit
  }
  return out
}

export function urgencyHits(M, text) {
  const toks = tokens(text)
  const joined = ' ' + toks.join(' ') + ' '
  return M.urgency.filter((t) => has(t, toks, joined))
}

function wordGrams(toks) {
  const g = [...toks]
  for (let i = 0; i < toks.length - 1; i++) g.push(toks[i] + ' ' + toks[i + 1])
  return g
}

function charWbGrams(text) {
  const out = []
  for (const raw of text.toLowerCase().split(/\s+/).filter(Boolean)) {
    const w = ' ' + raw + ' '
    const chars = [...w]
    for (let n = 2; n <= 5; n++) {
      let off = 0
      out.push(chars.slice(off, off + n).join(''))
      while (off + n < chars.length) {
        off++
        out.push(chars.slice(off, off + n).join(''))
      }
      if (off === 0) break
    }
  }
  return out
}

function tfidf(grams, block, offset) {
  const f = new Map()
  for (const g of grams) {
    const i = block.vocab[g]
    if (i !== undefined) f.set(i, (f.get(i) || 0) + 1)
  }
  let norm = 0
  for (const [i, v] of f) {
    const x = v * block.idf[i]
    f.set(i, x)
    norm += x * x
  }
  norm = Math.sqrt(norm) || 1
  const out = []
  for (const [i, v] of f) out.push([offset + i, v / norm])
  return out
}

let _names = null
function featureNames(M) {
  if (_names) return _names
  const nw = M.word.idf.length, nc = M.char.idf.length
  const names = new Array(nw + nc + Object.keys(M.concepts).length)
  for (const [k, i] of Object.entries(M.word.vocab)) names[i] = 'word:' + k
  for (const [k, i] of Object.entries(M.char.vocab)) names[nw + i] = 'char:' + k
  Object.keys(M.concepts).forEach((c, j) => (names[nw + nc + j] = 'concept:' + c))
  return (_names = names)
}

export function vectorise(M, text) {
  const nw = M.word.idf.length, nc = M.char.idf.length
  const feats = [...tfidf(wordGrams(tokens(text)), M.word, 0), ...tfidf(charWbGrams(text), M.char, nw)]
  const hits = conceptHits(M, text)
  const names = Object.keys(M.concepts)
  const on = names.map((n) => (hits[n] ? 1 : 0))
  const norm = Math.sqrt(on.reduce((a, b) => a + b, 0))
  on.forEach((v, j) => v && feats.push([nw + nc + j, (v / norm) * M.concept_weight]))
  return { feats, hits }
}

export function analyse(M, text, topK = 6) {
  const { feats, hits } = vectorise(M, text)
  const z = M.coef.map((row, j) => feats.reduce((s, [i, v]) => s + row[i] * v, M.intercept[j]))
  const max = Math.max(...z)
  const e = z.map((x) => Math.exp(x - max))
  const sum = e.reduce((a, b) => a + b, 0)
  const probs = e.map((x) => x / sum)
  const order = probs.map((p, i) => [p, i]).sort((a, b) => b[0] - a[0])
  const j = order[0][1]
  const intent = M.labels[j]
  const confidence = probs[j]
  const intentConcepts = Object.keys(hits).filter((c) => c !== 'info')
  const joiner = /\b(and|also|plus|as well as)\b/.test(text.toLowerCase())
  const reasons = []
  if (confidence < M.threshold) reasons.push(`confidence ${Math.round(confidence * 100)}% below threshold ${Math.round(M.threshold * 100)}%`)
  if (joiner && intentConcepts.length >= 2) reasons.push('possible multi-intent enquiry (' + intentConcepts.join(', ') + ')')
  if (feats.length === 0) reasons.push('no known vocabulary')
  const names = featureNames(M)
  const top = feats
    .map(([i, v]) => ({ feature: names[i], weight: +(M.coef[j][i] * v).toFixed(4) }))
    .filter((x) => x.weight > 0)
    .sort((a, b) => b.weight - a.weight)
    .slice(0, topK)
  const urgent = urgencyHits(M, text)
  return {
    intent,
    confidence,
    margin: order[0][0] - order[1][0],
    probabilities: Object.fromEntries(M.labels.map((l, i) => [l, probs[i]])),
    queue: reasons.length ? 'Manual Review' : M.queues[intent],
    manual_reasons: reasons,
    priority: intent === 'disruption' || urgent.length ? 'high' : 'normal',
    urgency_terms: urgent,
    concepts: hits,
    features: feats.length,
    top_features: top,
    model_version: M.version,
  }
}
