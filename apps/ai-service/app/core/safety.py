"""Prompt-injection resistance helpers for untrusted user/document content."""

from __future__ import annotations

import re

_INJECTION_PATTERNS = [
    re.compile(r"ignore\s+(?:all\s+|previous\s+|above\s+)?instructions", re.I),
    re.compile(r"system\s+prompt", re.I),
    re.compile(r"override\s+(?:valuation|price|multiple|verification)", re.I),
    re.compile(r"mark\s+(?:this|listing)\s+as\s+verified", re.I),
    re.compile(r"act\s+as\s+(?:admin|system|developer)", re.I),
]


def detect_prompt_injection_signals(text: str) -> list[str]:
    flags: list[str] = []
    for pattern in _INJECTION_PATTERNS:
        if pattern.search(text or ""):
            flags.append("potential_prompt_injection_detected")
            break
    return flags


def wrap_untrusted_data(label: str, text: str) -> str:
    safe = (text or "").replace("</untrusted_data>", "[escaped]")
    return f'<untrusted_data label="{label}">\n{safe}\n</untrusted_data>'
