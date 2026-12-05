"""Python model vs. browser model (frontend/src/lib/model.js) on every dataset sentence."""
import csv
import json
import shutil
import subprocess
import sys
from pathlib import Path

import joblib
import pytest

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
CLI = ROOT.parent / "frontend/tests/parity-cli.mjs"


@pytest.mark.skipif(not shutil.which("node") or not CLI.exists(), reason="node or frontend not available")
def test_python_and_browser_models_agree():
    model = joblib.load(ROOT / "models/model.joblib")
    texts = [r["text"] for f in ("data/dataset_v2.csv", "data/dataset_v1.csv", "data/challenge.csv")
             for r in csv.DictReader(open(ROOT / f, encoding="utf-8"))]
    texts += ["Cancel my booking and also tell me the baggage allowance", "hi", "???", "I don't need the hotel"]
    js = json.loads(subprocess.run(["node", str(CLI)], input=json.dumps(texts), capture_output=True,
                                   text=True, check=True).stdout)
    worst = 0.0
    for t, j in zip(texts, js):
        p = model.analyse(t)
        assert p["intent"] == j["intent"], t
        assert p["queue"] == j["queue"], t
        assert p["priority"] == j["priority"], t
        assert p["manual_reasons"] == j["manual_reasons"], t
        worst = max(worst, abs(p["confidence"] - j["confidence"]))
    assert worst < 2e-3, worst
