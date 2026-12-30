"""SQLAlchemy ORM models matching migrations/001_initial_schema.sql (Zero PII)."""

import uuid
from datetime import UTC, datetime

from sqlalchemy import Boolean, CheckConstraint, DateTime, Integer, String
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column


class Base(DeclarativeBase):
    """Declarative base for Zero-PII metric tables."""


class ScanLog(Base):
    """Anonymous website scan aggregate record (domain stored strictly as SHA-256 hash)."""

    __tablename__ = "scan_logs"
    __table_args__ = (
        CheckConstraint("compliance_score BETWEEN 0 AND 100", name="ck_scan_logs_score_range"),
    )

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    domain_hash: Mapped[str] = mapped_column(String(64), nullable=False, index=True)
    has_https: Mapped[bool] = mapped_column(Boolean, nullable=False)
    has_privacy_policy: Mapped[bool] = mapped_column(Boolean, nullable=False)
    trackers_count: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    forms_detected: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    compliance_score: Mapped[int] = mapped_column(Integer, nullable=False)
    risk_level: Mapped[str] = mapped_column(String(20), nullable=False)
    processing_ms: Mapped[int] = mapped_column(Integer, nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        default=lambda: datetime.now(UTC),
        index=True,
    )


class PolicyGenerationLog(Base):
    """Anonymous counter for privacy policy generations (zero business or email data)."""

    __tablename__ = "policy_generation_logs"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    business_category: Mapped[str] = mapped_column(String(50), nullable=False)
    llm_provider: Mapped[str] = mapped_column(String(30), nullable=False)
    processing_ms: Mapped[int] = mapped_column(Integer, nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        default=lambda: datetime.now(UTC),
    )
