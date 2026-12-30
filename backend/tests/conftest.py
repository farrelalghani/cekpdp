"""Shared pytest fixtures for CekPDP.id backend tests."""

import pytest
from httpx import ASGITransport, AsyncClient

from app.db.repository import metrics_repo
from app.main import app


@pytest.fixture(autouse=True)
def reset_in_memory_metrics():
    """Keep tests isolated by clearing in-memory cache and counters between tests."""
    metrics_repo._scan_cache.clear()
    metrics_repo._mem_scans.clear()
    metrics_repo._mem_policies = 0
    yield
    metrics_repo._scan_cache.clear()


@pytest.fixture
async def async_client():
    """Async HTTPX test client against the FastAPI app."""
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://testserver") as client:
        yield client
