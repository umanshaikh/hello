"""Deterministic PII redaction before external AI API calls."""

from __future__ import annotations

import re

_EMAIL_RE = re.compile(r"\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b")
_PHONE_RE = re.compile(r"(?<!\w)(?:\+?\d[\d\s\-()]{7,}\d)(?!\w)")
_PAN_RE = re.compile(r"\b[A-Z]{5}\d{4}[A-Z]\b")
_SSN_RE = re.compile(r"\b\d{3}-\d{2}-\d{4}\b")
_SECRET_RE = re.compile(r"\b(?:sk|rk|pk|rzp)_(?:live|test)_[A-Za-z0-9]{10,}\b")


def redact_pii(text: str) -> str:
    """Strips emails, phone-like sequences, SSN/PAN IDs, and API keys."""
    if not text:
        return ""
    cleaned = _SECRET_RE.sub("[REDACTED_KEY]", text)
    cleaned = _EMAIL_RE.sub("[REDACTED_EMAIL]", cleaned)
    cleaned = _SSN_RE.sub("[REDACTED_ID]", cleaned)
    cleaned = _PAN_RE.sub("[REDACTED_TAX_ID]", cleaned)
    cleaned = _PHONE_RE.sub("[REDACTED_PHONE]", cleaned)
    return cleaned
