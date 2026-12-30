"""Multi-provider LLM client with strict timeouts, fallback chain, and optional Langfuse trace."""

import json
import logging
import re
import time
from dataclasses import dataclass
from typing import Any

import httpx

from app.core.config import get_settings

logger = logging.getLogger(__name__)

_JSON_FENCE_RE = re.compile(r"```(?:json)?\s*(\{.*?\})\s*```", re.DOTALL | re.IGNORECASE)


@dataclass(frozen=True)
class LLMResult:
    """Normalized LLM output with provider attribution and latency."""

    text: str
    provider: str
    latency_ms: int


def _extract_json_object(raw_text: str) -> dict[str, Any] | None:
    """Extract a JSON object from raw or fenced LLM text."""
    candidate = raw_text.strip()
    fence_match = _JSON_FENCE_RE.search(candidate)
    if fence_match:
        candidate = fence_match.group(1)
    try:
        parsed = json.loads(candidate)
        return parsed if isinstance(parsed, dict) else None
    except json.JSONDecodeError:
        start = candidate.find("{")
        end = candidate.rfind("}")
        if start != -1 and end > start:
            try:
                parsed = json.loads(candidate[start : end + 1])
                return parsed if isinstance(parsed, dict) else None
            except json.JSONDecodeError:
                return None
        return None


def _emit_langfuse_trace(
    *,
    name: str,
    provider: str,
    latency_ms: int,
    metadata: dict[str, Any],
) -> None:
    """Optionally send non-PII observability metadata to Langfuse REST API."""
    settings = get_settings()
    if not (settings.langfuse_public_key and settings.langfuse_secret_key):
        return
    try:
        import base64
        import uuid

        token = base64.b64encode(
            f"{settings.langfuse_public_key}:{settings.langfuse_secret_key}".encode()
        ).decode()
        payload = {
            "batch": [
                {
                    "id": str(uuid.uuid4()),
                    "type": "trace-create",
                    "timestamp": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
                    "body": {
                        "id": str(uuid.uuid4()),
                        "name": name,
                        "metadata": {
                            **metadata,
                            "provider": provider,
                            "latency_ms": latency_ms,
                        },
                    },
                }
            ]
        }
        httpx.post(
            f"{settings.langfuse_host.rstrip('/')}/api/public/ingestion",
            headers={"Authorization": f"Basic {token}"},
            json=payload,
            timeout=2.5,
        )
    except Exception:
        # Observability must never break user-facing responses.
        logger.debug("Langfuse trace skipped due to network or config error.")


class LLMClient:
    """Zero-cost friendly LLM adapter: Gemini -> Groq -> OpenRouter -> deterministic fallback."""

    async def _call_gemini(self, prompt: str, *, json_mode: bool) -> str:
        settings = get_settings()
        if not settings.gemini_api_key:
            raise RuntimeError("GEMINI_API_KEY not configured")
        url = (
            f"https://generativelanguage.googleapis.com/v1beta/models/"
            f"{settings.gemini_model}:generateContent"
        )
        generation_config: dict[str, Any] = {"temperature": 0.2, "maxOutputTokens": 900}
        if json_mode:
            generation_config["responseMimeType"] = "application/json"
        body = {
            "contents": [{"parts": [{"text": prompt}]}],
            "generationConfig": generation_config,
        }
        async with httpx.AsyncClient(timeout=settings.llm_timeout_seconds) as client:
            resp = await client.post(
                url,
                params={"key": settings.gemini_api_key},
                json=body,
            )
            resp.raise_for_status()
            data = resp.json()
            candidates = data.get("candidates") or []
            if not candidates:
                raise RuntimeError("Gemini returned no candidates")
            parts = candidates[0].get("content", {}).get("parts") or []
            text = "".join(str(p.get("text", "")) for p in parts).strip()
            if not text:
                raise RuntimeError("Gemini returned empty text")
            return text

    async def _call_openai_compat(
        self,
        *,
        endpoint: str,
        api_key: str,
        model: str,
        prompt: str,
        json_mode: bool,
    ) -> str:
        settings = get_settings()
        body: dict[str, Any] = {
            "model": model,
            "temperature": 0.2,
            "max_tokens": 900,
            "messages": [{"role": "user", "content": prompt}],
        }
        if json_mode:
            body["response_format"] = {"type": "json_object"}
        async with httpx.AsyncClient(timeout=settings.llm_timeout_seconds) as client:
            resp = await client.post(
                endpoint,
                headers={"Authorization": f"Bearer {api_key}"},
                json=body,
            )
            resp.raise_for_status()
            data = resp.json()
            choices = data.get("choices") or []
            if not choices:
                raise RuntimeError("Provider returned no choices")
            text = str(choices[0].get("message", {}).get("content", "")).strip()
            if not text:
                raise RuntimeError("Provider returned empty text")
            return text

    async def generate(
        self,
        prompt: str,
        *,
        trace_name: str,
        json_mode: bool = False,
        metadata: dict[str, Any] | None = None,
    ) -> LLMResult | None:
        """Run fallback chain and return None if all providers fail or are unconfigured."""
        settings = get_settings()
        start = time.perf_counter()

        providers: list[tuple[str, Any]] = []
        if settings.gemini_api_key:
            providers.append(("gemini", lambda: self._call_gemini(prompt, json_mode=json_mode)))
        if settings.groq_api_key:
            providers.append(
                (
                    "groq",
                    lambda: self._call_openai_compat(
                        endpoint="https://api.groq.com/openai/v1/chat/completions",
                        api_key=settings.groq_api_key or "",
                        model=settings.groq_model,
                        prompt=prompt,
                        json_mode=json_mode,
                    ),
                )
            )
        if settings.openrouter_api_key:
            providers.append(
                (
                    "openrouter",
                    lambda: self._call_openai_compat(
                        endpoint="https://openrouter.ai/api/v1/chat/completions",
                        api_key=settings.openrouter_api_key or "",
                        model=settings.openrouter_model,
                        prompt=prompt,
                        json_mode=json_mode,
                    ),
                )
            )

        for provider_name, caller in providers:
            try:
                text = await caller()
                latency_ms = int((time.perf_counter() - start) * 1000)
                _emit_langfuse_trace(
                    name=trace_name,
                    provider=provider_name,
                    latency_ms=latency_ms,
                    metadata=metadata or {},
                )
                return LLMResult(text=text, provider=provider_name, latency_ms=latency_ms)
            except Exception as exc:
                logger.warning(
                    "LLM provider '%s' failed: %s", provider_name, exc.__class__.__name__
                )

        return None

    async def generate_audit_narrative(
        self,
        *,
        target_host: str,
        score: int,
        risk_level: str,
        checks_summary: dict[str, Any],
    ) -> tuple[str, list[str], str] | None:
        """Generate friendly Indonesian audit summary and recommendations from non-PII JSON."""
        prompt = (
            "Anda adalah asisten edukasi kepatuhan UU No. 27/2022 (UU PDP) "
            "dan PP 33/2026 di Indonesia.\n"
            "Berdasarkan ringkasan temuan teknis NON-PII berikut, buat ringkasan "
            "audit singkat (2-3 kalimat) dan 3 hingga 5 rekomendasi perbaikan konkret "
            "dalam Bahasa Indonesia yang mudah dipahami UMKM.\n"
            "Jangan mengklaim memberi nasihat hukum resmi.\n"
            "Kembalikan HANYA objek JSON valid dengan format:\n"
            '{"ai_summary": "...", "recommendations": ["...", "...", "..."]}\n\n'
            f"Target host: {target_host}\n"
            f"Skor deterministik: {score}/100 ({risk_level})\n"
            f"Temuan teknis: {json.dumps(checks_summary, ensure_ascii=False)}"
        )
        result = await self.generate(
            prompt,
            trace_name="cekpdp_scan_audit",
            json_mode=True,
            metadata={"score": score, "risk_level": risk_level},
        )
        if result is None:
            return None

        parsed = _extract_json_object(result.text)
        if not parsed:
            return None
        summary = parsed.get("ai_summary")
        recs = parsed.get("recommendations")
        if not isinstance(summary, str) or not summary.strip():
            return None
        if not isinstance(recs, list):
            return None
        clean_recs = [str(item).strip() for item in recs if str(item).strip()][:5]
        if not clean_recs:
            return None
        return summary.strip(), clean_recs, result.provider
