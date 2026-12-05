#!/usr/bin/env bash
# One-command start (macOS / Linux). Serves the app at http://127.0.0.1:8000
set -e
cd "$(dirname "$0")/backend"
python3 -m pip install -r requirements.txt
[ -f models/model.joblib ] || python3 train.py
python3 -m uvicorn app:app --host 127.0.0.1 --port 8000
