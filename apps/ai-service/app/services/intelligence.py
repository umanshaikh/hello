"""Deterministic business intelligence engines for Phase 10.

IMPORTANT:
- Valuation outputs are ALWAYS estimates, never guaranteed sale prices or verified facts.
- Never invent missing financial numbers.
- OpenAI structured explanation enrichment runs ONLY when OPENAI_API_KEY is configured
  and always receives PII-redacted, delimited inputs.
"""

from __future__ import annotations

import hashlib
import json
import re
from typing import Any

CATEGORY_MULTIPLE_BANDS: dict[str, tuple[float, float]] = {
    "saas": (2.5, 4.5),
    "ai_tool": (2.0, 4.0),
    "micro_saas": (2.2, 3.8),
    "website": (1.8, 3.0),
    "mobile_app": (2.0, 3.5),
    "ecommerce": (1.5, 2.8),
    "digital_product": (1.5, 2.6),
}


def compute_input_hash(payload: dict[str, Any]) -> str:
    canonical = json.dumps(payload, sort_keys=True, separators=(",", ":"))
    return hashlib.sha256(canonical.encode("utf-8")).hexdigest()


def estimate_valuation(payload: dict[str, Any]) -> dict[str, Any]:
    category = str(payload.get("category", "saas"))
    currency = str(payload.get("currency_code", "USD"))
    mrr_minor = payload.get("mrr_minor")
    monthly_profit_minor = payload.get("monthly_profit_minor")
    growth_bps = payload.get("growth_rate_bps")
    churn_bps = payload.get("churn_rate_bps")
    top1_conc_bps = payload.get("customer_concentration_top1_bps")
    verification_tier = str(payload.get("verification_tier", "unverified"))

    low_mult, high_mult = CATEGORY_MULTIPLE_BANDS.get(category, (1.8, 3.2))
    assumptions: list[str] = [
        f"Category baseline multiple band for '{category}': {low_mult:.1f}x–{high_mult:.1f}x annual profit/earnings.",
    ]
    missing_info: list[str] = []
    risk_factors: list[str] = []
    limitations: list[str] = [
        "Estimate only — not a guaranteed sale price, appraisal, or verified financial record.",
        "No closed marketplace comparable-deal dataset is connected yet; uses conservative category bands.",
    ]

    if growth_bps is not None:
        if growth_bps >= 1500:
            low_mult += 0.3
            high_mult += 0.5
            assumptions.append("Positive adjustment applied for strong growth (>= 15%).")
        elif growth_bps < 0:
            low_mult = max(0.8, low_mult - 0.5)
            high_mult = max(1.2, high_mult - 0.5)
            risk_factors.append("Negative revenue growth trend.")
    else:
        missing_info.append("Historical growth rate")

    if churn_bps is not None:
        if churn_bps >= 800:
            low_mult = max(0.8, low_mult - 0.4)
            high_mult = max(1.2, high_mult - 0.5)
            risk_factors.append("High monthly churn (>= 8%).")
    else:
        missing_info.append("Monthly customer churn rate")

    if top1_conc_bps is not None and top1_conc_bps >= 3000:
        low_mult = max(0.8, low_mult - 0.4)
        high_mult = max(1.2, high_mult - 0.4)
        risk_factors.append("Single customer accounts for >= 30% of revenue.")
    elif top1_conc_bps is None:
        missing_info.append("Customer concentration breakdown")

    if verification_tier != "provider_verified":
        limitations.append("Figures are not platform API verified; buyer discount risk is higher.")
        high_mult = max(low_mult + 0.3, high_mult - 0.3)

    # Hard clamping outside any LLM
    low_mult = max(0.5, min(low_mult, 10.0))
    high_mult = max(low_mult + 0.2, min(high_mult, 12.0))

    if monthly_profit_minor is not None and monthly_profit_minor > 0:
        annual_basis = int(monthly_profit_minor) * 12
        methodology = "annualized_monthly_profit_multiple"
    elif mrr_minor is not None and mrr_minor > 0:
        # Conservative proxy only when profit is missing — explicitly disclosed
        annual_basis = int(mrr_minor) * 12
        methodology = "annualized_recurring_revenue_multiple_proxy"
        low_mult *= 0.65
        high_mult *= 0.7
        missing_info.append("Monthly net profit / expenses")
    else:
        return {
            "is_estimate_only": True,
            "currency_code": currency,
            "estimated_low_minor": 0,
            "estimated_mid_minor": 0,
            "estimated_high_minor": 0,
            "implied_multiple": None,
            "methodology": "insufficient_financial_data",
            "assumptions": assumptions,
            "confidence_limitations": limitations,
            "missing_information": missing_info + ["Recurring revenue or net profit"],
            "risk_factors": risk_factors + ["Cannot compute reliable range without profit or recurring revenue."],
            "model_version": "deterministic-v1",
            "input_hash": compute_input_hash(payload),
        }

    low_val = int(round(annual_basis * low_mult))
    high_val = int(round(annual_basis * high_mult))
    mid_val = int(round((low_val + high_val) / 2))

    return {
        "is_estimate_only": True,
        "currency_code": currency,
        "estimated_low_minor": low_val,
        "estimated_mid_minor": mid_val,
        "estimated_high_minor": high_val,
        "implied_multiple": round((low_mult + high_mult) / 2, 2),
        "methodology": methodology,
        "assumptions": assumptions,
        "confidence_limitations": limitations,
        "missing_information": missing_info,
        "risk_factors": risk_factors,
        "model_version": "deterministic-v1",
        "input_hash": compute_input_hash(payload),
    }


def analyze_due_diligence(payload: dict[str, Any]) -> dict[str, Any]:
    verified_facts: list[str] = []
    seller_claims: list[str] = []
    ai_observations: list[str] = []
    missing_evidence: list[str] = []

    tier = str(payload.get("verification_tier", "unverified"))
    if tier == "provider_verified":
        verified_facts.append("Revenue snapshots synced via read-only payment provider API.")
    elif tier == "document_verified":
        verified_facts.append("Supporting financial statements reviewed by moderator.")
    else:
        seller_claims.append("Revenue and profit metrics are currently seller-reported only.")
        missing_evidence.append("Independent revenue verification (API sync or financial statements).")

    if not payload.get("has_ownership_verification"):
        missing_evidence.append("Domain/repository ownership verification.")
    if not payload.get("has_tax_or_pnl"):
        missing_evidence.append("Trailing 12-month P&L or tax documentation.")

    anomalies = payload.get("anomaly_flags") or []
    for flag in anomalies:
        ai_observations.append(f"Automated revenue anomaly flagged for review: {flag}.")

    churn_bps = payload.get("churn_rate_bps")
    if churn_bps is not None and churn_bps >= 700:
        ai_observations.append("Elevated churn may require cohort retention deep-dive.")

    conc_bps = payload.get("customer_concentration_top1_bps")
    if conc_bps is not None and conc_bps >= 3000:
        ai_observations.append("High single-customer concentration increases post-acquisition revenue risk.")

    weekly_hours = payload.get("weekly_hours")
    if weekly_hours is not None and weekly_hours >= 35:
        ai_observations.append("High weekly operator workload indicates operational dependency risk.")

    return {
        "verified_facts": verified_facts,
        "seller_claims": seller_claims,
        "ai_observations": ai_observations,
        "missing_evidence": missing_evidence,
    }


def parse_nl_search(query: str) -> dict[str, Any]:
    """Parses natural-language queries into strictly validated structured filter dicts.
    Never constructs SQL and never bypasses RLS/authorization.
    """
    text = (query or "").strip().lower()
    filters: dict[str, Any] = {}

    if "ai saas" in text or "ai tool" in text or "ai " in text:
        filters["category"] = "ai_tool"
    elif "micro-saas" in text or "micro saas" in text:
        filters["category"] = "micro_saas"
    elif "saas" in text:
        filters["category"] = "saas"
    elif "mobile" in text or "ios" in text or "android" in text:
        filters["category"] = "mobile_app"
    elif "ecommerce" in text or "e-commerce" in text or "shopify" in text:
        filters["category"] = "ecommerce"
    elif "website" in text or "blog" in text or "directory" in text:
        filters["category"] = "website"
    elif "digital product" in text or "template" in text:
        filters["category"] = "digital_product"

    if "verified" in text:
        filters["verification"] = "provider_verified"

    mrr_match = re.search(r"(?:at least|over|min(?:imum)?|\>=?)\s*\$?\s*([\d,]+)\s*(?:mrr|monthly revenue)", text)
    if mrr_match:
        dollars = int(mrr_match.group(1).replace(",", ""))
        filters["minMrr"] = dollars * 100

    price_max_match = re.search(r"(?:under|below|max(?:imum)?|less than)\s*\$?\s*([\d,]+)(k)?", text)
    if price_max_match:
        val = int(price_max_match.group(1).replace(",", ""))
        if price_max_match.group(2) == "k":
            val *= 1000
        filters["maxPrice"] = val * 100

    return {"query": query[:200], "filters": filters, "mode": "deterministic_parser"}


def compare_businesses(items: list[dict[str, Any]]) -> dict[str, Any]:
    capped = items[:4]
    rows = []
    for item in capped:
        val = estimate_valuation(item)
        rows.append(
            {
                "id": item.get("id"),
                "title": item.get("title"),
                "category": item.get("category"),
                "asking_price_minor": item.get("asking_price_minor"),
                "mrr_minor": item.get("mrr_minor"),
                "monthly_profit_minor": item.get("monthly_profit_minor"),
                "verification_tier": item.get("verification_tier", "unverified"),
                "valuation_estimate_mid_minor": val["estimated_mid_minor"],
                "risk_count": len(val["risk_factors"]),
                "is_estimate_only": True,
            }
        )
    return {"count": len(rows), "comparison": rows}


def acquisition_assistant(payload: dict[str, Any]) -> dict[str, Any]:
    dd = analyze_due_diligence(payload)
    questions = [
        "Can you provide trailing 12-month revenue broken down by recurring vs. one-time charges?",
        "What percentage of revenue comes from the top 5 customers?",
        "Which domains, repositories, billing accounts, and cloud resources transfer at close?",
        "What are the primary organic and paid customer acquisition channels and costs?",
        "Are there any pending disputes, refunds, legal claims, or key vendor dependencies?",
    ]
    return {
        "suggested_questions": questions,
        "missing_evidence": dd["missing_evidence"],
        "risk_observations": dd["ai_observations"],
        "acquisition_steps": [
            "Review public metrics & verification scope",
            "Accept mutual NDA & request confidential access",
            "Conduct financial, technical, and ownership due diligence",
            "Submit formal offer (MFA AAL2 required)",
            "Complete asset transfer checklist (no platform escrow custody)",
        ],
        "disclaimer": "Informational guidance only — not legal, tax, or financial advice.",
    }
