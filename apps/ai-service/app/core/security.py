"""Service-to-service (S2S) HMAC-SHA256 request authentication."""

from __future__ import annotations

import hashlib
import hmac
import time


def sign_s2s_request(secret: str, timestamp: int, raw_body: bytes) -> str:
    body_hash = hashlib.sha256(raw_body).hexdigest()
    payload = f"{timestamp}.{body_hash}".encode("utf-8")
    return hmac.new(secret.encode("utf-8"), payload, hashlib.sha256).hexdigest()


def verify_s2s_request(
    secret: str,
    timestamp_header: str | None,
    signature_header: str | None,
    raw_body: bytes,
    tolerance_seconds: int = 300,
) -> bool:
    if not secret or not timestamp_header or not signature_header:
        return False
    try:
        timestamp = int(timestamp_header)
    except ValueError:
        return False
    if abs(int(time.time()) - timestamp) > tolerance_seconds:
        return False
    expected = sign_s2s_request(secret, timestamp, raw_body)
    return hmac.compare_digest(expected, signature_header.strip())
