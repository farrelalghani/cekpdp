"""Integration tests for stateless Privacy Policy generator & PP 33/2026 assessment API."""

from app.services.llm_client import LLMResult


class _RecordingLLMClient:
    def __init__(self):
        self.captured_prompts: list[str] = []

    async def generate(self, prompt: str, **_kwargs):
        self.captured_prompts.append(prompt)
        return None


async def test_generate_policy_stateless_and_zero_pii_to_llm(async_client, monkeypatch):
    recorder = _RecordingLLMClient()
    monkeypatch.setattr("app.api.v1.policy._get_llm_client", lambda: recorder)

    resp = await async_client.post(
        "/api/v1/generate-policy",
        json={
            "business_name": "Kedai Kopi Rahasia",
            "website_url": "https://kopirahasia.id",
            "business_category": "UMKM_RETAIL",
            "data_collected": ["Nama", "Email", "Nomor WhatsApp"],
            "third_party_services": ["Google Analytics"],
            "contact_email": "owner-rahasia@kopirahasia.id",
        },
    )
    assert resp.status_code == 200
    data = resp.json()
    assert "Kedai Kopi Rahasia" in data["markdown_content"]
    assert "owner-rahasia@kopirahasia.id" in data["markdown_content"]
    assert "<h1>Kebijakan Privasi Kedai Kopi Rahasia</h1>" in data["html_content"]
    assert data["generated_at"].endswith("Z")

    # Verify raw PII never appeared in prompt sent to LLM
    assert len(recorder.captured_prompts) == 1
    sent_prompt = recorder.captured_prompts[0]
    assert "Kedai Kopi Rahasia" not in sent_prompt
    assert "owner-rahasia@kopirahasia.id" not in sent_prompt
    assert "{{BUSINESS_NAME}}" in sent_prompt


async def test_generate_policy_sanitizes_xss_from_llm_output(async_client, monkeypatch):
    class _MaliciousLLMClient:
        async def generate(self, _prompt: str, **_kwargs):
            return LLMResult(
                text=(
                    "# Kebijakan Privasi {{BUSINESS_NAME}}\n\n"
                    "<script>alert('xss')</script>\n"
                    "Kontak: {{CONTACT_EMAIL}} di {{WEBSITE_URL}}"
                ),
                provider="groq",
                latency_ms=120,
            )

    monkeypatch.setattr("app.api.v1.policy._get_llm_client", lambda: _MaliciousLLMClient())

    resp = await async_client.post(
        "/api/v1/generate-policy",
        json={
            "business_name": "Toko Aman",
            "website_url": "https://tokoaman.id",
            "business_category": "UMKM_RETAIL",
            "data_collected": ["Email"],
            "third_party_services": [],
            "contact_email": "privasi@tokoaman.id",
        },
    )
    assert resp.status_code == 200
    body = resp.json()
    assert body["llm_provider"] == "groq"
    assert "<script" not in body["html_content"].lower()


async def test_assess_endpoint_returns_triggers_and_drafts(async_client):
    resp = await async_client.post(
        "/api/v1/assess",
        json={
            "organization_label": "Startup AI Edukasi",
            "uses_ai_ml_profiling": True,
            "processes_specific_data": False,
            "has_privacy_policy": True,
            "has_consent_mechanism": True,
        },
    )
    assert resp.status_code == 200
    body = resp.json()
    assert body["requires_dpia"] is True
    assert body["readiness_score"] == 25
    assert "Startup AI Edukasi" in body["ropa_markdown"]
    assert "3 × 24 Jam" in body["incident_notice_markdown"]
