"""Schemas for stateless Privacy Policy generation and 12-point PP 33/2026 assessment."""

from typing import Literal

from pydantic import BaseModel, Field


class GeneratePolicyRequest(BaseModel):
    """Input payload for stateless POST /api/v1/generate-policy."""

    business_name: str = Field(..., min_length=2, max_length=120)
    website_url: str = Field(..., min_length=4, max_length=512)
    business_category: str = Field(default="UMKM_RETAIL", max_length=50)
    data_collected: list[str] = Field(default_factory=list, max_length=20)
    third_party_services: list[str] = Field(default_factory=list, max_length=20)
    contact_email: str = Field(..., min_length=5, max_length=150)
    retention_months: int = Field(default=24, ge=1, le=120)


class GeneratePolicyResponse(BaseModel):
    """Response payload for POST /api/v1/generate-policy."""

    markdown_content: str
    html_content: str
    generated_at: str
    llm_provider: str = "deterministic_template"


class AssessmentRequest(BaseModel):
    """12-point boolean questionnaire for PP 33/2026 readiness."""

    organization_label: str = Field(default="Organisasi Anda", max_length=120)
    processes_specific_data: bool = False
    uses_ai_ml_profiling: bool = False
    large_scale_monitoring: bool = False
    public_service_processing: bool = False
    cross_border_transfer: bool = False
    uses_third_party_processors: bool = False
    has_privacy_policy: bool = False
    has_ropa: bool = False
    has_processor_agreement: bool = False
    has_consent_mechanism: bool = False
    has_retention_policy: bool = False
    has_incident_sop_72h: bool = False
    has_data_subject_channel: bool = False
    has_encryption_rbac: bool = False


class AssessmentResponse(BaseModel):
    """Evaluation result with DPIA/PPDP triggers and downloadable drafts."""

    readiness_score: int = Field(..., ge=0, le=100)
    risk_level: Literal["HIGH", "MEDIUM", "LOW"]
    has_specific_data: bool
    requires_dpia: bool
    requires_dpo: bool
    action_items: list[str]
    ropa_markdown: str
    incident_notice_markdown: str
    disclaimer: str
