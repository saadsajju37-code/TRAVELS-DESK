@echo off
REM One-command start (Windows). Serves the app at http://127.0.0.1:8000
cd /d "%~dp0backend"
python -m pip install -r requirements.txt
if not exist models\model.joblib python train.py
python -m uvicorn app:app --host 127.0.0.1 --port 8000
