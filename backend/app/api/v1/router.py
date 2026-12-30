"""Aggregated API v1 router."""

from fastapi import APIRouter

from app.api.v1 import assess, health, policy, scan

api_router = APIRouter(prefix="/api/v1")
api_router.include_router(health.router)
api_router.include_router(scan.router)
api_router.include_router(policy.router)
api_router.include_router(assess.router)
