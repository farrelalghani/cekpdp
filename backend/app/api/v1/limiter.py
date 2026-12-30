"""Shared in-memory rate limiter (Zero-PII: client IP is never written to DB)."""

from slowapi import Limiter
from slowapi.util import get_remote_address

limiter = Limiter(key_func=get_remote_address)
