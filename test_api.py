import os
import sys
import tempfile
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
os.environ["DATABASE_URL"] = "sqlite:///" + tempfile.mktemp(suffix=".db")

from fastapi.testclient import TestClient  # noqa: E402

from app import app  # noqa: E402

c = TestClient(app)


def auth(n, pw="DemoOnly123!"):
    r = c.post("/api/auth/login", json={"name": n, "password": pw})
    assert r.status_code == 200, r.text
    return {"Authorization": "Bearer " + r.json()["token"]}


def test_auth_required_and_me():
    assert c.get("/api/tickets").status_code == 401
    h = auth("admin")
    assert c.get("/api/auth/me", headers=h).json()["role"] == "admin"
    c.post("/api/auth/logout", headers=h)
    assert c.get("/api/auth/me", headers=h).status_code == 401


def test_full_lifecycle_and_isolation():
    a, b, g, g2, d = map(auth, ["customer", "customer2", "agent", "agent2", "admin"])
    r = c.post("/api/tickets", headers=a, json={"message": "I need to request a refund for my cancelled trip", "booking_ref": "AB12"})
    assert r.status_code == 201
    t = r.json()
    assert t["intent"] == "refund" and t["queue"] == "Finance" and t["status"] == "open"
    p = "/api/tickets/" + t["id"]
    assert c.get(p, headers=b).status_code == 404                      # other customer
    assert c.patch(p, headers=a, json={"status": "assigned"}).status_code == 403
    assert c.post("/api/tickets", headers=a, json={"message": "I need to request a refund for my cancelled trip"}).status_code == 409
    assert c.patch(p, headers=d, json={"status": "pending"}).status_code == 409   # invalid transition
    assert c.patch(p, headers=d, json={"assignee": "agent"}).json()["status"] == "assigned"
    assert c.get(p, headers=g2).status_code == 404                     # other agent
    assert c.patch(p, headers=g, json={"assignee": "agent2"}).status_code == 403
    assert c.post(p + "/messages", headers=g, json={"body": "Checking with finance", "private": True}).status_code == 201
    assert c.post(p + "/messages", headers=g, json={"body": "Your refund is being processed"}).status_code == 201
    cust_view = c.get(p, headers=a).json()
    assert [m["body"] for m in cust_view["messages"]] == ["Your refund is being processed"]
    assert "audit" not in cust_view
    assert c.post(p + "/messages", headers=a, json={"body": "x", "private": True}).status_code == 403
    assert c.post(p + "/rating", headers=a, json={"score": 5}).status_code == 409   # not resolved yet
    assert c.patch(p, headers=g, json={"status": "pending"}).status_code == 200
    assert c.patch(p, headers=g, json={"status": "resolved"}).json()["resolved"]
    assert c.post(p + "/rating", headers=a, json={"score": 5, "comment": "Great"}).status_code == 200
    staff_view = c.get(p, headers=d).json()
    assert len(staff_view["messages"]) == 2 and len(staff_view["audit"]) >= 6
    assert staff_view["suggested_reply"].startswith("Hello Aisha")
    assert any("assigned to you" in n["body"] for n in c.get("/api/notifications", headers=g).json())


def test_manual_review_and_correction():
    a, d = auth("customer"), auth("admin")
    r = c.post("/api/tickets", headers=a, json={"message": "Cancel my booking and also tell me the baggage allowance"}).json()
    assert r["queue"] == "Manual Review"
    assert any("multi-intent" in x for x in r["analysis"]["manual_reasons"])
    target = "baggage" if r["predicted_intent"] != "baggage" else "cancellation"
    u = c.patch("/api/tickets/" + r["id"], headers=d, json={"intent": target}).json()
    assert u["intent"] == target and u["queue"] != "Manual Review" and u["predicted_intent"] != target
    an = c.get("/api/analytics", headers=d).json()
    assert an["corrections"] and an["total"] >= 2


def test_disruption_is_high_priority_with_short_sla():
    a = auth("customer")
    r = c.post("/api/tickets", headers=a, json={"message": "My flight was delayed and I am stranded at the airport"}).json()
    assert r["intent"] == "disruption" and r["priority"] == "high"


def test_ai_endpoints_and_validation():
    a, g, d = auth("customer"), auth("agent"), auth("admin")
    p = c.post("/api/ai/predict", headers=a, json={"text": "Do I need a visa for Japan?"}).json()
    assert p["intent"] == "documents" and p["top_features"]
    assert c.post("/api/ai/batch", headers=a, json={"texts": ["hi"]}).status_code == 403
    b = c.post("/api/ai/batch", headers=g, json={"texts": ["lost my luggage", "cancel my trip"]}).json()
    assert [x["intent"] for x in b["results"]] == ["baggage", "cancellation"]
    assert c.get("/api/ai/model", headers=a).json()["threshold"] > 0
    assert c.post("/api/tickets", headers=a, json={"message": "x"}).status_code == 422
    assert c.post("/api/kb", headers=g, json={"intent": "general", "title": "abc", "body": "abc"}).status_code == 403
    assert c.post("/api/kb", headers=d, json={"intent": "general", "title": "Parking", "body": "Free parking"}).status_code == 201
    assert c.post("/api/admin/seed-demo?count=10", headers=d).json()["created"] == 10
    assert c.get("/api/export/tickets.csv", headers=d).text.startswith("id,")
    assert c.get("/api/export/tickets.csv", headers=g).status_code == 403


def test_login_rate_limit():
    for _ in range(5):
        assert c.post("/api/auth/login", json={"name": "customer2", "password": "bad"}).status_code == 401
    assert c.post("/api/auth/login", json={"name": "customer2", "password": "bad"}).status_code == 429
