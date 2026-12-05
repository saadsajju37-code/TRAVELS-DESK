"""Builds dataset v2, runs all experiments, writes evidence and exports the model.

Usage:  python train.py
Outputs:
  data/dataset_v2.csv                 synthetic grouped-phrase dataset (v2)
  models/model.joblib                 deployed hybrid model (+ threshold)
  models/model.json                   browser export (identical arithmetic)
  ../frontend/src/model.json          copy used by the web app
  evidence/metrics.json               every number quoted in the report
  evidence/*.png                      figures
  evidence/REPORT.md                  auto-generated results report
"""
from __future__ import annotations

import csv
import json
import random
import shutil
import statistics as st
import time
from pathlib import Path

import joblib
import matplotlib
import numpy as np

matplotlib.use("Agg")
import matplotlib.pyplot as plt
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import (ConfusionMatrixDisplay, accuracy_score, classification_report,
                             f1_score)
from sklearn.model_selection import GroupKFold
from sklearn.pipeline import make_pipeline

from ml.engine import LABELS, QUEUES, HybridIntentModel, urgency_hits

ROOT = Path(__file__).parent
EVID = ROOT / "evidence"
SEED = 42

# --------------------------------------------------------------------------
# 1. Dataset v2  (12 phrase groups per intent: 8 train / 2 validation / 2 test)
#    The v1 test phrase of every intent is kept in the v2 TEST groups and the
#    v1 validation phrase in the v2 VALIDATION groups, so the v1 test set can
#    be used as an unseen benchmark for v2 models without leakage.
# --------------------------------------------------------------------------
PHRASES = {
    "booking": ("req", [
        "book a flight", "reserve a seat", "find airfare", "buy a plane ticket",
        "get a quote for return flights", "hold a seat on the morning flight",
        "compare fares to Dubai", "book tickets for two adults",
        "purchase a ticket", "check prices for a one way trip",
        "check flight availability", "see which seats are available"]),
    "amendment": ("req", [
        "change my travel date", "reschedule my flight", "modify the itinerary",
        "rebook onto a later flight", "update the passenger name", "switch to an earlier departure",
        "amend my return date", "postpone my trip by two days",
        "move my departure", "alter my booking dates",
        "correct my reservation", "fix the spelling of my name on the ticket"]),
    "cancellation": ("req", [
        "cancel my reservation", "withdraw my booking", "call off my trip",
        "scrap my hotel and flight package", "void my ticket", "drop the return leg",
        "cancel the whole trip", "abort my reservation",
        "cancel the flight ticket", "remove my booking as I am no longer travelling",
        "terminate my itinerary", "cancel my booking because plans changed"]),
    "refund": ("req", [
        "request a refund", "get my money back", "check reimbursement",
        "claim compensation for my ticket", "recover the amount I paid",
        "ask why I was charged twice", "get a credit note for my unused ticket",
        "chase my pending refund",
        "return my payment", "receive a voucher instead of cash",
        "track my refund", "find out when the refund will arrive"]),
    "baggage": ("req", [
        "locate my lost luggage", "check baggage allowance", "report a missing suitcase",
        "buy extra baggage", "find out the hand luggage size", "report a damaged bag",
        "pay for overweight luggage", "ask about carrying sports equipment",
        "add checked bags", "check the excess baggage fee",
        "ask about luggage fees", "trace my delayed suitcase"]),
    "documents": ("req", [
        "check visa requirements", "verify passport validity", "ask about entry documents",
        "apply for an e-visa", "renew my passport before travel",
        "check vaccination certificates for entry", "confirm if I need an ESTA",
        "check the residence permit rules",
        "arrange travel paperwork", "check documents needed for children",
        "check transit visa", "ask if my passport is valid for six months"]),
    "disruption": ("stmt", [
        "my flight was delayed", "I missed my connection", "my flight was diverted",
        "I am stranded at the airport", "the airline cancelled my flight",
        "my flight was overbooked and I was bumped", "our departure is grounded due to a strike",
        "the storm delayed our flight",
        "the airline cancelled the departure", "we are stuck after a late arrival",
        "I am stranded after a delay", "my connecting flight left without me"]),
    "general": ("req", [
        "check office hours", "find your contact number", "ask about agency services",
        "get your office address", "speak to a travel consultant", "find your email address",
        "check if you are open on Sunday", "ask about group tour packages",
        "find your branch", "contact your WhatsApp support",
        "check support opening hours", "know where your nearest office is located"]),
}
SPLIT_OF_INDEX = ["train"] * 8 + ["validation"] * 2 + ["test"] * 2
REQ_OPENERS = ["Could you help me", "I need to", "Please help me", "I would like to", "Can I",
               "Is it possible to", "I want to", "Hi, can you"]
STMT_OPENERS = ["", "Hi, ", "Hello, ", "Help, "]
STMT_TAILS = [", what should I do", ", can you help", ", what are my options", ", please advise"]
CONTEXTS = ["for tomorrow", "for next week", "for my upcoming trip", "for a family holiday",
            "for a business trip", "before departure", "for a weekend journey",
            "for an international journey", "for a domestic journey", "for the return journey"]
ENDINGS = ["", " please", " urgently"]
PER_PHRASE = 24


def build_v2() -> list[dict]:
    rng = random.Random(SEED)
    rows = []
    for intent, (kind, phrases) in PHRASES.items():
        for gi, phrase in enumerate(phrases):
            combos = set()
            while len(combos) < PER_PHRASE:
                if kind == "req":
                    combos.add((rng.randrange(len(REQ_OPENERS)), rng.randrange(len(CONTEXTS)),
                                rng.randrange(len(ENDINGS))))
                else:
                    combos.add((rng.randrange(len(STMT_OPENERS)), rng.randrange(len(STMT_TAILS)),
                                rng.randrange(len(ENDINGS))))
            for a, b, c in sorted(combos):
                end = ENDINGS[c]
                if kind == "req":
                    text = f"{REQ_OPENERS[a]} {phrase} {CONTEXTS[b]}{end}"
                else:
                    lead = STMT_OPENERS[a]
                    body = phrase if lead else phrase[0].upper() + phrase[1:]
                    text = f"{lead}{body}{STMT_TAILS[b]}{end}"
                if REQ_OPENERS[a] in ("Can I", "Hi, can you", "Is it possible to") and kind == "req" or kind == "stmt":
                    text += "?"
                pr = "high" if intent == "disruption" or end == " urgently" else "normal"
                rows.append(dict(text=text, intent=intent, queue=QUEUES[intent], priority=pr,
                                 group=f"{intent}-{gi}", split=SPLIT_OF_INDEX[gi]))
    return rows


def read_csv(p):
    with open(p, newline="", encoding="utf-8") as f:
        return list(csv.DictReader(f))


def xy(rows, split=None):
    r = [x for x in rows if split is None or x["split"] == split]
    return [x["text"] for x in r], [x["intent"] for x in r]


def scores(y, p):
    return {"accuracy": round(accuracy_score(y, p), 4),
            "macro_f1": round(f1_score(y, p, average="macro", zero_division=0), 4)}


def baseline():
    return make_pipeline(TfidfVectorizer(ngram_range=(1, 2)),
                         LogisticRegression(max_iter=1000, random_state=SEED))


CONFIGS = {
    "word_only": dict(use_word=True, use_char=False, use_concepts=False),
    "word_char": dict(use_word=True, use_char=True, use_concepts=False),
    "hybrid": dict(use_word=True, use_char=True, use_concepts=True),
}


class _Fixed:
    """Wraps pre-computed probabilities so choose_threshold can reuse them."""
    def __init__(self, probs, classes):
        self.p, self.classes_ = probs, classes

    def predict_proba(self, _):
        return self.p


def choose_threshold(model, vx, vy):
    probs = model.predict_proba(vx)
    pred = np.array(model.classes_)[probs.argmax(1)]
    vy = np.array(vy)
    best = None
    curve = []
    for t in np.round(np.arange(0.15, 0.91, 0.05), 2):
        acc = probs.max(1) >= t
        util = int(((pred == vy) & acc).sum()) - 2 * int(((pred != vy) & acc).sum())
        curve.append({"threshold": float(t), "utility": util, "coverage": float(acc.mean())})
        if best is None or util > best[0]:
            best = (util, float(t))
    return best[1], curve


def coverage_curve(model, tx, ty):
    probs = model.predict_proba(tx)
    pred = np.array(model.classes_)[probs.argmax(1)]
    ty = np.array(ty)
    out = []
    for t in np.round(np.arange(0.15, 0.91, 0.05), 2):
        acc = probs.max(1) >= t
        out.append({"threshold": float(t), "coverage": float(acc.mean()),
                    "auto_accuracy": float((pred[acc] == ty[acc]).mean()) if acc.any() else None})
    return out


def run():
    EVID.mkdir(exist_ok=True)
    (ROOT / "models").mkdir(exist_ok=True)
    v2 = build_v2()
    with open(ROOT / "data/dataset_v2.csv", "w", newline="", encoding="utf-8") as f:
        w = csv.DictWriter(f, fieldnames=list(v2[0]))
        w.writeheader()
        w.writerows(v2)
    v1 = read_csv(ROOT / "data/dataset_v1.csv")
    ch = read_csv(ROOT / "data/challenge.csv")
    cx, cy = xy(ch)
    v1x, v1y = xy(v1, "train")
    v1tx, v1ty = xy(v1, "test")
    trx, try_ = xy(v2, "train")
    vax, vay = xy(v2, "validation")
    tex, tey = xy(v2, "test")

    # leakage check: no v1 test phrase text appears in v2 train/validation
    v1_test_texts = set(v1tx)
    leak = len(v1_test_texts & set(trx + vax))
    v2_groups = {s: sorted({r["group"] for r in v2 if r["split"] == s}) for s in ("train", "validation", "test")}

    results = {"comparison": {}}
    # A. original baseline reproduced
    b = baseline().fit(v1x, v1y)
    results["comparison"]["baseline_v1 (word 1-2g, v1 data)"] = {
        "v1_test": scores(v1ty, b.predict(v1tx)),
        "challenge": scores(cy, b.predict(cx)),
    }
    # B. v2 configurations
    models = {}
    for name, cfg in CONFIGS.items():
        m = HybridIntentModel(**cfg).fit(trx, try_)
        models[name] = m
        results["comparison"][f"{name} (v2 data)"] = {
            "v2_test": scores(tey, m.predict(tex)),
            "v1_test": scores(v1ty, m.predict(v1tx)),
            "challenge": scores(cy, m.predict(cx)),
        }
    # C. grouped 6-fold cross-validation over all 96 v2 phrase groups
    allx, ally = xy(v2)
    groups = [r["group"] for r in v2]
    cv = {}
    for name, cfg in CONFIGS.items():
        accs, f1s = [], []
        for tr, te in GroupKFold(n_splits=6).split(allx, ally, groups):
            m = HybridIntentModel(**cfg).fit([allx[i] for i in tr], [ally[i] for i in tr])
            p = m.predict([allx[i] for i in te])
            yt = [ally[i] for i in te]
            accs.append(accuracy_score(yt, p))
            f1s.append(f1_score(yt, p, average="macro", zero_division=0))
        cv[name] = {"accuracy_mean": round(st.mean(accs), 4), "accuracy_sd": round(st.stdev(accs), 4),
                    "macro_f1_mean": round(st.mean(f1s), 4), "macro_f1_sd": round(st.stdev(f1s), 4),
                    "fold_accuracy": [round(a, 4) for a in accs]}
    results["grouped_cv_6fold"] = cv

    # D. final model: hybrid trained on v2 train, threshold from v2 validation
    final = models["hybrid"]
    # Validation groups are classified perfectly, which would push the threshold to
    # its minimum. Instead the threshold is chosen on OUT-OF-FOLD probabilities from a
    # grouped 6-fold CV over the train+validation groups only (test groups untouched).
    dev = [r for r in v2 if r["split"] != "test"]
    dx, dy, dg = [r["text"] for r in dev], [r["intent"] for r in dev], [r["group"] for r in dev]
    oof = np.zeros((len(dx), len(LABELS)))
    for tr, te in GroupKFold(n_splits=6).split(dx, dy, dg):
        m = HybridIntentModel(**CONFIGS["hybrid"]).fit([dx[i] for i in tr], [dy[i] for i in tr])
        oof[te] = m.predict_proba([dx[i] for i in te])
    final.threshold, util_curve = choose_threshold(_Fixed(oof, final.classes_), None, dy)
    results["threshold"] = final.threshold
    results["threshold_utility_curve_oof"] = util_curve
    results["coverage_curve_test"] = coverage_curve(final, tex, tey)

    t_probs = final.predict_proba(tex)
    t_pred = np.array(final.classes_)[t_probs.argmax(1)]
    acc_mask = t_probs.max(1) >= final.threshold
    results["final_test"] = {
        "report": classification_report(tey, t_pred, output_dict=True, zero_division=0),
        "coverage": round(float(acc_mask.mean()), 4),
        "automatic_accuracy": round(float((t_pred[acc_mask] == np.array(tey)[acc_mask]).mean()), 4),
        "automatic_correct_fraction": round(float(((t_pred == np.array(tey)) & acc_mask).mean()), 4),
    }
    c_pred = final.predict(cx)
    results["final_challenge"] = {
        "report": classification_report(cy, c_pred, output_dict=True, zero_division=0),
        "errors": [{"text": t, "true": a, "pred": str(p)} for t, a, p in zip(cx, cy, c_pred) if a != p],
    }
    # routing behaviour on the challenge set (includes manual-review gate)
    routed = [final.analyse(t) for t in cx]
    manual = [r for r in routed if r["queue"] == "Manual Review"]
    auto_ok = sum(1 for r, y in zip(routed, cy) if r["queue"] != "Manual Review" and r["intent"] == y)
    results["final_challenge"]["routing"] = {
        "manual_review_rate": round(len(manual) / len(cx), 4),
        "auto_routed_correct_rate": round(auto_ok / len(cx), 4),
        "auto_routed_wrong_rate": round((len(cx) - len(manual) - auto_ok) / len(cx), 4),
    }
    # E. priority rule agreement against generated labels (v2 test)
    test_rows = [r for r in v2 if r["split"] == "test"]
    pr_pred = ["high" if (r["intent"] == "disruption" or urgency_hits(r["text"])) else "normal" for r in test_rows]
    results["priority_rule_test_agreement"] = round(
        float(np.mean([a == b for a, b in zip(pr_pred, [r["priority"] for r in test_rows])])), 4)
    # F. latency
    t0 = time.perf_counter()
    for _ in range(5):
        final.predict(tex)
    results["latency_ms_per_message"] = round((time.perf_counter() - t0) * 1000 / (5 * len(tex)), 4)
    t0 = time.perf_counter()
    for t in tex[:100]:
        final.analyse(t)
    results["latency_ms_single_analyse"] = round((time.perf_counter() - t0) * 1000 / 100, 3)
    results["data"] = {
        "v1_rows": len(v1), "v2_rows": len(v2), "challenge_rows": len(ch),
        "v2_split_counts": {s: len(xy(v2, s)[0]) for s in ("train", "validation", "test")},
        "v2_groups": v2_groups, "v1_test_leakage_rows": leak,
        "features": {"word": len(final.word.vocabulary_), "char": len(final.char.vocabulary_),
                     "concepts": 8},
    }
    (EVID / "metrics.json").write_text(json.dumps(results, indent=2))

    # ---------------- figures ----------------
    figures(results, final, tex, tey, cx, cy, cv)

    # ---------------- export ----------------
    summary = {
        "v2_test_accuracy": results["comparison"]["hybrid (v2 data)"]["v2_test"]["accuracy"],
        "v2_test_macro_f1": results["comparison"]["hybrid (v2 data)"]["v2_test"]["macro_f1"],
        "v1_test_accuracy": results["comparison"]["hybrid (v2 data)"]["v1_test"]["accuracy"],
        "challenge_accuracy": results["comparison"]["hybrid (v2 data)"]["challenge"]["accuracy"],
        "challenge_macro_f1": results["comparison"]["hybrid (v2 data)"]["challenge"]["macro_f1"],
        "baseline_v1_test_accuracy": results["comparison"]["baseline_v1 (word 1-2g, v1 data)"]["v1_test"]["accuracy"],
        "baseline_challenge_accuracy": results["comparison"]["baseline_v1 (word 1-2g, v1 data)"]["challenge"]["accuracy"],
        "cv_accuracy_mean": cv["hybrid"]["accuracy_mean"], "cv_accuracy_sd": cv["hybrid"]["accuracy_sd"],
        "coverage": results["final_test"]["coverage"],
        "automatic_accuracy": results["final_test"]["automatic_accuracy"],
        "challenge_manual_rate": results["final_challenge"]["routing"]["manual_review_rate"],
        "latency_ms": results["latency_ms_single_analyse"],
        "comparison": {k: v for k, v in results["comparison"].items()},
        "per_class_challenge": {k: round(results["final_challenge"]["report"][k]["f1-score"], 3) for k in LABELS},
        "per_class_test": {k: round(results["final_test"]["report"][k]["f1-score"], 3) for k in LABELS},
        "confusion_challenge": confusion(cy, c_pred, final.classes_),
        "confusion_test": confusion(tey, t_pred, final.classes_),
        "coverage_curve": results["coverage_curve_test"],
        "cv": cv,
        "trained_at": time.strftime("%Y-%m-%d %H:%M"),
    }
    joblib.dump(final, ROOT / "models/model.joblib")
    exp = final.export(summary)
    (ROOT / "models/model.json").write_text(json.dumps(exp, separators=(",", ":")))
    fe = ROOT.parent / "frontend/src"
    if fe.exists():
        shutil.copy(ROOT / "models/model.json", fe / "model.json")
    write_report(results)
    print(json.dumps({k: results[k] for k in ("comparison", "grouped_cv_6fold", "threshold")}, indent=1))
    print("final test coverage", results["final_test"]["coverage"], "auto acc", results["final_test"]["automatic_accuracy"])
    print("challenge routing", results["final_challenge"]["routing"])
    print("challenge errors", *results["final_challenge"]["errors"], sep="\n ")


def confusion(y, p, labels):
    idx = {l: i for i, l in enumerate(labels)}
    m = [[0] * len(labels) for _ in labels]
    for a, b in zip(y, p):
        m[idx[a]][idx[b]] += 1
    return m


PALETTE = {"blue": "#1A73E8", "green": "#1E8E3E", "yellow": "#F9AB00", "red": "#D93025", "grey": "#5F6368"}


def figures(results, final, tex, tey, cx, cy, cv):
    plt.rcParams.update({"font.size": 10, "axes.spines.top": False, "axes.spines.right": False})
    for name, (x, y) in {"confusion_test": (tex, tey), "confusion_challenge": (cx, cy)}.items():
        fig, ax = plt.subplots(figsize=(7, 6))
        ConfusionMatrixDisplay.from_predictions(y, final.predict(x), labels=final.classes_, cmap="Blues",
                                                xticks_rotation=45, ax=ax, colorbar=False)
        ax.set_title("Hybrid v2 – " + ("v2 grouped test set" if name == "confusion_test" else "challenge set (80 hand-written)"))
        fig.tight_layout()
        fig.savefig(EVID / f"{name}.png", dpi=160)
        plt.close(fig)
    # model comparison
    comp = results["comparison"]
    names = list(comp)
    sets = ["v1_test", "v2_test", "challenge"]
    cols = [PALETTE["grey"], PALETTE["blue"], PALETTE["green"]]
    fig, ax = plt.subplots(figsize=(9, 4.5))
    w = 0.26
    for k, (s, c) in enumerate(zip(sets, cols)):
        vals = [comp[n].get(s, {}).get("accuracy", np.nan) for n in names]
        bars = ax.bar(np.arange(len(names)) + (k - 1) * w, vals, w, label=s.replace("_", " "), color=c)
        for bb, v in zip(bars, vals):
            if not np.isnan(v):
                ax.text(bb.get_x() + bb.get_width() / 2, v + 0.01, f"{v:.0%}", ha="center", fontsize=8)
    ax.set_xticks(range(len(names)), [n.replace(" (", "\n(") for n in names], fontsize=8)
    ax.set_ylim(0, 1.1)
    ax.set_ylabel("Accuracy")
    ax.set_title("Model comparison (higher is better)")
    ax.legend(frameon=False, ncol=3, loc="upper left")
    fig.tight_layout()
    fig.savefig(EVID / "model_comparison.png", dpi=160)
    plt.close(fig)
    # coverage curve
    cc = results["coverage_curve_test"]
    fig, ax = plt.subplots(figsize=(7, 4))
    ax.plot([c["threshold"] for c in cc], [c["coverage"] for c in cc], marker="o", color=PALETTE["blue"], label="coverage (auto-routed)")
    ax.plot([c["threshold"] for c in cc], [c["auto_accuracy"] or np.nan for c in cc], marker="s", color=PALETTE["green"], label="accuracy of auto-routed")
    ax.axvline(results["threshold"], ls="--", color=PALETTE["red"], label=f"chosen threshold {results['threshold']:.2f}")
    ax.set_xlabel("Confidence threshold")
    ax.set_ylim(0, 1.05)
    ax.legend(frameon=False)
    ax.set_title("Coverage vs. accuracy trade-off (v2 test)")
    fig.tight_layout()
    fig.savefig(EVID / "threshold_tradeoff.png", dpi=160)
    plt.close(fig)
    # CV box plot
    fig, ax = plt.subplots(figsize=(6, 4))
    ax.boxplot([cv[k]["fold_accuracy"] for k in CONFIGS], tick_labels=list(CONFIGS))
    ax.set_ylabel("Accuracy per fold")
    ax.set_title("Grouped 6-fold cross-validation (96 phrase groups)")
    fig.tight_layout()
    fig.savefig(EVID / "cv_boxplot.png", dpi=160)
    plt.close(fig)
    # per-class F1
    rep_t = results["final_test"]["report"]
    rep_c = results["final_challenge"]["report"]
    fig, ax = plt.subplots(figsize=(9, 4))
    x = np.arange(len(LABELS))
    ax.bar(x - 0.2, [rep_t[l]["f1-score"] for l in LABELS], 0.4, label="v2 test", color=PALETTE["blue"])
    ax.bar(x + 0.2, [rep_c[l]["f1-score"] for l in LABELS], 0.4, label="challenge", color=PALETTE["yellow"])
    ax.set_xticks(x, LABELS, rotation=30)
    ax.set_ylim(0, 1.1)
    ax.set_ylabel("F1")
    ax.legend(frameon=False)
    ax.set_title("Per-class F1 – hybrid v2")
    fig.tight_layout()
    fig.savefig(EVID / "per_class_f1.png", dpi=160)
    plt.close(fig)


def write_report(r):
    comp = r["comparison"]
    lines = ["# TravelDesk AI – experiment report (auto-generated by train.py)", "",
             f"Generated: {time.strftime('%Y-%m-%d %H:%M')}", "",
             "## Data", "",
             f"* v1 dataset (original): {r['data']['v1_rows']} rows, 5 phrase groups per intent (3 train / 1 val / 1 test).",
             f"* v2 dataset (this build): {r['data']['v2_rows']} rows, 12 phrase groups per intent "
             f"(8 train / 2 val / 2 test) – split counts {r['data']['v2_split_counts']}.",
             f"* Challenge set: {r['data']['challenge_rows']} hand-written messages (10 per intent), not template-generated.",
             f"* Leakage check – v1 test sentences found in v2 train/validation: **{r['data']['v1_test_leakage_rows']}**.",
             f"* Deployed feature space: {r['data']['features']}.", "",
             "## Model comparison (accuracy / macro-F1)", "",
             "| Model | v1 test | v2 test | Challenge |", "|---|---|---|---|"]
    for n, v in comp.items():
        cell = lambda s: f"{v[s]['accuracy']:.1%} / {v[s]['macro_f1']:.1%}" if s in v else "–"
        lines.append(f"| {n} | {cell('v1_test')} | {cell('v2_test')} | {cell('challenge')} |")
    lines += ["", "## Grouped 6-fold cross-validation (v2, phrase groups never shared between folds)", "",
              "| Config | Accuracy mean ± sd | Macro-F1 mean ± sd |", "|---|---|---|"]
    for n, v in r["grouped_cv_6fold"].items():
        lines.append(f"| {n} | {v['accuracy_mean']:.1%} ± {v['accuracy_sd']:.1%} | {v['macro_f1_mean']:.1%} ± {v['macro_f1_sd']:.1%} |")
    ft, fc = r["final_test"], r["final_challenge"]
    lines += ["", "## Deployed model (hybrid v2)", "",
              f"* Confidence threshold chosen on out-of-fold grouped-CV probabilities of the train+validation groups (utility = correct − 2×wrong auto-routes): **{r['threshold']:.2f}**",
              f"* v2 test: coverage {ft['coverage']:.1%}, accuracy of auto-routed tickets {ft['automatic_accuracy']:.1%}.",
              f"* Challenge set routing: manual review {fc['routing']['manual_review_rate']:.1%}, "
              f"auto-routed correctly {fc['routing']['auto_routed_correct_rate']:.1%}, "
              f"auto-routed wrongly {fc['routing']['auto_routed_wrong_rate']:.1%}.",
              f"* Priority rule agreement with generated labels (v2 test): {r['priority_rule_test_agreement']:.1%} "
              "(labels were generated with the same cue words, so this only checks implementation, not validity).",
              f"* Latency: {r['latency_ms_per_message']} ms/message batched, {r['latency_ms_single_analyse']} ms single analyse with explanation.",
              "", "### Challenge-set errors", ""]
    lines += [f"* \"{e['text']}\" – true **{e['true']}**, predicted {e['pred']}" for e in fc["errors"]] or ["* none"]
    lines += ["", "## Threats to validity", "",
              "* Both datasets are template-generated; v2 adds paraphrase diversity but is still synthetic.",
              "* The concept lexicon and the challenge set were written by the developer, who had seen the vocabulary. "
              "Gains from the lexicon are therefore likely optimistic; an independently written test set is needed.",
              "* The challenge set has only 10 messages per intent, so one error moves a class F1 by roughly 5–10 points.",
              "* Confidence values are not calibrated; the threshold is a routing control, not a probability guarantee.",
              "* No transformer model was compared (no pretrained checkpoint available offline).", "",
              "Figures: model_comparison.png, cv_boxplot.png, threshold_tradeoff.png, per_class_f1.png, "
              "confusion_test.png, confusion_challenge.png"]
    (EVID / "REPORT.md").write_text("\n".join(lines))


if __name__ == "__main__":
    run()
