"""Integration tests for /health, /stats, and /scan API v1 endpoints."""

from app.services.audit_graph import build_audit_graph
from app.services.fetcher import FetchResult


class _FakeLLMClient:
    def __init__(self, output):
        self._output = output

    async def generate_audit_narrative(self, **_kwargs):
        return self._output


async def test_health_endpoint(async_client):
    resp = await async_client.get("/api/v1/health")
    assert resp.status_code == 200
    assert resp.json() == {"status": "ok", "version": "1.0.0"}


async def test_scan_blocks_ssrf_targets(async_client):
    for target in (
        "http://localhost:8000",
        "http://127.0.0.1/admin",
        "http://169.254.169.254/latest",
    ):
        resp = await async_client.post("/api/v1/scan", json={"url": target})
        assert resp.status_code == 400
        assert "diblokir" in resp.json()["detail"].lower()


async def test_scan_rejects_invalid_scheme(async_client):
    resp = await async_client.post("/api/v1/scan", json={"url": "file:///etc/passwd"})
    assert resp.status_code == 422


async def test_scan_success_with_mocked_fetch_and_llm(async_client, monkeypatch):
    async def fake_fetch(url: str, **_kwargs) -> FetchResult:
        return FetchResult(
            final_url=url,
            target_host="contoh-umkm.id",
            status_code=200,
            headers={"strict-transport-security": "max-age=31536000"},
            html="""
            <html>
              <head><script src="https://www.googletagmanager.com/gtag/js"></script></head>
              <body>
                <form><input type="email" name="email" /></form>
              </body>
            </html>
            """,
            https_enabled=True,
        )

    monkeypatch.setattr("app.services.audit_graph.fetch_public_page", fake_fetch)
    monkeypatch.setattr(
        "app.api.v1.scan._get_compiled_graph",
        lambda: build_audit_graph(
            _FakeLLMClient(
                (
                    "Website sudah HTTPS namun belum memiliki Kebijakan Privasi.",
                    [
                        "Tambahkan tautan Kebijakan Privasi.",
                        "Jelaskan tracker Google Analytics.",
                        "Sediakan kontak DPO.",
                    ],
                    "gemini",
                )
            )
        ),
    )

    resp = await async_client.post("/api/v1/scan", json={"url": "https://contoh-umkm.id"})
    assert resp.status_code == 200
    body = resp.json()
    assert body["target_host"] == "contoh-umkm.id"
    assert body["checks"]["https_enabled"] is True
    assert body["checks"]["privacy_policy_found"] is False
    assert "Google Analytics" in body["checks"]["trackers_detected"]
    assert body["checks"]["personal_data_forms"] == 1
    assert body["llm_provider"] == "gemini"
    assert body["cached"] is False

    # Second request hits 24h TTL cache
    resp_cached = await async_client.post("/api/v1/scan", json={"url": "https://contoh-umkm.id"})
    assert resp_cached.status_code == 200
    assert resp_cached.json()["cached"] is True

    stats = await async_client.get("/api/v1/stats")
    assert stats.status_code == 200
    assert stats.json()["total_scans"] == 1


async def test_scan_falls_back_gracefully_when_llm_unavailable(async_client, monkeypatch):
    async def fake_fetch(url: str, **_kwargs) -> FetchResult:
        return FetchResult(
            final_url=url,
            target_host="umkm-fallback.id",
            status_code=200,
            headers={},
            html="<html><body><a href='/privacy-policy'>Privacy Policy</a></body></html>",
            https_enabled=True,
        )

    monkeypatch.setattr("app.services.audit_graph.fetch_public_page", fake_fetch)
    monkeypatch.setattr(
        "app.api.v1.scan._get_compiled_graph",
        lambda: build_audit_graph(_FakeLLMClient(None)),
    )

    resp = await async_client.post("/api/v1/scan", json={"url": "https://umkm-fallback.id"})
    assert resp.status_code == 200
    body = resp.json()
    assert body["llm_provider"] == "deterministic_template"
    assert len(body["recommendations"]) >= 1
