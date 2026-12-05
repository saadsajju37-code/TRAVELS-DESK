// Reads a JSON array of strings on stdin, prints JS model analyses as JSON (used by backend/tests/test_parity.py)
import { readFileSync } from 'node:fs'
import { analyse } from '../src/lib/model.js'
const M = JSON.parse(readFileSync(new URL('../src/model.json', import.meta.url)))
const texts = JSON.parse(readFileSync(0, 'utf8'))
process.stdout.write(JSON.stringify(texts.map((t) => analyse(M, t))))
