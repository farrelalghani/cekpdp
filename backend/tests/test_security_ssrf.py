"""Tests for URL validation, SSRF protection, domain hashing, and redirect safety."""

import pytest

from app.core.logging import scrub_pii
from app.core.security import (
    InvalidURLError,
    SSRFBlockedError,
    assert_safe_host,
    hash_domain,
    validate_and_normalize_url,
)


@pytest.mark.parametrize(
    "raw_url,expected",
    [
        ("contoh-umkm.id", "https://contoh-umkm.id/"),
        ("HTTPS://Contoh-UMKM.ID/toko", "https://contoh-umkm.id/toko"),
        ("http://example.com:80/page", "http://example.com/page"),
        ("https://example.com:8443/a?b=1#frag", "https://example.com:8443/a?b=1"),
    ],
)
def test_validate_and_normalize_valid_urls(raw_url: str, expected: str):
    assert validate_and_normalize_url(raw_url) == expected


@pytest.mark.parametrize(
    "bad_url",
    [
        "",
        "   ",
        "file:///etc/passwd",
        "ftp://example.com/file",
        "javascript:alert(1)",
        "https://user:pass@example.com/",
        "https://",
    ],
)
def test_validate_rejects_invalid_or_dangerous_urls(bad_url: str):
    with pytest.raises(InvalidURLError):
        validate_and_normalize_url(bad_url)


@pytest.mark.parametrize(
    "blocked_host",
    [
        "localhost",
        "sub.local",
        "service.internal",
        "127.0.0.1",
        "10.0.0.1",
        "172.16.0.5",
        "192.168.1.1",
        "169.254.169.254",
        "::1",
        "::ffff:127.0.0.1",
        "0.0.0.0",
    ],
)
def test_assert_safe_host_blocks_private_and_local_targets(blocked_host: str):
    with pytest.raises(SSRFBlockedError):
        assert_safe_host(blocked_host)


def test_assert_safe_host_blocks_dns_resolving_to_private_ip(monkeypatch):
    def fake_getaddrinfo(_host, _port, type=0):
        return [(2, 1, 6, "", ("169.254.169.254", 0))]

    monkeypatch.setattr("app.core.security.socket.getaddrinfo", fake_getaddrinfo)
    with pytest.raises(SSRFBlockedError):
        assert_safe_host("evil-rebind.example.com")


def test_hash_domain_is_consistent_and_lowercase():
    assert hash_domain("Contoh.ID.") == hash_domain("contoh.id")
    assert len(hash_domain("contoh.id")) == 64
    assert "contoh" not in hash_domain("contoh.id")


def test_scrub_pii_redacts_email_phone_and_nik():
    sample = "Hubungi budi@contoh.id atau 081234567890 dengan NIK 3273012345678901"
    redacted = scrub_pii(sample)
    assert "budi@contoh.id" not in redacted
    assert "081234567890" not in redacted
    assert "3273012345678901" not in redacted
    assert "[EMAIL_REDACTED]" in redacted
    assert "[PHONE_REDACTED]" in redacted
    assert "[NIK_REDACTED]" in redacted
