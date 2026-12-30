"""Structured logging with automatic PII scrubbing (UU PDP compliance)."""

import logging
import re

_EMAIL_RE = re.compile(r"\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b")
_ID_PHONE_RE = re.compile(r"(?:\+62|62|0)8[1-9][0-9\-\s]{6,13}")
_NIK_RE = re.compile(r"\b\d{16}\b")


def scrub_pii(text: str) -> str:
    """Redact emails, Indonesian mobile numbers, and 16-digit NIK-like sequences."""
    redacted = _EMAIL_RE.sub("[EMAIL_REDACTED]", text)
    redacted = _ID_PHONE_RE.sub("[PHONE_REDACTED]", redacted)
    redacted = _NIK_RE.sub("[NIK_REDACTED]", redacted)
    return redacted


class PIIScrubbingFilter(logging.Filter):
    """Logging filter ensuring PII never leaks into stdout or log aggregators."""

    def filter(self, record: logging.LogRecord) -> bool:
        if isinstance(record.msg, str):
            record.msg = scrub_pii(record.msg)
        if record.args:
            record.args = tuple(
                scrub_pii(arg) if isinstance(arg, str) else arg for arg in record.args
            )
        return True


def configure_logging(level: int = logging.INFO) -> None:
    """Configure root logger with PII scrubbing filter."""
    handler = logging.StreamHandler()
    handler.setFormatter(
        logging.Formatter("%(asctime)s %(levelname)s [%(name)s] %(message)s")
    )
    handler.addFilter(PIIScrubbingFilter())
    root = logging.getLogger()
    root.handlers = [handler]
    root.setLevel(level)
