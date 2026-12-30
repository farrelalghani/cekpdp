"""Health check and anonymous public statistics endpoints."""

from fastapi import APIRouter

from app.core.config import get_settings
from app.db.repository import metrics_repo
from app.schemas.scan import PublicStatsResponse

router = APIRouter(tags=["system"])


@router.get("/health")
async def health_check() -> dict[str, str]:
    """Liveness endpoint used by Docker HEALTHCHECK and UptimeRobot."""
    settings = get_settings()
    return {"status": "ok", "version": settings.app_version}


@router.get("/stats", response_model=PublicStatsResponse)
async def get_public_stats() -> PublicStatsResponse:
    """Return anonymous aggregate usage statistics for the landing page."""
    stats = await metrics_repo.get_public_stats()
    return PublicStatsResponse(
        total_scans=stats.total_scans,
        total_policies_generated=stats.total_policies_generated,
        avg_compliance_score=stats.avg_compliance_score,
    )
