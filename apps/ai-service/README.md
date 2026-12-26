# AI & Specialized Services (`apps/ai-service`)

Private Python FastAPI service designed to deploy to **Google Cloud Run** (with internal IAM / S2S signed authentication — never directly exposed to browsers).

## Responsibilities (Upcoming Phases)
- **Valuation Estimates** (`/internal/v1/valuations/estimate`) — deterministic baseline multiples + OpenAI structured outputs. Outputs are **strictly estimates**, never verified financial data.
- **Revenue Verification Sync & Anomaly Detection** — Stripe read-only adapter (+ Razorpay evaluation for Indian businesses).
- **Document Extraction & Summarization** — PII-redacted summaries of clean R2 documents.
- **Self-Hosted ClamAV Orchestration** — scanning quarantined uploads before buyer download access.

## Minimal Local Setup (Future)
```bash
python -m venv .venv
.venv\Scripts\activate
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000
```

> **Note:** No external packages are installed yet in this phase to keep the workspace lean and avoid unneeded dependencies.
