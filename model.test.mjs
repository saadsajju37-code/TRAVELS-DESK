import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { analyse } from '../src/lib/model.js'
const M = JSON.parse(readFileSync(new URL('../src/model.json', import.meta.url)))

test('routes clear enquiries to the right queue', () => {
  assert.equal(analyse(M, 'My suitcase never arrived in Toronto').intent, 'baggage')
  assert.equal(analyse(M, 'Do I need a transit visa for Doha?').queue, 'Documentation')
})
test('disruption and urgency raise priority', () => {
  assert.equal(analyse(M, 'I missed my connection and I am stranded').priority, 'high')
  assert.equal(analyse(M, 'Please book a flight urgently').priority, 'high')
})
test('multi-intent goes to manual review', () => {
  const a = analyse(M, 'Cancel my booking and also tell me the baggage allowance')
  assert.equal(a.queue, 'Manual Review')
})
test('probabilities sum to one', () => {
  const p = Object.values(analyse(M, 'hello').probabilities).reduce((a, b) => a + b, 0)
  assert.ok(Math.abs(p - 1) < 1e-9)
})
