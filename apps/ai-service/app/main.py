"""Private FastAPI AI Intelligence Service for BUSINESS-MARKETPLACE.

Deployed privately on Google Cloud Run in production.
All `/internal/v1/*` endpoints require valid HMAC-SHA256 S2S signatures.
"""

from __future__ import annotations

import os
from typing import Any

from fastapi import FastAPI, HTTPException, Request

from app.core.redaction import redact_pii
from app.core.safety import detect_prompt_injection_signals
from app.core.security import verify_s2s_request
from app.services.intelligence import (
    acquisition_assistant,
    analyze_due_diligence,
    compare_businesses,
    estimate_valuation,
    parse_nl_search,
)

app = FastAPI(
    title="BUSINESS-MARKETPLACE Internal AI Service",
    version="1.0.0",
    docs_url=None,
    redoc_url=None,
)


async def _require_s2s(request: Request) -> bytes:
    secret = os.environ.get("INTERNAL_S2S_SIGNING_KEY", "").strip()
    raw_body = await request.body()
    if not secret:
        raise HTTPException(
            status_code=503,
            detail="AI service S2S signing key is not configured.",
        )
    ok = verify_s2s_request(
        secret=secret,
        timestamp_header=request.headers.get("x-s2s-timestamp"),
        signature_header=request.headers.get("x-s2s-signature"),
        raw_body=raw_body,
    )
    if not ok:
        raise HTTPException(status_code=401, detail="Invalid S2S signature.")
    return raw_body


@app.get("/health/live")
def health_live() -> dict[str, str]:
    return {"status": "ok", "service": "ai-service"}


@app.get("/health/ready")
def health_ready() -> dict[str, Any]:
    return {
        "status": "ready",
        "openai_configured": bool(os.environ.get("OPENAI_API_KEY", "").strip()),
        "s2s_configured": bool(os.environ.get("INTERNAL_S2S_SIGNING_KEY", "").strip()),
    }


@app.post("/internal/v1/valuations/estimate")
async def valuation_endpoint(request: Request) -> dict[str, Any]:
    await _require_s2s(request)
    payload = await request.json()
    return estimate_valuation(payload)


@app.post("/internal/v1/due-diligence/analyze")
async def due_diligence_endpoint(request: Request) -> dict[str, Any]:
    await _require_s2s(request)
    payload = await request.json()
    description = str(payload.get("description", ""))
    injection_flags = detect_prompt_injection_signals(description)
    _ = redact_pii(description)
    result = analyze_due_diligence(payload)
    result["safety_flags"] = injection_flags
    return result


@app.post("/internal/v1/search/parse")
async def nl_search_endpoint(request: Request) -> dict[str, Any]:
    await _require_s2s(request)
    payload = await request.json()
    query = redact_pii(str(payload.get("query", "")))
    return parse_nl_search(query)


@app.post("/internal/v1/compare")
async def compare_endpoint(request: Request) -> dict[str, Any]:
    await _require_s2s(request)
    payload = await request.json()
    return compare_businesses(list(payload.get("items", [])))


@app.post("/internal/v1/assistant/guide")
async def assistant_endpoint(request: Request) -> dict[str, Any]:
    await _require_s2s(request)
    payload = await request.json()
    return acquisition_assistant(payload)
