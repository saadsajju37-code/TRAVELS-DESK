"""TravelDesk AI - hybrid intent engine.

Feature blocks (each L2-normalised before concatenation):
  1. word TF-IDF, unigrams + bigrams        (lexical evidence)
  2. char_wb TF-IDF, 2-5 grams              (morphology / spelling variants)
  3. domain concept indicators              (hand-built travel lexicon)
A multinomial logistic regression is trained on the concatenated vector.

The same arithmetic is re-implemented in the browser (frontend/src/lib/model.js)
from the exported JSON, and parity is checked by tests/test_parity.py.
"""
from __future__ import annotations

import math
import re
from dataclasses import dataclass, field

import numpy as np
from scipy.sparse import csr_matrix, hstack
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.linear_model import LogisticRegression

QUEUES = {
    "booking": "Reservations",
    "amendment": "Amendments",
    "cancellation": "Cancellations",
    "refund": "Finance",
    "baggage": "Baggage",
    "documents": "Documentation",
    "disruption": "Disruptions",
    "general": "General",
}
LABELS = list(QUEUES)
MANUAL = "Manual Review"

# Hand-built travel-domain lexicon. Each concept is a cue, not a rule: the
# classifier learns how much weight to give it. Multi-word terms match whole
# token sequences. NOTE: written by the developer with sight of the dataset
# vocabulary, so it is documented as a threat to validity in the report.
CONCEPTS: dict[str, list[str]] = {
    "new_booking": ["book", "reserve", "purchase", "buy", "availability", "available",
                    "seat", "seats", "fare", "fares", "airfare", "quote", "price", "prices",
                    "cheapest", "ticket", "tickets", "hold"],
    "change": ["change", "reschedule", "modify", "amend", "amendment", "move", "correct",
               "update", "rebook", "alter", "switch", "postpone", "earlier", "later",
               "upgrade", "name", "spelling", "date", "dates"],
    "cancel": ["cancel", "terminate", "withdraw", "abort", "scrap", "void", "drop",
               "call off", "no longer", "don't need", "not travelling", "not traveling"],
    "money": ["refund", "refunds", "money", "reimbursement", "reimburse", "repay",
              "payment", "paid", "return my", "compensation", "credit", "charged",
              "charge", "deposit", "voucher", "cashback"],
    "bags": ["luggage", "baggage", "bag", "bags", "suitcase", "suitcases", "checked",
             "carry on", "hand luggage", "overweight", "excess", "kg", "trolley"],
    "documents": ["visa", "visas", "passport", "passports", "document", "documents",
                  "paperwork", "entry", "transit", "esta", "eta", "permit", "immigration",
                  "vaccination", "id card", "residence"],
    "disruption": ["delayed", "delay", "delays", "missed", "connection", "diverted",
                   "stranded", "strike", "late", "overbooked", "bumped", "grounded",
                   "stuck", "airline cancelled", "flight cancelled", "was cancelled",
                   "got cancelled", "cancelled my flight", "storm", "weather"],
    "info": ["hours", "office", "contact", "number", "branch", "address", "opening",
             "phone", "email", "agency", "services", "open", "location", "located",
             "speak", "talk", "whatsapp", "website"],
}
URGENCY = ["urgent", "urgently", "asap", "immediately", "emergency", "stranded",
           "tonight", "right now", "stuck", "missed my connection", "today"]

_TOKEN = re.compile(r"(?u)\b\w\w+\b")


def tokens(text: str) -> list[str]:
    return _TOKEN.findall(text.lower())


def _has(term: str, toks: list[str], joined: str) -> bool:
    if " " in term or "'" in term:
        return f" {term} " in joined
    return term in toks


def concept_hits(text: str) -> dict[str, list[str]]:
    toks = tokens(text)
    # keep apostrophes for "don't" style terms
    joined = " " + " ".join(re.findall(r"[\w']+", text.lower())) + " "
    joined_plain = " " + " ".join(toks) + " "
    out: dict[str, list[str]] = {}
    for name, terms in CONCEPTS.items():
        hit = [t for t in terms if _has(t, toks, joined if "'" in t else joined_plain)]
        if hit:
            out[name] = hit
    return out


def urgency_hits(text: str) -> list[str]:
    toks = tokens(text)
    joined = " " + " ".join(toks) + " "
    return [t for t in URGENCY if _has(t, toks, joined)]


def concept_matrix(texts, weight: float) -> csr_matrix:
    names = list(CONCEPTS)
    rows = []
    for t in texts:
        h = concept_hits(t)
        v = np.array([1.0 if n in h else 0.0 for n in names])
        norm = np.linalg.norm(v)
        rows.append(v / norm * weight if norm else v)
    return csr_matrix(np.vstack(rows))


@dataclass
class HybridIntentModel:
    use_word: bool = True
    use_char: bool = True
    use_concepts: bool = True
    concept_weight: float = 1.0
    C: float = 4.0
    threshold: float = 0.45
    version: str = "hybrid-v2"
    word: TfidfVectorizer | None = field(default=None, repr=False)
    char: TfidfVectorizer | None = field(default=None, repr=False)
    clf: LogisticRegression | None = field(default=None, repr=False)

    # ---- training -------------------------------------------------------
    def _blocks(self, texts, fit=False):
        mats = []
        if self.use_word:
            mats.append(self.word.fit_transform(texts) if fit else self.word.transform(texts))
        if self.use_char:
            mats.append(self.char.fit_transform(texts) if fit else self.char.transform(texts))
        if self.use_concepts:
            mats.append(concept_matrix(texts, self.concept_weight))
        return hstack(mats).tocsr()

    def fit(self, texts, y):
        self.word = TfidfVectorizer(ngram_range=(1, 2), lowercase=True)
        self.char = TfidfVectorizer(analyzer="char_wb", ngram_range=(2, 5), lowercase=True, min_df=2)
        X = self._blocks(list(texts), fit=True)
        self.clf = LogisticRegression(C=self.C, max_iter=3000, random_state=42)
        self.clf.fit(X, list(y))
        return self

    @property
    def classes_(self):
        return list(self.clf.classes_)

    def predict_proba(self, texts):
        return self.clf.predict_proba(self._blocks(list(texts)))

    def predict(self, texts):
        p = self.predict_proba(texts)
        return np.array(self.classes_)[p.argmax(1)]

    # ---- feature names for explanations ---------------------------------
    def feature_names(self) -> list[str]:
        names = []
        if self.use_word:
            names += [f"word:{w}" for w in self.word.get_feature_names_out()]
        if self.use_char:
            names += [f"char:{c}" for c in self.char.get_feature_names_out()]
        if self.use_concepts:
            names += [f"concept:{c}" for c in CONCEPTS]
        return names

    # ---- inference with routing + explanation ---------------------------
    def analyse(self, text: str, top_k: int = 6) -> dict:
        X = self._blocks([text])
        probs = self.clf.predict_proba(X)[0]
        order = probs.argsort()[::-1]
        classes = self.classes_
        j = int(order[0])
        intent, conf = classes[j], float(probs[j])
        margin = float(probs[order[0]] - probs[order[1]])
        hits = concept_hits(text)
        intent_concepts = [c for c in hits if c != "info"]
        joiner = re.search(r"\b(and|also|plus|as well as)\b", text.lower()) is not None
        multi = joiner and len(intent_concepts) >= 2
        nfeat = int(X.nnz)
        reasons = []
        if conf < self.threshold:
            reasons.append(f"confidence {conf:.0%} below threshold {self.threshold:.0%}")
        if multi:
            reasons.append("possible multi-intent enquiry (" + ", ".join(intent_concepts) + ")")
        if nfeat == 0:
            reasons.append("no known vocabulary")
        # contributions for the predicted class
        row = X.tocoo()
        coef = self.clf.coef_[j]
        names = self.feature_names()
        contrib = sorted(((float(coef[c] * v), names[c]) for c, v in zip(row.col, row.data)),
                         reverse=True)
        urgent = urgency_hits(text)
        priority = "high" if intent == "disruption" or urgent else "normal"
        return {
            "intent": intent,
            "confidence": conf,
            "margin": margin,
            "probabilities": {classes[i]: float(probs[i]) for i in range(len(classes))},
            "queue": MANUAL if reasons else QUEUES[intent],
            "manual_reasons": reasons,
            "priority": priority,
            "urgency_terms": urgent,
            "concepts": hits,
            "features": nfeat,
            "top_features": [{"feature": n, "weight": round(w, 4)} for w, n in contrib[:top_k] if w > 0],
            "model_version": self.version,
        }

    # ---- export for the browser -----------------------------------------
    def export(self, metrics_summary: dict | None = None) -> dict:
        r = lambda a: [round(float(x), 5) for x in a]
        return {
            "version": self.version,
            "labels": self.classes_,
            "queues": QUEUES,
            "threshold": self.threshold,
            "word": {"vocab": {k: int(v) for k, v in self.word.vocabulary_.items()}, "idf": r(self.word.idf_)},
            "char": {"vocab": {k: int(v) for k, v in self.char.vocabulary_.items()}, "idf": r(self.char.idf_)},
            "concepts": CONCEPTS,
            "concept_weight": self.concept_weight,
            "urgency": URGENCY,
            "coef": [r(row) for row in self.clf.coef_],
            "intercept": r(self.clf.intercept_),
            "metrics": metrics_summary or {},
        }


def softmax(z):
    m = max(z)
    e = [math.exp(x - m) for x in z]
    s = sum(e)
    return [x / s for x in e]
