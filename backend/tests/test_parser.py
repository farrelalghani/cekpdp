"""Unit tests for deterministic passive HTML parser and UU PDP scoring rubric."""

from app.services.parser import (
    analyze_policy_clauses,
    build_deterministic_audit_narrative,
    parse_html_audit,
)

COMPLIANT_HTML = """
<!doctype html>
<html lang="id">
<head><title>Toko Patuh</title></head>
<body>
  <main><h1>Selamat datang</h1></main>
  <footer>
    <a href="/kebijakan-privasi">Kebijakan Privasi</a>
    <a href="mailto:privasi@tokopatuh.id">Hubungi Privasi</a>
  </footer>
</body>
</html>
"""

TRACKER_HEAVY_HTML = """
<!doctype html>
<html>
<head>
  <script src="https://www.googletagmanager.com/gtag/js?id=G-12345"></script>
  <script>fbq('init', '999999');</script>
  <script src="https://analytics.tiktok.com/i18n/pixel/events.js"></script>
</head>
<body>
  <form action="/daftar">
    <input type="text" name="nama" placeholder="Nama lengkap" />
    <input type="email" name="email" placeholder="Email" />
    <input type="tel" name="whatsapp" placeholder="No WhatsApp" />
    <button type="submit">Kirim</button>
  </form>
</body>
</html>
"""


def test_compliant_site_scores_high():
    headers = {
        "strict-transport-security": "max-age=31536000",
        "content-security-policy": "default-src 'self'",
        "referrer-policy": "strict-origin-when-cross-origin",
        "x-content-type-options": "nosniff",
    }
    checks, score, risk = parse_html_audit(
        html=COMPLIANT_HTML,
        headers=headers,
        base_url="https://tokopatuh.id/",
        https_enabled=True,
        policy_clauses_found=["hak_subjek_data", "retensi_data", "kontak_pengendali"],
    )
    assert checks.https_enabled is True
    assert checks.privacy_policy_found is True
    assert checks.privacy_policy_url == "https://tokopatuh.id/kebijakan-privasi"
    assert checks.privacy_contact_found is True
    assert checks.trackers_detected == []
    assert checks.personal_data_forms == 0
    assert score >= 90
    assert risk == "LOW"


def test_tracker_and_form_without_policy_scores_high_risk():
    checks, score, risk = parse_html_audit(
        html=TRACKER_HEAVY_HTML,
        headers={},
        base_url="http://toko-kurang.id/",
        https_enabled=False,
    )
    assert checks.https_enabled is False
    assert checks.privacy_policy_found is False
    assert "Google Analytics" in checks.trackers_detected
    assert "Meta Pixel" in checks.trackers_detected
    assert "TikTok Pixel" in checks.trackers_detected
    assert checks.personal_data_forms == 1
    assert score < 45
    assert risk == "HIGH"

    summary, recommendations = build_deterministic_audit_narrative(checks, score, risk)
    assert "perbaikan mendesak" in summary.lower()
    assert 3 <= len(recommendations) <= 5


def test_analyze_policy_clauses_detects_key_sections():
    policy_html = """
    <html><body>
      <h2>Hak Subjek Data</h2>
      <p>Anda dapat meminta akses data dan penghapusan data pribadi Anda.</p>
      <h2>Retensi Data</h2>
      <p>Data disimpan selama 24 bulan.</p>
      <h2>Pihak Ketiga</h2>
      <p>Kami bekerja sama dengan prosesor data resmi.</p>
      <h2>Kontak DPO</h2>
      <p>Hubungi kami di dpo@contoh.id.</p>
    </body></html>
    """
    clauses = analyze_policy_clauses(policy_html)
    assert set(clauses) == {
        "hak_subjek_data",
        "retensi_data",
        "pihak_ketiga",
        "kontak_pengendali",
    }
