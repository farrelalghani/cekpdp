"""POST /api/v1/generate-policy stateless endpoint (Zero PII persistence)."""

import time

from fastapi import APIRouter, Request

from app.api.v1.limiter import limiter
from app.core.config import get_settings
from app.db.repository import metrics_repo
from app.schemas.policy import GeneratePolicyRequest, GeneratePolicyResponse
from app.services.llm_client import LLMClient
from app.services.policy_generator import generate_privacy_policy

router = APIRouter(tags=["policy"])


def _get_llm_client() -> LLMClient:
    return LLMClient()


@router.post("/generate-policy", response_model=GeneratePolicyResponse)
@limiter.limit(lambda: get_settings().rate_limit_per_minute)
async def create_policy_draft(
    request: Request,
    payload: GeneratePolicyRequest,
) -> GeneratePolicyResponse:
    """Generate a stateless Indonesian Privacy Policy draft aligned with UU PDP & PP 33/2026."""
    del request
    start = time.perf_counter()
    markdown_content, html_content, generated_at, provider = await generate_privacy_policy(
        business_name=payload.business_name,
        website_url=payload.website_url,
        business_category=payload.business_category,
        data_collected=payload.data_collected,
        third_party_services=payload.third_party_services,
        contact_email=payload.contact_email,
        retention_months=payload.retention_months,
        llm_client=_get_llm_client(),
    )
    processing_ms = int((time.perf_counter() - start) * 1000)

    # Record ONLY anonymous category + provider + latency (0 PII stored)
    await metrics_repo.record_policy_generation(
        business_category=payload.business_category[:50],
        llm_provider=provider[:30],
        processing_ms=processing_ms,
    )

    return GeneratePolicyResponse(
        markdown_content=markdown_content,
        html_content=html_content,
        generated_at=generated_at,
        llm_provider=provider,
    )
