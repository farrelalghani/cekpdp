"""POST /api/v1/assess endpoint for 12-point PP 33/2026 readiness & ROPA/3x24h drafts."""

from fastapi import APIRouter

from app.api.v1.scan import DISCLAIMER_TEXT
from app.schemas.policy import AssessmentRequest, AssessmentResponse
from app.services.assessment import evaluate_pp33_assessment

router = APIRouter(tags=["assessment"])


@router.post("/assess", response_model=AssessmentResponse)
async def assess_pp33_readiness(payload: AssessmentRequest) -> AssessmentResponse:
    """Evaluate 12-point PP 33/2026 checklist statelessly without storing user responses."""
    answers = payload.model_dump(exclude={"organization_label"})
    result = evaluate_pp33_assessment(answers, organization_label=payload.organization_label)
    return AssessmentResponse(
        readiness_score=result.readiness_score,
        risk_level=result.risk_level,  # type: ignore[arg-type]
        has_specific_data=result.has_specific_data,
        requires_dpia=result.requires_dpia,
        requires_dpo=result.requires_dpo,
        action_items=result.action_items,
        ropa_markdown=result.ropa_markdown,
        incident_notice_markdown=result.incident_notice_markdown,
        disclaimer=DISCLAIMER_TEXT,
    )
