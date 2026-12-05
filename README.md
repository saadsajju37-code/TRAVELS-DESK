# TravelDesk AI v2 — AI-assisted travel enquiry triage

A research prototype that reads a customer's travel enquiry, predicts its intent, routes it to the right
support queue (or to a human reviewer when unsure), sets priority and SLA, and gives staff a complete ticket
workspace with an explanation for every AI decision. The interface uses a Pay-style Material design
(white canvas, pill shapes, round quick-action buttons, light and dark themes).

> **Local demonstration only.** Synthetic enquiries only. Demo password `DemoOnly123!`.
> Not connected to any airline, booking or payment system. Never enter real personal, passport or card data.

---

## 1. Three ways to run it

| Option | What you need | How | Best for |
|---|---|---|---|
| **A. Offline edition** | A web browser | Double-click **`TravelDesk_AI_Offline.html`** | Demos, viva, marking – no install |
| **B. Full stack, one command** | Python 3.10+ | `./run.sh` (macOS/Linux) or `run.bat` (Windows), then open http://127.0.0.1:8000 | Real API + database |
| **C. Developer mode** | Python 3.10+ and Node 18+ | see below | Editing the UI |

The offline edition runs **the same trained model** in the browser (identical arithmetic, verified by a parity
test on 3,588 sentences) and keeps data in the browser's local storage.

**Option C – developer mode**
```bash
cd backend
pip install -r requirements.txt
python train.py                      # rebuilds dataset v2, experiments, figures, model (~10 s)
uvicorn app:app --host 127.0.0.1 --port 8000
# second terminal
cd frontend
npm install
npm run dev                          # http://127.0.0.1:5173 (proxies /api to :8000)
npm run build                        # dist/ – served automatically by FastAPI at :8000
npm run build:offline                # dist-offline/index.html – single self-contained file
```
API docs (Swagger): http://127.0.0.1:8000/docs · PostgreSQL (optional): `docker compose up -d`, `pip install "psycopg[binary]"`,
then set `DATABASE_URL=postgresql+psycopg://travel:localdemo@localhost:5432/travel` before starting the backend.

**Demo accounts** (password `DemoOnly123!`)

| Account | Name | Role | What to try |
|---|---|---|---|
| `customer` | Aisha Rahman | Customer | Quick-action circles, live AI preview, conversation, rating |
| `customer2` | Daniel Okafor | Customer | Cannot see Aisha's tickets (isolation) |
| `agent` | Priya Nair | Agent | Pick up from pool, reply, private notes, resolve |
| `agent2` | Tom Walker | Agent | Workload comparison |
| `admin` | Operations Admin | Admin | Load demo data, assign, bulk actions, Insights, AI Lab, exports |

Tip: sign in as **admin → "Load demo data"** first so the dashboards have something to show.

---

## 2. What changed from v1

| Area | v1 (uploaded) | v2 (this build) |
|---|---|---|
| Model | Word TF-IDF + logistic regression | **Hybrid**: word 1–2 gram + char 2–5 gram TF-IDF + 8 travel concepts, with explanations |
| Accuracy on original v1 test | 37.5 % | **100 %** (no leakage – checked) |
| Hand-written challenge set | 60 % | **95 %**, and **0 wrong auto-routes** at the chosen threshold |
| Dataset | 1,200 rows, 5 phrases per intent, broken grammar ("help me flight was delayed") | 2,304 rows, 12 phrase groups per intent, grammatical request and statement templates |
| Evaluation | Single split | Grouped 6-fold CV, ablation, challenge set, coverage/threshold curve, per-class F1 |
| Threshold | Chosen on a perfectly classified validation set | Chosen on out-of-fold grouped-CV probabilities (utility = correct − 2 × wrong) |
| Manual review | Confidence or the word "and" | Confidence, **two or more intent concepts** joined by and/also, or no known vocabulary |
| Priority | Disruption only | Disruption **or** urgency cues (urgent, stranded, asap, today…); SLA 4 h vs 24 h |
| Sessions | In-memory tokens | Hashed tokens in DB with expiry, logout, login rate limiting (5 / 5 min) |
| Messaging | Notes as audit events only | Public replies **and** private staff notes, customer replies reopen resolved tickets |
| UI | Basic form | Full Pay-style app: 9 screens, charts, dark mode, mobile layout, keyboard shortcuts |

---

## 3. Feature list

**Customers**
- Home with greeting, open/waiting/resolved counters and **8 quick-action circles** (Booking, Change, Cancel, Refund, Baggage, Visa & docs, Disruption, General) that pre-fill an enquiry
- **Live AI routing preview** while typing: intent, confidence ring, top-3 probabilities, queue, priority and expected response time
- Sensitive-data guard (card / passport / password patterns block submission)
- Conversation thread, status stepper (Open → Assigned → Pending → Resolved), reply to reopen
- 1–5 star satisfaction rating with comment after resolution
- Help centre: searchable knowledge articles by topic + FAQ

**Agents and admins**
- Work dashboard: SLA breaches, high-priority, manual-review "Needs attention" list, unassigned pool with **Pick up**
- Queue circles with live counts → filtered ticket list
- Ticket list with status chips, queue/intent/priority/scope filters, 5 sort orders, list or table view, **CSV export of the current view**
- Admin **bulk actions**: assign to agent, raise priority
- Ticket workspace: change status (validated transitions), priority (recomputes SLA), queue, assignee, **correct the AI intent** (logged as feedback), "Confirm intent & route" for manual-review tickets
- Reply vs **private note** toggle, **suggested reply** per intent, insert knowledge-base text
- Tabs: AI analysis (probabilities, strongest evidence features, detected concepts, urgency cues), Knowledge, **Audit trail**
- Notifications drawer (assignment, customer reply, status change)

**Insights** – 6 KPI tiles (total, manual-review rate, SLA breached, average resolution time, CSAT, AI–staff agreement),
daily volume area chart, status and channel donuts, intent and queue bars, team workload, recent AI corrections.
Every chart has a hover tooltip and a **table view** toggle for accessibility.

**AI Lab** – Playground (any text, explanation, latency) · **Batch classify** (paste or upload .txt/.csv, up to 500,
download results) · Evaluation (model comparison, two confusion matrices, threshold trade-off curve, per-intent F1,
cross-validation) · Model card (algorithm, features, threshold, lexicon, limitations).

**Platform** – light and dark themes (chart colours validated for colour-vision deficiency in both), responsive mobile
layout with bottom navigation, keyboard shortcuts (`/` search, `n` new enquiry, Ctrl/⌘+Enter send), admin exports
(tickets CSV, audit JSON), demo-data seeding, offline reset.

---

## 4. Results (all numbers from `backend/evidence/metrics.json`)

| Model | Original v1 test | v2 grouped test | Hand-written challenge |
|---|---|---|---|
| Baseline v1 (word 1–2 gram, v1 data) | 37.5 % | – | 60.0 % |
| Word only (v2 data) | 50.0 % | 64.1 % | 81.2 % |
| Word + char n-grams (v2 data) | 65.0 % | 77.3 % | 88.8 % |
| **Hybrid (deployed)** | **100 %** | **100 %** | **95.0 %** |

| Grouped 6-fold CV (96 phrase groups) | Accuracy mean ± sd | Macro-F1 mean ± sd |
|---|---|---|
| Word only | 60.0 % ± 10.4 % | 58.3 % ± 12.1 % |
| Word + char | 66.2 % ± 9.0 % | 64.2 % ± 10.6 % |
| **Hybrid** | **98.8 % ± 3.0 %** | **98.7 % ± 3.1 %** |

**Routing at threshold 0.65:** v2 test – 82.3 % auto-routed, 100 % of those correct.
Challenge set – 87.5 % auto-routed correctly, 12.5 % sent to manual review, **0 % auto-routed to the wrong queue**
(all 4 misclassified messages were caught by the review gate). Latency ≈ 2.8 ms per message including the explanation.

Figures in `backend/evidence/`: `model_comparison.png`, `cv_boxplot.png`, `threshold_tradeoff.png`, `per_class_f1.png`,
`confusion_test.png`, `confusion_challenge.png`. Full write-up: `backend/evidence/REPORT.md`.

### Threats to validity (state these in any write-up)
1. Both datasets are template-generated. v2 is more varied but still synthetic.
2. The concept lexicon and the challenge set were written by the developer, who had seen the vocabulary,
   so the hybrid gains are **likely optimistic**. An independently written test set (other people, real anonymised enquiries) is the next step.
3. The challenge set has 10 messages per intent; one error moves a class F1 by about 5–10 points.
4. Confidence is not calibrated; the threshold is a routing control, not a probability guarantee.
5. No transformer comparison (no pretrained checkpoint available offline).
6. The priority rule agrees 100 % with labels generated from the same cue words, which checks the implementation only, not real-world validity.

---

## 5. Architecture

```
Browser (React 18 + Vite, Pay-style Material UI)
   │  src/lib/api.js   ── remote mode ──►  FastAPI  /api/*  ──► SQLAlchemy ──► SQLite (default) / PostgreSQL
   │                   ── offline mode ─►  in-browser engine (src/lib/model.js) + localStorage
   └─ src/model.json  (exported weights, vocabularies, lexicon, metrics)
backend/ml/engine.py  HybridIntentModel: fit · analyse (intent, probabilities, routing, priority, explanation) · export
backend/train.py      dataset v2 → experiments → figures → REPORT.md → model.joblib + model.json
```

**Main API endpoints** (all under `/api`, Bearer token): `auth/login|logout|me`, `tickets` (GET with filters, POST),
`tickets/{id}` (GET, PATCH), `tickets/{id}/messages`, `tickets/{id}/rating`, `ai/predict`, `ai/batch`, `ai/model`,
`analytics`, `kb` (GET, POST, DELETE), `notifications`, `notifications/read`, `export/tickets.csv`, `export/audit.json`,
`admin/seed-demo`, `health`.

**Status transitions:** open → assigned/resolved · assigned → pending/resolved · pending → assigned/resolved ·
resolved → closed/open (customer reply reopens) · closed is final.

---

## 6. Tests

| Suite | Command | Covers | Result |
|---|---|---|---|
| API | `cd backend && python -m pytest -q` | auth, session expiry/logout, customer and agent isolation, transitions, private notes hidden from customers, rating rules, manual review + correction, priority, AI endpoints, KB permissions, seeding, CSV export, rate limiting | 6 passed |
| Python ↔ browser parity | (same pytest run) | Identical intent, queue, priority and review reasons on all 3,588 dataset + challenge sentences; max confidence difference < 0.002 | 1 passed |
| JS model | `cd frontend && npm test` | routing, priority, multi-intent, probability sum | 4 passed |
| Browser walkthrough | Playwright (Chrome) | every page, all roles, light/dark, mobile; API and offline builds | 0 console errors |

---

## 7. Project layout

```
TravelDesk_AI_Offline.html   ← double-click demo (single file, ~530 KB)
run.sh / run.bat             ← one-command full stack
compose.yaml                 ← optional PostgreSQL
backend/
  app.py  train.py  requirements.txt
  ml/engine.py
  data/dataset_v1.csv  dataset_v2.csv  challenge.csv
  models/model.joblib  model.json
  evidence/REPORT.md  metrics.json  *.png
  tests/test_api.py  test_parity.py
frontend/
  index.html  package.json  vite.config.js
  src/  main.jsx  App.jsx  ui.jsx  styles.css  model.json
        lib/api.js  lib/model.js
        pages/ Login Home Tickets TicketDetail NewTicket AiPanel Insights Lab Help Settings
  dist/            ← production build served by FastAPI
  dist-offline/    ← single-file build
  tests/
docs/screenshots/  ← 15 screenshots (desktop, dark, mobile)
```

## 8. Remaining scope (honest)
Independent human-written test set and real (anonymised) enquiries · transformer comparison · probability calibration ·
multi-label intents instead of a review gate · retraining loop from staff corrections · email/WhatsApp channel connectors ·
production security review (HTTPS, CSRF, password reset, MFA) · PostgreSQL path is configured but only SQLite was exercised in tests · usability study.
