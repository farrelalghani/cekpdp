"""Zero-PII metrics repository with Neon PostgreSQL persistence and in-memory TTL cache."""

import logging
import time
from dataclasses import dataclass
from typing import Any

from sqlalchemy import func, select

from app.core.config import get_settings
from app.db.database import get_session_factory
from app.db.models import PolicyGenerationLog, ScanLog

logger = logging.getLogger(__name__)


@dataclass(frozen=True)
class PublicStats:
    """Anonymous aggregate statistics displayed on the CekPDP.id landing page."""

    total_scans: int
    total_policies_generated: int
    avg_compliance_score: float


class MetricsRepository:
    """Persists anonymous scan/policy metrics and maintains a 24h in-memory scan cache."""

    def __init__(self) -> None:
        self._scan_cache: dict[str, tuple[float, dict[str, Any]]] = {}
        self._mem_scans: list[int] = []
        self._mem_policies: int = 0

    def get_cached_scan(self, domain_hash: str) -> dict[str, Any] | None:
        entry = self._scan_cache.get(domain_hash)
        if not entry:
            return None
        expires_at, payload = entry
        if time.time() > expires_at:
            self._scan_cache.pop(domain_hash, None)
            return None
        return payload

    def set_cached_scan(self, domain_hash: str, payload: dict[str, Any]) -> None:
        ttl = get_settings().scan_cache_ttl_seconds
        self._scan_cache[domain_hash] = (time.time() + ttl, payload)

    async def record_scan(
        self,
        *,
        domain_hash: str,
        has_https: bool,
        has_privacy_policy: bool,
        trackers_count: int,
        forms_detected: int,
        compliance_score: int,
        risk_level: str,
        processing_ms: int,
    ) -> None:
        self._mem_scans.append(compliance_score)
        factory = get_session_factory()
        if factory is None:
            return
        try:
            async with factory() as session:
                session.add(
                    ScanLog(
                        domain_hash=domain_hash,
                        has_https=has_https,
                        has_privacy_policy=has_privacy_policy,
                        trackers_count=trackers_count,
                        forms_detected=forms_detected,
                        compliance_score=compliance_score,
                        risk_level=risk_level,
                        processing_ms=processing_ms,
                    )
                )
                await session.commit()
        except Exception as exc:
            logger.warning("Failed to persist anonymous scan log: %s", exc.__class__.__name__)

    async def record_policy_generation(
        self,
        *,
        business_category: str,
        llm_provider: str,
        processing_ms: int,
    ) -> None:
        self._mem_policies += 1
        factory = get_session_factory()
        if factory is None:
            return
        try:
            async with factory() as session:
                session.add(
                    PolicyGenerationLog(
                        business_category=business_category,
                        llm_provider=llm_provider,
                        processing_ms=processing_ms,
                    )
                )
                await session.commit()
        except Exception as exc:
            logger.warning("Failed to persist anonymous policy log: %s", exc.__class__.__name__)

    async def get_public_stats(self) -> PublicStats:
        factory = get_session_factory()
        if factory is not None:
            try:
                async with factory() as session:
                    scan_count_res = await session.execute(select(func.count(ScanLog.id)))
                    avg_score_res = await session.execute(
                        select(func.avg(ScanLog.compliance_score))
                    )
                    policy_count_res = await session.execute(
                        select(func.count(PolicyGenerationLog.id))
                    )
                    total_scans = int(scan_count_res.scalar() or 0)
                    avg_score = round(float(avg_score_res.scalar() or 0.0), 1)
                    total_policies = int(policy_count_res.scalar() or 0)
                    return PublicStats(
                        total_scans=total_scans,
                        total_policies_generated=total_policies,
                        avg_compliance_score=avg_score,
                    )
            except Exception as exc:
                logger.warning("Falling back to in-memory stats: %s", exc.__class__.__name__)

        total_mem = len(self._mem_scans)
        avg_mem = round(sum(self._mem_scans) / total_mem, 1) if total_mem else 0.0
        return PublicStats(
            total_scans=total_mem,
            total_policies_generated=self._mem_policies,
            avg_compliance_score=avg_mem,
        )


metrics_repo = MetricsRepository()
