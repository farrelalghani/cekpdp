"""URL validation, SSRF protection, and domain hashing utilities."""

import hashlib
import ipaddress
import socket
from urllib.parse import urlparse, urlunparse

_ALLOWED_SCHEMES = frozenset({"http", "https"})
_BLOCKED_HOSTNAMES = frozenset({"localhost", "localhost.localdomain"})
_BLOCKED_SUFFIXES = (".local", ".localhost", ".internal", ".home.arpa")


class InvalidURLError(ValueError):
    """Raised when a submitted URL has an invalid or unsupported format."""


class SSRFBlockedError(ValueError):
    """Raised when a target URL resolves to a disallowed private/internal host."""


def validate_and_normalize_url(raw_url: str) -> str:
    """Validate URL syntax and enforce http/https without embedded credentials."""
    cleaned = raw_url.strip()
    if not cleaned:
        raise InvalidURLError("URL tidak boleh kosong.")

    if "://" not in cleaned:
        cleaned = f"https://{cleaned}"

    parsed = urlparse(cleaned)
    scheme = parsed.scheme.lower()
    if scheme not in _ALLOWED_SCHEMES:
        raise InvalidURLError("Hanya skema http:// dan https:// yang diizinkan.")

    if parsed.username or parsed.password:
        raise InvalidURLError("URL dengan kredensial (user:pass@) tidak diizinkan.")

    hostname = (parsed.hostname or "").strip().lower().rstrip(".")
    if not hostname:
        raise InvalidURLError("Nama domain pada URL tidak valid.")

    if len(hostname) > 253:
        raise InvalidURLError("Nama domain terlalu panjang.")

    # Reject ambiguous numeric-only or invalid ports early
    try:
        port = parsed.port
    except ValueError as exc:
        raise InvalidURLError("Port pada URL tidak valid.") from exc

    netloc = f"[{hostname}]" if ":" in hostname else hostname
    if port is not None:
        default_port = 443 if scheme == "https" else 80
        if port != default_port:
            netloc = f"{netloc}:{port}"

    path = parsed.path or "/"
    return urlunparse((scheme, netloc, path, parsed.params, parsed.query, ""))


def _is_disallowed_ip(ip_str: str) -> bool:
    """Return True when an IP address belongs to any non-public range."""
    addr = ipaddress.ip_address(ip_str)
    if isinstance(addr, ipaddress.IPv6Address) and addr.ipv4_mapped is not None:
        addr = addr.ipv4_mapped
    return (
        addr.is_private
        or addr.is_loopback
        or addr.is_link_local
        or addr.is_multicast
        or addr.is_reserved
        or addr.is_unspecified
    )


def assert_safe_host(hostname: str) -> None:
    """Resolve DNS records and block any private, loopback, or metadata IP."""
    host = hostname.strip().lower().rstrip(".")
    if not host:
        raise SSRFBlockedError("Nama domain tidak boleh kosong.")

    if host in _BLOCKED_HOSTNAMES or host.endswith(_BLOCKED_SUFFIXES):
        raise SSRFBlockedError("Akses ke host lokal atau jaringan internal diblokir.")

    # Fast check when hostname is already an IP literal
    try:
        ipaddress.ip_address(host)
        is_literal_ip = True
    except ValueError:
        is_literal_ip = False

    if is_literal_ip:
        if _is_disallowed_ip(host):
            raise SSRFBlockedError("Akses ke alamat IP privat atau internal diblokir.")
        return

    try:
        addr_info = socket.getaddrinfo(host, None, type=socket.SOCK_STREAM)
    except socket.gaierror as exc:
        raise SSRFBlockedError(f"Domain '{host}' tidak dapat ditemukan (DNS gagal).") from exc

    if not addr_info:
        raise SSRFBlockedError(f"Domain '{host}' tidak memiliki alamat IP yang valid.")

    for entry in addr_info:
        ip_str = entry[4][0]
        try:
            disallowed = _is_disallowed_ip(ip_str)
        except ValueError as exc:
            raise SSRFBlockedError("Resolusi alamat IP domain tidak valid.") from exc
        if disallowed:
            raise SSRFBlockedError(
                "Domain mengarah ke alamat IP privat/internal yang diblokir."
            )


def hash_domain(hostname: str) -> str:
    """Return SHA-256 hex digest of normalized hostname (Zero-PII log key)."""
    normalized = hostname.strip().lower().rstrip(".")
    return hashlib.sha256(normalized.encode("utf-8")).hexdigest()
