"""Schemas for website scan and anonymous public statistics."""

from typing import Literal

from pydantic import BaseModel, Field


class ScanRequest(BaseModel):
    """Input payload for POST /api/v1/scan."""

    url: str = Field(..., min_length=4, max_length=2048, examples=["https://contoh-umkm.id"])


class ScanChecks(BaseModel):
    """Technical passive audit check details."""

    https_enabled: bool
    privacy_policy_found: bool
    privacy_policy_url: str | None = None
    trackers_detected: list[str] = Field(default_factory=list)
    personal_data_forms: int = 0
    security_headers: dict[str, bool] = Field(default_factory=dict)
    privacy_contact_found: bool = False
    policy_clauses_found: list[str] = Field(default_factory=list)


class ScanResponse(BaseModel):
    """Response payload for POST /api/v1/scan aligned with PRD Section 6."""

    scan_id: str
    target_host: str
    compliance_score: int = Field(..., ge=0, le=100)
    risk_level: Literal["HIGH", "MEDIUM", "LOW"]
    checks: ScanChecks
    ai_summary: str
    recommendations: list[str]
    disclaimer: str
    llm_provider: str = "deterministic_template"
    cached: bool = False


class PublicStatsResponse(BaseModel):
    """Anonymous aggregate stats for landing page social proof."""

    total_scans: int
    total_policies_generated: int
    avg_compliance_score: float
