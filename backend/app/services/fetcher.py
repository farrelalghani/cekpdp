"""SSRF-safe, size-bounded asynchronous HTTP fetcher for passive website audits."""

from dataclasses import dataclass
from urllib.parse import urljoin, urlparse

import httpx

from app.core.config import get_settings
from app.core.security import (
    InvalidURLError,
    SSRFBlockedError,
    assert_safe_host,
    validate_and_normalize_url,
)

_USER_AGENT = "CekPDPBot/1.0 (+https://cekpdp.id; Passive UU PDP Compliance Scanner)"
_REDIRECT_STATUSES = frozenset({301, 302, 303, 307, 308})


class FetchError(RuntimeError):
    """Raised when a remote public website cannot be fetched safely."""


@dataclass(frozen=True)
class FetchResult:
    """Immutable snapshot of a safely fetched public web page."""

    final_url: str
    target_host: str
    status_code: int
    headers: dict[str, str]
    html: str
    https_enabled: bool


async def _read_bounded_body(response: httpx.Response, max_bytes: int) -> bytes:
    """Stream response body and stop reading once max_bytes is reached."""
    chunks: list[bytes] = []
    total = 0
    async for chunk in response.aiter_bytes():
        remaining = max_bytes - total
        if remaining <= 0:
            break
        chunks.append(chunk[:remaining])
        total += min(len(chunk), remaining)
        if total >= max_bytes:
            break
    return b"".join(chunks)


def _decode_body(raw: bytes, encoding: str | None) -> str:
    """Decode HTML bytes safely with UTF-8 fallback."""
    candidates = [encoding, "utf-8", "latin-1"]
    for enc in candidates:
        if not enc:
            continue
        try:
            return raw.decode(enc, errors="replace")
        except LookupError:
            continue
    return raw.decode("utf-8", errors="replace")


async def fetch_public_page(
    raw_url: str,
    *,
    timeout_seconds: float | None = None,
    max_bytes: int | None = None,
    max_redirects: int | None = None,
) -> FetchResult:
    """Validate URL, enforce anti-SSRF on every redirect hop, and return bounded HTML."""
    settings = get_settings()
    timeout = timeout_seconds if timeout_seconds is not None else settings.scan_timeout_seconds
    byte_limit = max_bytes if max_bytes is not None else settings.max_response_bytes
    redirect_limit = max_redirects if max_redirects is not None else settings.max_redirects

    current_url = validate_and_normalize_url(raw_url)
    visited: set[str] = set()

    async with httpx.AsyncClient(
        timeout=httpx.Timeout(timeout),
        follow_redirects=False,
        headers={
            "User-Agent": _USER_AGENT,
            "Accept": "text/html,application/xhtml+xml;q=0.9,*/*;q=0.1",
            "Accept-Language": "id-ID,id;q=0.9,en;q=0.8",
        },
    ) as client:
        for _ in range(redirect_limit + 1):
            parsed = urlparse(current_url)
            hostname = (parsed.hostname or "").lower().rstrip(".")
            assert_safe_host(hostname)

            if current_url in visited:
                raise FetchError("Terdeteksi pengalihan (redirect) melingkar pada URL target.")
            visited.add(current_url)

            try:
                async with client.stream("GET", current_url) as response:
                    if response.status_code in _REDIRECT_STATUSES:
                        location = response.headers.get("location")
                        if not location:
                            raise FetchError("Respons pengalihan tidak memiliki header Location.")
                        next_url = urljoin(current_url, location)
                        current_url = validate_and_normalize_url(next_url)
                        continue

                    raw_bytes = await _read_bounded_body(response, byte_limit)
                    html = _decode_body(raw_bytes, response.encoding)
                    lower_headers = {k.lower(): v for k, v in response.headers.items()}
                    return FetchResult(
                        final_url=current_url,
                        target_host=hostname,
                        status_code=response.status_code,
                        headers=lower_headers,
                        html=html,
                        https_enabled=parsed.scheme.lower() == "https",
                    )
            except (SSRFBlockedError, InvalidURLError):
                raise
            except httpx.TimeoutException as exc:
                raise FetchError("Waktu koneksi ke website target habis (timeout).") from exc
            except httpx.RequestError as exc:
                raise FetchError(
                    "Gagal menghubungi website target. Pastikan domain aktif."
                ) from exc

    raise FetchError("Terlalu banyak pengalihan (redirect) pada URL target.")
