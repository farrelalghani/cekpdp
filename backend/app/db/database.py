"""Async SQLAlchemy engine builder for Neon PostgreSQL."""

import logging
from urllib.parse import parse_qsl, urlencode, urlparse, urlunparse

from sqlalchemy.ext.asyncio import (
    AsyncEngine,
    AsyncSession,
    async_sessionmaker,
    create_async_engine,
)

from app.core.config import get_settings

logger = logging.getLogger(__name__)

_engine: AsyncEngine | None = None
_session_factory: async_sessionmaker[AsyncSession] | None = None


def _normalize_asyncpg_url(raw_url: str) -> tuple[str, dict[str, object]]:
    """Convert standard postgres:// Neon URL into SQLAlchemy asyncpg URL with SSL support."""
    url = raw_url.strip()
    if url.startswith("postgres://"):
        url = "postgresql+asyncpg://" + url[len("postgres://") :]
    elif url.startswith("postgresql://"):
        url = "postgresql+asyncpg://" + url[len("postgresql://") :]

    parsed = urlparse(url)
    query_pairs = dict(parse_qsl(parsed.query))
    connect_args: dict[str, object] = {}

    sslmode = query_pairs.pop("sslmode", None)
    query_pairs.pop("channel_binding", None)
    if sslmode and sslmode != "disable":
        connect_args["ssl"] = True

    clean_url = urlunparse(parsed._replace(query=urlencode(query_pairs)))
    return clean_url, connect_args


def get_session_factory() -> async_sessionmaker[AsyncSession] | None:
    """Return initialized session factory when DATABASE_URL is configured."""
    global _engine, _session_factory
    if _session_factory is not None:
        return _session_factory

    settings = get_settings()
    if not settings.database_url:
        return None

    async_url, connect_args = _normalize_asyncpg_url(settings.database_url)
    _engine = create_async_engine(
        async_url,
        pool_pre_ping=True,
        pool_size=3,
        max_overflow=2,
        connect_args=connect_args,
    )
    _session_factory = async_sessionmaker(_engine, expire_on_commit=False)
    logger.info("Async PostgreSQL engine configured.")
    return _session_factory


async def dispose_engine() -> None:
    """Cleanly dispose DB pool on shutdown."""
    global _engine, _session_factory
    if _engine is not None:
        await _engine.dispose()
    _engine = None
    _session_factory = None
