"""TravelDesk AI – FastAPI backend.

Run:  uvicorn app:app --host 127.0.0.1 --port 8000
All API routes live under /api. If frontend/dist exists it is served at /.
Local research prototype: synthetic data only, demo credentials, no payments.
"""
from __future__ import annotations

import csv
import hashlib
import hmac
import io
import json
import os
import random
import secrets
import time
from collections import Counter, defaultdict
from datetime import datetime, timedelta, timezone
from pathlib import Path

import joblib
from fastapi import APIRouter, Depends, FastAPI, Header, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, Response
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field
from sqlalchemy import create_engine, text

from ml.engine import LABELS, MANUAL, QUEUES  # noqa: F401  (joblib needs ml.engine importable)

ROOT = Path(__file__).parent
DB_URL = os.getenv("DATABASE_URL", "sqlite:///" + str(ROOT / "traveldesk.db"))
engine = create_engine(DB_URL, future=True)
MODEL = joblib.load(ROOT / "models/model.joblib")
MODEL_JSON = json.loads((ROOT / "models/model.json").read_text())
DEMO_PASSWORD = os.getenv("DEMO_PASSWORD", "DemoOnly123!")
SESSION_HOURS = int(os.getenv("SESSION_HOURS", "12"))
SLA_HOURS = {"high": 4, "normal": 24}
ALL_QUEUES = [*QUEUES.values(), MANUAL]
TRANSITIONS = {"open": ["assigned", "resolved"], "assigned": ["pending", "resolved"],
               "pending": ["assigned", "resolved"], "resolved": ["closed", "open"], "closed": []}
USERS = [
    ("customer", "Aisha Rahman", "customer", "aisha@example.test"),
    ("customer2", "Daniel Okafor", "customer", "daniel@example.test"),
    ("agent", "Priya Nair", "agent", "priya@traveldesk.test"),
    ("agent2", "Tom Walker", "agent", "tom@traveldesk.test"),
    ("admin", "Operations Admin", "admin", "admin@traveldesk.test"),
]
KB_SEED = [
    ("booking", "How to book a new trip", "Share route, dates, passenger names and budget. A consultant confirms availability and holds seats for 24 hours before payment."),
    ("amendment", "Changing dates or names", "Date changes depend on fare rules; a fare difference and change fee may apply. Name corrections of up to 3 letters are usually free."),
    ("cancellation", "Cancellation policy", "Cancellations within 24 hours of booking are free. After that, the refundable amount depends on the fare conditions on your e-ticket."),
    ("refund", "Refund timelines", "Approved refunds reach the original payment method in 7–14 working days. You will receive an email when the refund is issued."),
    ("baggage", "Lost or delayed baggage", "File a Property Irregularity Report (PIR) at the airport, keep receipts for essentials and send us the PIR reference."),
    ("documents", "Visa and passport checks", "Most countries require 6 months passport validity. Always confirm transit visa rules for every connection airport."),
    ("disruption", "Delays, cancellations and missed connections", "Keep your boarding pass and receipts. For long delays you may be entitled to meals, rebooking or compensation; we will rebook you first."),
    ("general", "Opening hours and contact", "Our support team is available Monday–Saturday, 9:00–18:00. Urgent disruption cases are monitored 24/7."),
]
REPLY_TEMPLATES = {
    "booking": "Hello {name}, thank you for choosing us. We are checking availability for your trip and will share the best options shortly.",
    "amendment": "Hello {name}, we have received your change request. We will confirm any fare difference before making the change.",
    "cancellation": "Hello {name}, we have received your cancellation request and will confirm the refundable amount before we proceed.",
    "refund": "Hello {name}, we are checking the status of your refund with the provider and will update you within one working day.",
    "baggage": "Hello {name}, sorry about the trouble with your baggage. Please share your PIR reference so we can follow up with the airline.",
    "documents": "Hello {name}, we are checking the latest entry and visa rules for your itinerary and will reply with a checklist.",
    "disruption": "Hello {name}, we are sorry about the disruption. Your case is high priority and an agent is reviewing rebooking options now.",
    "general": "Hello {name}, thank you for contacting TravelDesk. A member of our team will get back to you shortly.",
}


def now() -> datetime:
    return datetime.now(timezone.utc)


def iso(d: datetime) -> str:
    return d.isoformat(timespec="seconds")


def hashpw(p: str, salt: str) -> str:
    return hashlib.pbkdf2_hmac("sha256", p.encode(), salt.encode(), 200_000).hex()


def sha(s: str) -> str:
    return hashlib.sha256(s.encode()).hexdigest()


DDL = [
    "CREATE TABLE IF NOT EXISTS users (name VARCHAR(80) PRIMARY KEY, display VARCHAR(120), role VARCHAR(20), email VARCHAR(160), salt VARCHAR(64), digest VARCHAR(128))",
    "CREATE TABLE IF NOT EXISTS sessions (token_hash VARCHAR(64) PRIMARY KEY, username VARCHAR(80), expires VARCHAR(40))",
    "CREATE TABLE IF NOT EXISTS tickets (id VARCHAR(32) PRIMARY KEY, owner VARCHAR(80), subject VARCHAR(200), message TEXT, booking_ref VARCHAR(40), channel VARCHAR(20), intent VARCHAR(40), predicted_intent VARCHAR(40), confidence FLOAT, margin FLOAT, queue VARCHAR(80), priority VARCHAR(20), status VARCHAR(20), assignee VARCHAR(80), created VARCHAR(40), updated VARCHAR(40), due VARCHAR(40), resolved VARCHAR(40), csat INTEGER, csat_comment TEXT, analysis TEXT, model_version VARCHAR(40))",
    "CREATE TABLE IF NOT EXISTS messages (id VARCHAR(32) PRIMARY KEY, ticket VARCHAR(32), actor VARCHAR(80), private INTEGER, body TEXT, created VARCHAR(40))",
    "CREATE TABLE IF NOT EXISTS audit (id VARCHAR(32) PRIMARY KEY, ticket VARCHAR(32), actor VARCHAR(80), action TEXT, created VARCHAR(40))",
    "CREATE TABLE IF NOT EXISTS notifications (id VARCHAR(32) PRIMARY KEY, username VARCHAR(80), ticket VARCHAR(32), body TEXT, seen INTEGER, created VARCHAR(40))",
    "CREATE TABLE IF NOT EXISTS kb (id VARCHAR(32) PRIMARY KEY, intent VARCHAR(40), title VARCHAR(200), body TEXT)",
]


def setup():
    with engine.begin() as c:
        for d in DDL:
            c.execute(text(d))
        for name, display, role, email in USERS:
            if not c.execute(text("SELECT name FROM users WHERE name=:n"), {"n": name}).first():
                s = secrets.token_hex(16)
                c.execute(text("INSERT INTO users VALUES (:n,:d,:r,:e,:s,:h)"),
                          dict(n=name, d=display, r=role, e=email, s=s, h=hashpw(DEMO_PASSWORD, s)))
        if not c.execute(text("SELECT id FROM kb")).first():
            for intent, title, body in KB_SEED:
                c.execute(text("INSERT INTO kb VALUES (:i,:k,:t,:b)"), dict(i=secrets.token_hex(6), k=intent, t=title, b=body))


setup()
app = FastAPI(title="TravelDesk AI API", version="2.0.0",
              description="Travel enquiry triage research prototype (synthetic data only).")
app.add_middleware(CORSMiddleware, allow_origins=["http://127.0.0.1:5173", "http://localhost:5173"],
                   allow_methods=["*"], allow_headers=["*"])
api = APIRouter(prefix="/api")
FAILED: dict[str, list[float]] = defaultdict(list)


# ------------------------------------------------------------------ auth
def current(authorization: str | None = Header(None)):
    tok = (authorization or "").removeprefix("Bearer ").strip()
    if not tok:
        raise HTTPException(401, "Sign in required")
    with engine.connect() as c:
        s = c.execute(text("SELECT * FROM sessions WHERE token_hash=:h"), {"h": sha(tok)}).mappings().first()
        if not s or s["expires"] < iso(now()):
            raise HTTPException(401, "Session expired")
        u = c.execute(text("SELECT name, display, role, email FROM users WHERE name=:n"), {"n": s["username"]}).mappings().first()
    return dict(u)


def staff(u=Depends(current)):
    if u["role"] == "customer":
        raise HTTPException(403, "Staff only")
    return u


def admin(u=Depends(current)):
    if u["role"] != "admin":
        raise HTTPException(403, "Admin only")
    return u


class Login(BaseModel):
    name: str
    password: str


@api.post("/auth/login")
def login(body: Login):
    key = body.name.lower()
    FAILED[key] = [t for t in FAILED[key] if t > time.time() - 300]
    if len(FAILED[key]) >= 5:
        raise HTTPException(429, "Too many attempts. Try again in 5 minutes.")
    with engine.connect() as c:
        r = c.execute(text("SELECT * FROM users WHERE name=:n"), {"n": key}).mappings().first()
    if not r or not hmac.compare_digest(r["digest"], hashpw(body.password, r["salt"])):
        FAILED[key].append(time.time())
        raise HTTPException(401, "Invalid credentials")
    tok = secrets.token_urlsafe(32)
    with engine.begin() as c:
        c.execute(text("DELETE FROM sessions WHERE expires < :n"), {"n": iso(now())})
        c.execute(text("INSERT INTO sessions VALUES (:h,:u,:e)"),
                  dict(h=sha(tok), u=r["name"], e=iso(now() + timedelta(hours=SESSION_HOURS))))
    return {"token": tok, "user": {"name": r["name"], "display": r["display"], "role": r["role"], "email": r["email"]}}


@api.post("/auth/logout")
def logout(authorization: str | None = Header(None)):
    tok = (authorization or "").removeprefix("Bearer ").strip()
    with engine.begin() as c:
        c.execute(text("DELETE FROM sessions WHERE token_hash=:h"), {"h": sha(tok)})
    return {"ok": True}


@api.get("/auth/me")
def me(u=Depends(current)):
    return u


@api.get("/users")
def users(u=Depends(staff)):
    with engine.connect() as c:
        return [dict(x) for x in c.execute(text("SELECT name, display, role, email FROM users ORDER BY role, name")).mappings()]


# ------------------------------------------------------------------ helpers
def log(c, ticket, actor, action):
    c.execute(text("INSERT INTO audit VALUES (:i,:t,:a,:x,:c)"),
              dict(i=secrets.token_hex(10), t=ticket, a=actor, x=action, c=iso(now())))


def notify(c, user, ticket, body):
    if user:
        c.execute(text("INSERT INTO notifications VALUES (:i,:u,:t,:b,0,:c)"),
                  dict(i=secrets.token_hex(10), u=user, t=ticket, b=body, c=iso(now())))


def row_out(r) -> dict:
    d = dict(r)
    d["analysis"] = json.loads(d["analysis"] or "{}")
    d["sla_breached"] = d["status"] not in ("resolved", "closed") and d["due"] < iso(now())
    return d


def fetch(c, tid, u):
    r = c.execute(text("SELECT * FROM tickets WHERE id=:i"), {"i": tid}).mappings().first()
    if not r or (u["role"] == "customer" and r["owner"] != u["name"]) or \
            (u["role"] == "agent" and r["assignee"] and r["assignee"] != u["name"]):
        raise HTTPException(404, "Ticket not found")
    return r


def visible_clause(u):
    if u["role"] == "customer":
        return " WHERE owner=:u", {"u": u["name"]}
    if u["role"] == "agent":   # own tickets + unassigned pool
        return " WHERE (assignee=:u OR assignee IS NULL OR assignee='')", {"u": u["name"]}
    return " WHERE 1=1", {}


def create_ticket(c, owner, message, subject="", booking_ref="", channel="web", created=None):
    a = MODEL.analyse(message)
    tid = "TD-" + "".join(random.choices("ABCDEFGHJKLMNPQRSTUVWXYZ23456789", k=6))
    created = created or now()
    due = created + timedelta(hours=SLA_HOURS[a["priority"]])
    c.execute(text("INSERT INTO tickets VALUES (:id,:o,:s,:m,:b,:ch,:k,:k,:f,:mg,:q,:p,'open',NULL,:cr,:cr,:du,NULL,NULL,NULL,:an,:v)"),
              dict(id=tid, o=owner, s=subject or message[:80], m=message, b=booking_ref, ch=channel, k=a["intent"],
                   f=a["confidence"], mg=a["margin"], q=a["queue"], p=a["priority"], cr=iso(created), du=iso(due),
                   an=json.dumps(a), v=a["model_version"]))
    log(c, tid, owner, f"Created via {channel}. AI: {a['intent']} ({a['confidence']:.0%}) → {a['queue']}"
        + (f" [{'; '.join(a['manual_reasons'])}]" if a["manual_reasons"] else ""))
    return tid, a


# ------------------------------------------------------------------ tickets
class NewTicket(BaseModel):
    message: str = Field(min_length=3, max_length=2000)
    subject: str = Field(default="", max_length=200)
    booking_ref: str = Field(default="", max_length=40)


class Update(BaseModel):
    status: str | None = None
    queue: str | None = None
    priority: str | None = None
    assignee: str | None = None
    intent: str | None = None


class Msg(BaseModel):
    body: str = Field(min_length=1, max_length=4000)
    private: bool = False


class Rating(BaseModel):
    score: int = Field(ge=1, le=5)
    comment: str = Field(default="", max_length=1000)


@api.post("/tickets", status_code=201)
def new_ticket(body: NewTicket, u=Depends(current)):
    if u["role"] != "customer":
        raise HTTPException(403, "Only customers create enquiries")
    msg = " ".join(body.message.split())
    if len(msg) < 3:
        raise HTTPException(422, "Message too short")
    with engine.begin() as c:
        if c.execute(text("SELECT id FROM tickets WHERE owner=:u AND message=:m AND status NOT IN ('resolved','closed')"),
                     dict(u=u["name"], m=msg)).first():
            raise HTTPException(409, "You already have an open enquiry with this message")
        tid, a = create_ticket(c, u["name"], msg, body.subject.strip(), body.booking_ref.strip())
        for s in c.execute(text("SELECT name FROM users WHERE role='admin'")).scalars():
            notify(c, s, tid, f"New {a['priority']} priority ticket {tid} → {a['queue']}")
        r = c.execute(text("SELECT * FROM tickets WHERE id=:i"), {"i": tid}).mappings().first()
    return row_out(r)


@api.get("/tickets")
def list_tickets(u=Depends(current), status: str | None = None, queue: str | None = None,
                 priority: str | None = None, q: str | None = None, limit: int = Query(500, le=2000)):
    clause, params = visible_clause(u)
    for k, v in (("status", status), ("queue", queue), ("priority", priority)):
        if v:
            clause += f" AND {k}=:{k}"
            params[k] = v
    if q:
        clause += " AND (LOWER(message) LIKE :q OR LOWER(id) LIKE :q OR LOWER(subject) LIKE :q)"
        params["q"] = f"%{q.lower()}%"
    with engine.connect() as c:
        rows = c.execute(text(f"SELECT * FROM tickets{clause} ORDER BY created DESC LIMIT {int(limit)}"), params).mappings()
        return [row_out(r) for r in rows]


@api.get("/tickets/{tid}")
def get_ticket(tid: str, u=Depends(current)):
    with engine.connect() as c:
        r = row_out(fetch(c, tid, u))
        sql = "SELECT * FROM messages WHERE ticket=:t" + (" AND private=0" if u["role"] == "customer" else "") + " ORDER BY created"
        r["messages"] = [dict(m) for m in c.execute(text(sql), {"t": tid}).mappings()]
        if u["role"] != "customer":
            r["audit"] = [dict(a) for a in c.execute(text("SELECT * FROM audit WHERE ticket=:t ORDER BY created"), {"t": tid}).mappings()]
            r["kb"] = [dict(k) for k in c.execute(text("SELECT * FROM kb WHERE intent=:i"), {"i": r["intent"]}).mappings()]
            owner = c.execute(text("SELECT display FROM users WHERE name=:n"), {"n": r["owner"]}).scalar() or r["owner"]
            r["suggested_reply"] = REPLY_TEMPLATES[r["intent"]].format(name=owner.split()[0])
    return r


@api.patch("/tickets/{tid}")
def update_ticket(tid: str, body: Update, u=Depends(staff)):
    with engine.begin() as c:
        r = fetch(c, tid, u)
        changes, sets = [], {}
        if body.status and body.status != r["status"]:
            if body.status not in TRANSITIONS.get(r["status"], []):
                raise HTTPException(409, f"Cannot move from {r['status']} to {body.status}")
            if body.status == "assigned" and not (body.assignee or r["assignee"]):
                if u["role"] == "agent":
                    body.assignee = u["name"]
                else:
                    raise HTTPException(422, "Choose an agent before assigning")
            sets["status"] = body.status
            if body.status == "resolved":
                sets["resolved"] = iso(now())
        if body.assignee is not None and body.assignee != (r["assignee"] or ""):
            if u["role"] == "agent" and body.assignee not in ("", u["name"]):
                raise HTTPException(403, "Agents can only assign tickets to themselves")
            if body.assignee and not c.execute(text("SELECT name FROM users WHERE role='agent' AND name=:n"), {"n": body.assignee}).first():
                raise HTTPException(422, "Unknown agent")
            sets["assignee"] = body.assignee or None
            if body.assignee:
                notify(c, body.assignee, tid, f"{tid} was assigned to you")
            if r["status"] == "open" and body.assignee and "status" not in sets:
                sets["status"] = "assigned"
        if body.intent:
            if body.intent not in LABELS:
                raise HTTPException(422, "Unknown intent")
            if body.intent != r["intent"]:
                sets["intent"] = body.intent
                changes.append(f"intent corrected {r['intent']} → {body.intent} (AI said {r['predicted_intent']})")
            elif r["queue"] == MANUAL:
                changes.append(f"intent confirmed by reviewer: {body.intent}")
            if not body.queue and (body.intent != r["intent"] or r["queue"] == MANUAL):
                body.queue = QUEUES[body.intent]
        if body.queue and body.queue != r["queue"]:
            if body.queue not in ALL_QUEUES:
                raise HTTPException(422, "Unknown queue")
            sets["queue"] = body.queue
        if body.priority and body.priority != r["priority"]:
            if body.priority not in SLA_HOURS:
                raise HTTPException(422, "Unknown priority")
            sets["priority"] = body.priority
            sets["due"] = iso(datetime.fromisoformat(r["created"]) + timedelta(hours=SLA_HOURS[body.priority]))
        if not sets:
            return row_out(r)
        sets["updated"] = iso(now())
        c.execute(text("UPDATE tickets SET " + ", ".join(f"{k}=:{k}" for k in sets) + " WHERE id=:id"), {**sets, "id": tid})
        changes += [f"{k}: {r[k] or '—'} → {v or '—'}" for k, v in sets.items() if k in ("status", "queue", "priority", "assignee")]
        log(c, tid, u["name"], "; ".join(changes))
        if "status" in sets:
            notify(c, r["owner"], tid, f"Your enquiry {tid} is now {sets['status']}")
        r2 = c.execute(text("SELECT * FROM tickets WHERE id=:i"), {"i": tid}).mappings().first()
    return row_out(r2)


@api.post("/tickets/{tid}/messages", status_code=201)
def add_message(tid: str, body: Msg, u=Depends(current)):
    if u["role"] == "customer" and body.private:
        raise HTTPException(403, "Customers cannot add private notes")
    with engine.begin() as c:
        r = fetch(c, tid, u)
        if r["status"] == "closed":
            raise HTTPException(409, "Ticket is closed")
        c.execute(text("INSERT INTO messages VALUES (:i,:t,:a,:p,:b,:c)"),
                  dict(i=secrets.token_hex(10), t=tid, a=u["name"], p=int(body.private), b=body.body.strip(), c=iso(now())))
        log(c, tid, u["name"], "private note added" if body.private else "public reply sent")
        if u["role"] == "customer":
            notify(c, r["assignee"], tid, f"Customer replied on {tid}")
            if r["status"] == "resolved":
                c.execute(text("UPDATE tickets SET status='open', updated=:n WHERE id=:i"), dict(n=iso(now()), i=tid))
                log(c, tid, u["name"], "status: resolved → open (customer replied)")
        elif not body.private:
            notify(c, r["owner"], tid, f"New reply from TravelDesk on {tid}")
        c.execute(text("UPDATE tickets SET updated=:n WHERE id=:i"), dict(n=iso(now()), i=tid))
    return {"ok": True}


@api.post("/tickets/{tid}/rating")
def rate(tid: str, body: Rating, u=Depends(current)):
    with engine.begin() as c:
        r = fetch(c, tid, u)
        if u["role"] != "customer" or r["status"] not in ("resolved", "closed"):
            raise HTTPException(409, "Only the customer can rate a resolved enquiry")
        c.execute(text("UPDATE tickets SET csat=:s, csat_comment=:c WHERE id=:i"), dict(s=body.score, c=body.comment, i=tid))
        log(c, tid, u["name"], f"customer rating {body.score}/5")
    return {"ok": True}


# ------------------------------------------------------------------ AI
class Predict(BaseModel):
    text: str = Field(min_length=1, max_length=2000)


class Batch(BaseModel):
    texts: list[str] = Field(min_length=1, max_length=500)


@api.post("/ai/predict")
def predict(body: Predict, u=Depends(current)):
    return MODEL.analyse(body.text)


@api.post("/ai/batch")
def batch(body: Batch, u=Depends(staff)):
    out = []
    for t in body.texts:
        a = MODEL.analyse(t[:2000])
        out.append({"text": t, **{k: a[k] for k in ("intent", "confidence", "queue", "priority", "manual_reasons")}})
    return {"results": out, "summary": dict(Counter(r["queue"] for r in out))}


@api.get("/ai/model")
def model_info(u=Depends(current)):
    return {"version": MODEL_JSON["version"], "threshold": MODEL_JSON["threshold"], "labels": MODEL_JSON["labels"],
            "queues": QUEUES, "concepts": MODEL_JSON["concepts"], "metrics": MODEL_JSON["metrics"],
            "features": {"word": len(MODEL_JSON["word"]["vocab"]), "char": len(MODEL_JSON["char"]["vocab"]), "concepts": len(MODEL_JSON["concepts"])}}


# ------------------------------------------------------------------ analytics
@api.get("/analytics")
def analytics(u=Depends(staff)):
    clause, params = visible_clause(u) if u["role"] != "admin" else (" WHERE 1=1", {})
    with engine.connect() as c:
        rows = [row_out(r) for r in c.execute(text("SELECT * FROM tickets" + clause), params).mappings()]
        agents = [dict(a) for a in c.execute(text("SELECT name, display FROM users WHERE role='agent'")).mappings()]
    return summarise(rows, agents)


def summarise(rows, agents):
    n = len(rows) or 1
    today = now().date()
    days = [(today - timedelta(days=i)).isoformat() for i in range(13, -1, -1)]
    vol = Counter(r["created"][:10] for r in rows)
    res = [r for r in rows if r["resolved"]]
    hrs = [(datetime.fromisoformat(r["resolved"]) - datetime.fromisoformat(r["created"])).total_seconds() / 3600 for r in res]
    rated = [r["csat"] for r in rows if r["csat"]]
    corrected = [r for r in rows if r["intent"] != r["predicted_intent"]]
    reviewed = [r for r in rows if r["status"] in ("resolved", "closed") or r["intent"] != r["predicted_intent"]]
    return {
        "total": len(rows),
        "by_status": dict(Counter(r["status"] for r in rows)),
        "by_queue": dict(Counter(r["queue"] for r in rows)),
        "by_intent": dict(Counter(r["intent"] for r in rows)),
        "by_priority": dict(Counter(r["priority"] for r in rows)),
        "by_channel": dict(Counter(r["channel"] for r in rows)),
        "daily": [{"date": d, "count": vol.get(d, 0)} for d in days],
        "avg_confidence": round(sum(r["confidence"] for r in rows) / n, 4),
        "manual_rate": round(sum(1 for r in rows if r["queue"] == MANUAL) / n, 4),
        "sla_breached": sum(1 for r in rows if r["sla_breached"]),
        "avg_resolution_hours": round(sum(hrs) / len(hrs), 1) if hrs else None,
        "csat_avg": round(sum(rated) / len(rated), 2) if rated else None,
        "csat_count": len(rated),
        "ai_agreement": round(1 - len(corrected) / len(reviewed), 4) if reviewed else None,
        "corrections": [{"id": r["id"], "from": r["predicted_intent"], "to": r["intent"]} for r in corrected][:20],
        "workload": [{"agent": a["display"], "name": a["name"],
                      "open": sum(1 for r in rows if r["assignee"] == a["name"] and r["status"] in ("assigned", "pending")),
                      "resolved": sum(1 for r in rows if r["assignee"] == a["name"] and r["status"] in ("resolved", "closed"))}
                     for a in agents],
    }


# ------------------------------------------------------------------ KB, notifications, export, seed
class Article(BaseModel):
    intent: str
    title: str = Field(min_length=3, max_length=200)
    body: str = Field(min_length=3, max_length=4000)


@api.get("/kb")
def kb(intent: str | None = None, u=Depends(current)):
    with engine.connect() as c:
        sql, p = ("SELECT * FROM kb WHERE intent=:i", {"i": intent}) if intent else ("SELECT * FROM kb ORDER BY intent", {})
        return [dict(x) for x in c.execute(text(sql), p).mappings()]


@api.post("/kb", status_code=201)
def kb_add(body: Article, u=Depends(admin)):
    if body.intent not in LABELS:
        raise HTTPException(422, "Unknown intent")
    with engine.begin() as c:
        c.execute(text("INSERT INTO kb VALUES (:i,:k,:t,:b)"), dict(i=secrets.token_hex(6), k=body.intent, t=body.title, b=body.body))
    return {"ok": True}


@api.delete("/kb/{kid}")
def kb_del(kid: str, u=Depends(admin)):
    with engine.begin() as c:
        c.execute(text("DELETE FROM kb WHERE id=:i"), {"i": kid})
    return {"ok": True}


@api.get("/notifications")
def notifications(u=Depends(current)):
    with engine.connect() as c:
        return [dict(x) for x in c.execute(text("SELECT * FROM notifications WHERE username=:u ORDER BY created DESC LIMIT 50"), {"u": u["name"]}).mappings()]


@api.post("/notifications/read")
def notifications_read(u=Depends(current)):
    with engine.begin() as c:
        c.execute(text("UPDATE notifications SET seen=1 WHERE username=:u"), {"u": u["name"]})
    return {"ok": True}


@api.get("/export/tickets.csv")
def export_csv(u=Depends(admin)):
    with engine.connect() as c:
        rows = [dict(r) for r in c.execute(text("SELECT * FROM tickets ORDER BY created")).mappings()]
    buf = io.StringIO()
    cols = [k for k in (rows[0] if rows else {"id": 1}) if k != "analysis"]
    w = csv.DictWriter(buf, fieldnames=cols, extrasaction="ignore")
    w.writeheader()
    w.writerows(rows)
    return Response(buf.getvalue(), media_type="text/csv",
                    headers={"Content-Disposition": "attachment; filename=traveldesk-tickets.csv"})


@api.get("/export/audit.json")
def export_audit(u=Depends(admin)):
    with engine.connect() as c:
        return [dict(r) for r in c.execute(text("SELECT * FROM audit ORDER BY created")).mappings()]


SAMPLE = [
    "My flight to Dubai was delayed by 5 hours, what are my options?", "I need to change my return date to the 20th",
    "Please cancel my hotel booking for next week", "When will I receive my refund for the cancelled trip?",
    "My suitcase did not arrive in London", "Do I need a transit visa for Doha?", "What are your office hours on Saturday?",
    "I want to book two tickets to Singapore in March", "I missed my connection in Frankfurt and I am stuck",
    "Can I bring an extra bag of 23kg?", "Please correct the spelling of my surname on the ticket",
    "Is my passport valid enough for Thailand?", "Cancel my booking and also tell me about baggage fees",
    "How much is a business class fare to New York?", "I was charged twice, please refund", "hello is anyone there",
]


@api.post("/admin/seed-demo")
def seed(u=Depends(admin), count: int = Query(40, ge=1, le=300)):
    rng = random.Random()
    made = 0
    with engine.begin() as c:
        for i in range(count):
            r = rng.random()
            # resolved tickets spread over 14 days; still-open ones are recent (realistic SLA mix)
            created = now() - (timedelta(days=rng.randint(0, 13), hours=rng.randint(0, 20)) if r > 0.5
                               else timedelta(hours=rng.uniform(0.2, 30)))
            tid, a = create_ticket(c, rng.choice(["customer", "customer2"]), rng.choice(SAMPLE),
                                   channel=rng.choice(["web", "web", "email", "whatsapp"]), created=created)
            agent = rng.choice(["agent", "agent2"])
            if r > 0.25:
                c.execute(text("UPDATE tickets SET status='assigned', assignee=:a WHERE id=:i"), dict(a=agent, i=tid))
            if r > 0.5:
                res = created + timedelta(hours=rng.uniform(0.5, 30))
                c.execute(text("UPDATE tickets SET status='resolved', resolved=:r, csat=:s WHERE id=:i"),
                          dict(r=iso(min(res, now())), s=rng.choice([None, 3, 4, 4, 5, 5]), i=tid))
            made += 1
    return {"created": made}


@api.get("/health")
def health():
    with engine.connect() as c:
        c.execute(text("SELECT 1"))
    return {"status": "ok", "model": MODEL_JSON["version"], "db": DB_URL.split(":")[0]}


app.include_router(api)

DIST = ROOT.parent / "frontend/dist"
if DIST.exists():
    app.mount("/assets", StaticFiles(directory=DIST / "assets"), name="assets")

    @app.get("/{path:path}", include_in_schema=False)
    def spa(path: str):
        f = DIST / path
        return FileResponse(f if path and f.is_file() else DIST / "index.html")
