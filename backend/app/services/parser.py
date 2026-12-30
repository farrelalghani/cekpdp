"""Deterministic passive HTML parser and UU PDP / PP 33/2026 scoring rubric."""

import re
from dataclasses import dataclass, field
from typing import Literal
from urllib.parse import urljoin, urlparse

from bs4 import BeautifulSoup

RiskLevel = Literal["HIGH", "MEDIUM", "LOW"]

_PRIVACY_KEYWORDS = (
    "kebijakan privasi",
    "kebijakan-privasi",
    "privacy policy",
    "privacy-policy",
    "privacy_policy",
    "perlindungan data",
    "data pribadi",
    "privasi",
    "privacy",
    "/pdp",
)

_TRACKER_PATTERNS: tuple[tuple[str, tuple[str, ...]], ...] = (
    ("Google Analytics", ("googletagmanager.com", "google-analytics.com", "gtag(", "ga(")),
    ("Meta Pixel", ("connect.facebook.net", "fbevents.js", "fbq(")),
    ("TikTok Pixel", ("analytics.tiktok.com", "ttq.load")),
    ("Hotjar", ("static.hotjar.com", "hj(")),
    ("Microsoft Clarity", ("clarity.ms/tag", "window.clarity")),
    ("Mixpanel", ("cdn.mxpnl.com", "mixpanel.init")),
    ("PostHog", ("posthog.com", "posthog.init")),
)

_PII_INPUT_RE = re.compile(
    r"\b(email|e-mail|tel|phone|telepon|no_hp|nohp|hp|whatsapp|wa|nik|ktp|"
    r"alamat|address|nama|name|fullname|password|tanggal_lahir|birth|dob)\b",
    re.IGNORECASE,
)

_PRIVACY_CONTACT_RE = re.compile(
    r"(mailto:(?:privasi|privacy|dpo|ppdp|cs|support|admin|kontak)@[^\s\"'>]+|"
    r"\b(?:privasi|privacy|dpo|ppdp)@[a-z0-9.-]+\.[a-z]{2,})",
    re.IGNORECASE,
)

_POLICY_CLAUSE_PATTERNS: dict[str, tuple[str, ...]] = {
    "hak_subjek_data": (
        "hak subjek data",
        "akses data",
        "hapus data",
        "penghapusan",
        "tarik persetujuan",
    ),
    "retensi_data": ("retensi", "jangka waktu penyimpanan", "disimpan selama", "retention"),
    "pihak_ketiga": ("pihak ketiga", "third party", "prosesor data", "mitra"),
    "kontak_pengendali": ("dpo", "ppdp", "petugas pelindung data", "hubungi kami", "kontak"),
}

_SECURITY_HEADER_MAP: dict[str, str] = {
    "strict-transport-security": "HSTS",
    "content-security-policy": "CSP",
    "referrer-policy": "Referrer-Policy",
    "x-content-type-options": "X-Content-Type-Options",
}


@dataclass(frozen=True)
class AuditChecks:
    """Structured non-PII technical audit findings."""

    https_enabled: bool
    privacy_policy_found: bool
    privacy_policy_url: str | None
    trackers_detected: list[str]
    personal_data_forms: int
    security_headers: dict[str, bool]
    privacy_contact_found: bool
    policy_clauses_found: list[str] = field(default_factory=list)


def detect_security_headers(headers: dict[str, str]) -> dict[str, bool]:
    """Check presence of essential privacy & security HTTP response headers."""
    lower = {k.lower(): v for k, v in headers.items()}
    return {
        label: bool(lower.get(header_key, "").strip())
        for header_key, label in _SECURITY_HEADER_MAP.items()
    }


def _find_privacy_policy_link(soup: BeautifulSoup, base_url: str) -> str | None:
    """Locate the most likely Privacy Policy link from anchor tags."""
    for anchor in soup.find_all("a", href=True):
        href = anchor.get("href", "").strip()
        if not href or href.startswith(("#", "javascript:", "mailto:", "tel:")):
            continue
        text = " ".join(anchor.get_text(" ", strip=True).split()).lower()
        combined = f"{text} {href.lower()}"
        if any(keyword in combined for keyword in _PRIVACY_KEYWORDS):
            resolved = urljoin(base_url, href)
            parsed = urlparse(resolved)
            if parsed.scheme in {"http", "https"}:
                return resolved
    return None


def _detect_trackers(html: str, soup: BeautifulSoup) -> list[str]:
    """Identify common third-party analytics and ad tracking scripts."""
    script_blob_parts: list[str] = []
    for script in soup.find_all("script"):
        src = script.get("src", "")
        if src:
            script_blob_parts.append(src)
        if script.string:
            script_blob_parts.append(script.string)
    haystack = ("\n".join(script_blob_parts) + "\n" + html).lower()

    found: list[str] = []
    for tracker_name, signatures in _TRACKER_PATTERNS:
        if any(sig in haystack for sig in signatures):
            found.append(tracker_name)
    return found


def _count_personal_data_forms(soup: BeautifulSoup) -> int:
    """Count <form> elements containing inputs that appear to collect personal data."""
    count = 0
    for form in soup.find_all("form"):
        has_pii_field = False
        for field_tag in form.find_all(["input", "textarea", "select"]):
            input_type = str(field_tag.get("type", "")).lower()
            if input_type in {"hidden", "submit", "button", "reset", "search"}:
                continue
            if input_type in {"email", "tel", "password"}:
                has_pii_field = True
                break
            attrs = " ".join(
                str(field_tag.get(attr, ""))
                for attr in ("name", "id", "placeholder", "aria-label", "autocomplete")
            )
            if _PII_INPUT_RE.search(attrs):
                has_pii_field = True
                break
        if not has_pii_field:
            label_text = " ".join(
                label.get_text(" ", strip=True) for label in form.find_all("label")
            )
            if _PII_INPUT_RE.search(label_text):
                has_pii_field = True
        if has_pii_field:
            count += 1
    return count


def _detect_privacy_contact(html: str, soup: BeautifulSoup) -> bool:
    """Detect presence of a privacy/DPO/support contact email or mailto link."""
    if _PRIVACY_CONTACT_RE.search(html):
        return True
    for anchor in soup.find_all("a", href=True):
        href = anchor["href"].lower()
        if href.startswith("mailto:") and any(
            token in href
            for token in ("privasi", "privacy", "dpo", "ppdp", "cs@", "support@", "admin@")
        ):
            return True
    return False


def analyze_policy_clauses(policy_html: str) -> list[str]:
    """Deterministically check whether a fetched Privacy Policy page covers key UU PDP clauses."""
    soup = BeautifulSoup(policy_html, "html.parser")
    text = " ".join(soup.get_text(" ", strip=True).split()).lower()
    matched: list[str] = []
    for clause_key, patterns in _POLICY_CLAUSE_PATTERNS.items():
        if any(pat in text for pat in patterns):
            matched.append(clause_key)
    return matched


def calculate_compliance_score(checks: AuditChecks) -> tuple[int, RiskLevel]:
    """Compute a transparent 0-100 UU PDP readiness score and risk level."""
    score = 0

    if checks.https_enabled:
        score += 25

    if checks.privacy_policy_found:
        score += 30
        if checks.policy_clauses_found:
            score += min(len(checks.policy_clauses_found) * 2, 5)

    present_headers = sum(1 for present in checks.security_headers.values() if present)
    score += round((present_headers / len(_SECURITY_HEADER_MAP)) * 15)

    if checks.privacy_contact_found:
        score += 10

    # Transparency & risk balance (20 pts baseline, penalized when PII/trackers lack policy)
    transparency = 20
    if checks.trackers_detected and not checks.privacy_policy_found:
        transparency -= 10
    if checks.personal_data_forms > 0 and not checks.privacy_policy_found:
        transparency -= 10
    if len(checks.trackers_detected) >= 3 and not checks.privacy_policy_found:
        transparency -= 5
    score += max(transparency, 0)

    bounded = max(0, min(100, score))
    if bounded >= 75:
        risk_level: RiskLevel = "LOW"
    elif bounded >= 45:
        risk_level = "MEDIUM"
    else:
        risk_level = "HIGH"
    return bounded, risk_level


def parse_html_audit(
    *,
    html: str,
    headers: dict[str, str],
    base_url: str,
    https_enabled: bool,
    policy_clauses_found: list[str] | None = None,
) -> tuple[AuditChecks, int, RiskLevel]:
    """Run full deterministic passive audit against fetched HTML and response headers."""
    soup = BeautifulSoup(html, "html.parser")
    privacy_url = _find_privacy_policy_link(soup, base_url)
    checks = AuditChecks(
        https_enabled=https_enabled,
        privacy_policy_found=privacy_url is not None,
        privacy_policy_url=privacy_url,
        trackers_detected=_detect_trackers(html, soup),
        personal_data_forms=_count_personal_data_forms(soup),
        security_headers=detect_security_headers(headers),
        privacy_contact_found=_detect_privacy_contact(html, soup),
        policy_clauses_found=list(policy_clauses_found or []),
    )
    score, risk_level = calculate_compliance_score(checks)
    return checks, score, risk_level


def build_deterministic_audit_narrative(
    checks: AuditChecks,
    score: int,
    risk_level: RiskLevel,
) -> tuple[str, list[str]]:
    """Build reliable Indonesian summary and recommendations without requiring an LLM."""
    risk_label = {
        "LOW": "relatif siap menghadapi kewajiban dasar UU PDP & PP 33/2026",
        "MEDIUM": "memiliki fondasi dasar, namun masih ada celah kepatuhan penting",
        "HIGH": "memerlukan perbaikan mendesak agar sesuai kaidah UU PDP & PP 33/2026",
    }[risk_level]

    summary_parts = [f"Skor kesiapan awal website berada di {score}/100 ({risk_label})."]
    if not checks.https_enabled:
        summary_parts.append(
            "Koneksi belum menggunakan HTTPS sehingga data pengunjung berisiko tidak terenkripsi."
        )
    if not checks.privacy_policy_found:
        summary_parts.append("Tautan Kebijakan Privasi belum terdeteksi di halaman utama.")
    if checks.trackers_detected:
        tracker_list = ", ".join(checks.trackers_detected)
        summary_parts.append(f"Terdeteksi skrip pelacak pihak ketiga ({tracker_list}).")
    if checks.personal_data_forms > 0:
        summary_parts.append(
            f"Ditemukan {checks.personal_data_forms} formulir yang berpotensi "
            "mengumpulkan data pribadi."
        )

    recommendations: list[str] = []
    if not checks.https_enabled:
        recommendations.append(
            "Aktifkan sertifikat SSL/TLS (HTTPS) dan alihkan seluruh trafik HTTP ke HTTPS."
        )
    if not checks.privacy_policy_found:
        recommendations.append(
            "Tambahkan halaman Kebijakan Privasi berbahasa Indonesia yang mudah "
            "ditemukan di footer website."
        )
    if checks.trackers_detected:
        tracker_names = ", ".join(checks.trackers_detected)
        recommendations.append(
            f"Cantumkan penjelasan penggunaan tracker ({tracker_names}) "
            "serta opsi persetujuan cookie."
        )
    if checks.personal_data_forms > 0:
        recommendations.append(
            "Tambahkan pemberitahuan tujuan pengumpulan data dan checkbox persetujuan "
            "yang tidak tercentang otomatis di dekat formulir."
        )
    missing_headers = [name for name, present in checks.security_headers.items() if not present]
    if missing_headers:
        header_names = ", ".join(missing_headers)
        recommendations.append(
            f"Pasang HTTP security header yang belum ada ({header_names}) "
            "untuk memperkuat keamanan transmisi."
        )
    if not checks.privacy_contact_found:
        recommendations.append(
            "Sediakan kontak resmi (misal email privasi@domainanda.id) untuk hak akses "
            "dan penghapusan data subjek data."
        )
    if not recommendations:
        recommendations.append(
            "Lakukan tinjauan berkala minimal 6 bulan sekali terhadap ROPA (Pasal 74) "
            "dan vendor pihak ketiga Anda."
        )

    return " ".join(summary_parts), recommendations[:5]
