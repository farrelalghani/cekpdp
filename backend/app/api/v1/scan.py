"""POST /api/v1/scan endpoint orchestrated via LangGraph with SSRF protection."""

import time
import uuid

from fastapi import APIRouter, HTTPException, Request, status

from app.api.v1.limiter import limiter
from app.core.config import get_settings
from app.core.security import (
    InvalidURLError,
    SSRFBlockedError,
    hash_domain,
    validate_and_normalize_url,
)
from app.db.repository import metrics_repo
from app.schemas.scan import ScanChecks, ScanRequest, ScanResponse
from app.services.audit_graph import build_audit_graph
from app.services.fetcher import FetchError

router = APIRouter(tags=["scan"])

DISCLAIMER_TEXT = (
    "Hasil ini merupakan analisis teknis awal untuk edukasi "
    "dan bukan merupakan nasihat hukum resmi."
)


def _get_compiled_graph():
    """Return compiled LangGraph instance (overridable cleanly in tests)."""
    return build_audit_graph()


@router.post("/scan", response_model=ScanResponse)
@limiter.limit(lambda: get_settings().rate_limit_per_minute)
async def scan_website(request: Request, payload: ScanRequest) -> ScanResponse:
    """Audit a public website passively for UU PDP / PP 33/2026 readiness."""
    del request  # Required by slowapi decorator
    try:
        normalized_url = validate_and_normalize_url(payload.url)
    except InvalidURLError as exc:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail=str(exc),
        ) from exc

    from urllib.parse import urlparse

    preliminary_host = (urlparse(normalized_url).hostname or "").lower().rstrip(".")
    domain_hash = hash_domain(preliminary_host)

    cached_payload = metrics_repo.get_cached_scan(domain_hash)
    if cached_payload is not None:
        return ScanResponse(**{**cached_payload, "cached": True})

    start = time.perf_counter()
    graph = _get_compiled_graph()
    try:
        final_state = await graph.ainvoke({"url": normalized_url})
    except InvalidURLError as exc:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail=str(exc),
        ) from exc
    except SSRFBlockedError as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=str(exc),
        ) from exc
    except FetchError as exc:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=str(exc),
        ) from exc

    processing_ms = int((time.perf_counter() - start) * 1000)
    checks = final_state["checks"]
    fetch_result = final_state["fetch_result"]
    final_domain_hash = hash_domain(fetch_result.target_host)

    response = ScanResponse(
        scan_id=str(uuid.uuid4()),
        target_host=fetch_result.target_host,
        compliance_score=final_state["compliance_score"],
        risk_level=final_state["risk_level"],
        checks=ScanChecks(
            https_enabled=checks.https_enabled,
            privacy_policy_found=checks.privacy_policy_found,
            privacy_policy_url=checks.privacy_policy_url,
            trackers_detected=checks.trackers_detected,
            personal_data_forms=checks.personal_data_forms,
            security_headers=checks.security_headers,
            privacy_contact_found=checks.privacy_contact_found,
            policy_clauses_found=checks.policy_clauses_found,
        ),
        ai_summary=final_state["ai_summary"],
        recommendations=final_state["recommendations"],
        disclaimer=DISCLAIMER_TEXT,
        llm_provider=final_state.get("llm_provider", "deterministic_template"),
        cached=False,
    )

    metrics_repo.set_cached_scan(final_domain_hash, response.model_dump())
    metrics_repo.set_cached_scan(domain_hash, response.model_dump())

    await metrics_repo.record_scan(
        domain_hash=final_domain_hash,
        has_https=checks.https_enabled,
        has_privacy_policy=checks.privacy_policy_found,
        trackers_count=len(checks.trackers_detected),
        forms_detected=checks.personal_data_forms,
        compliance_score=response.compliance_score,
        risk_level=response.risk_level,
        processing_ms=processing_ms,
    )
    return response
