"""Deterministic 12-point PP 33/2026 readiness evaluator and ROPA / 3x24h draft generator."""

from dataclasses import dataclass
from datetime import UTC, datetime


@dataclass(frozen=True)
class AssessmentResult:
    """Structured output of the 12-point PP 33/2026 assessment."""

    readiness_score: int
    risk_level: str
    has_specific_data: bool
    requires_dpia: bool
    requires_dpo: bool
    action_items: list[str]
    ropa_markdown: str
    incident_notice_markdown: str


def _build_ropa_draft(organization_label: str, answers: dict[str, bool], date_str: str) -> str:
    data_class = (
        "Data Pribadi Umum & Spesifik"
        if answers.get("processes_specific_data")
        else "Data Pribadi Umum"
    )
    ai_note = (
        "Ya (Wajib DPIA Pasal 120–122 PP 33/2026)"
        if answers.get("uses_ai_ml_profiling")
        else "Tidak"
    )
    processor_note = (
        "Ada — wajib perjanjian tertulis (Pasal 14)"
        if answers.get("uses_third_party_processors")
        else "Tidak ada"
    )
    return f"""# Draf ROPA — Daftar Aktivitas Pemrosesan Data (Pasal 74 PP 33/2026)

**Pengendali Data:** {organization_label}  
**Tanggal Penyusunan:** {date_str}  
**Status:** Draf Edukasi Awal (Lengkapi sesuai operasional nyata)

| No | Aktivitas Pemrosesan | Kategori Subjek Data | Klasifikasi Data | Dasar Hukum (Pasal 20) | Pihak Ketiga / Prosesor | Pemrosesan AI/ML | Retensi | Pengamanan Teknis |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| 1 | Formulir kontak & layanan pelanggan | Pengunjung / Pelanggan | {data_class} | Persetujuan eksplisit / Kontrak | {processor_note} | {ai_note} | Maks. 24 bulan | HTTPS/TLS, RBAC, Backup terenkripsi |
| 2 | Transaksi & administrasi usaha | Pelanggan / Mitra | Data Umum | Pelaksanaan Kontrak / Kewajiban Hukum | Payment gateway / logistik | Tidak | Sesuai aturan pajak | Enkripsi transmisi & audit log |
| 3 | Analitik & pemasaran digital | Pengunjung situs | Data teknis/cookie | Persetujuan cookie (opt-in) | Penyedia analitik/iklan | {ai_note} | Maks. 12–14 bulan | Minimisasi & anonimisasi IP |

---
*Catatan: Draf otomatis dari CekPDP.id untuk edukasi awal — bukan nasihat hukum resmi.*
"""


def _build_incident_notice_draft(organization_label: str, date_str: str) -> str:
    return f"""# Template Pemberitahuan Kegagalan Pelindungan Data (3 × 24 Jam)
*Mengacu pada Pasal 46 UU No. 27/2022 & PP 33/2026*

**Pengendali Data:** {organization_label}  
**Tanggal Insiden Terdeteksi:** [ISI TANGGAL & JAM WIB]  
**Batas Maksimal Notifikasi (3 × 24 Jam Kalender):** [ISI +72 JAM DARI DETEKSI]  
**Tanggal Pembuatan Draf:** {date_str}

## 1. Data Pribadi yang Terungkap
- Jenis data yang terdampak: [misal: nama, alamat email, nomor telepon — hindari mencantumkan data sensitif mentah]
- Perkiraan jumlah Subjek Data terdampak: [ISI JUMLAH]

## 2. Waktu dan Cara Data Pribadi Terungkap
- Kronologi singkat deteksi: [ISI KRONOLOGI]
- Penyebab teknis (jika sudah diketahui): [misal: miskonfigurasi izin akses, kredensial bocor]
- Sistem/layanan terdampak: [ISI NAMA SISTEM]

## 3. Upaya Penanganan dan Pemulihan
- Langkah mitigasi segera yang telah dilakukan: [cabut token/password, tutup celah, isolasi server]
- Rekomendasi tindakan untuk Subjek Data: [ganti kata sandi, waspada phishing]
- Kontak darurat Privasi / PPDP: [ISI EMAIL & NOMOR RESMI]

---
*Catatan: Draf otomatis dari CekPDP.id untuk kesiapsiagaan insiden awal — bukan nasihat hukum resmi.*
"""


def evaluate_pp33_assessment(
    answers: dict[str, bool], organization_label: str = "Organisasi Anda"
) -> AssessmentResult:
    """Evaluate 12 boolean readiness checkpoints and derive legal triggers & drafts."""
    # Risk triggers (informational booleans)
    has_specific_data = bool(answers.get("processes_specific_data", False))
    uses_ai = bool(answers.get("uses_ai_ml_profiling", False))
    large_scale = bool(answers.get("large_scale_monitoring", False))
    cross_border = bool(answers.get("cross_border_transfer", False))

    requires_dpia = has_specific_data or uses_ai or large_scale
    requires_dpo = (has_specific_data and large_scale) or bool(
        answers.get("public_service_processing", False)
    )

    # 8 control readiness checkpoints (each worth 12.5 pts -> 100 pts total)
    controls: list[tuple[str, str]] = [
        (
            "has_privacy_policy",
            "Susun dan publikasikan Kebijakan Privasi Bahasa Indonesia yang jelas di footer.",
        ),
        ("has_ropa", "Buat Daftar Aktivitas Pemrosesan Data (ROPA) sesuai Pasal 74 PP 33/2026."),
        (
            "has_processor_agreement",
            "Siapkan perjanjian pemrosesan data tertulis dengan vendor/prosesor (Pasal 14 PP 33/2026).",
        ),
        (
            "has_consent_mechanism",
            "Pasang mekanisme persetujuan eksplisit (checkbox tidak tercentang otomatis).",
        ),
        (
            "has_retention_policy",
            "Tetapkan jadwal retensi dan penghapusan/anonimisasi data secara berkala.",
        ),
        (
            "has_incident_sop_72h",
            "Susun SOP deteksi dan notifikasi kebocoran data maksimal 3×24 jam kalender.",
        ),
        (
            "has_data_subject_channel",
            "Sediakan kanal resmi (email/formulir) untuk hak akses, koreksi, dan hapus data.",
        ),
        (
            "has_encryption_rbac",
            "Terapkan enkripsi HTTPS/TLS, minimisasi akses (RBAC), dan audit log dasar.",
        ),
    ]

    passed = sum(1 for key, _ in controls if answers.get(key, False))
    score = round((passed / len(controls)) * 100)

    action_items: list[str] = [msg for key, msg in controls if not answers.get(key, False)]
    if requires_dpia:
        action_items.insert(
            0,
            "Prioritas Tinggi: Lakukan Penilaian Dampak Pelindungan Data (DPIA) karena memproses data spesifik, AI/ML, atau pemantauan skala besar (Pasal 34 UU PDP & Pasal 120–122 PP 33/2026).",
        )
    if requires_dpo:
        action_items.insert(
            0,
            "Prioritas Tinggi: Tunjuk Petugas Pelindungan Data Pribadi (PPDP/DPO) sesuai Pasal 53 UU PDP & Putusan MK 151/PUU-XXII/2024.",
        )
    if cross_border:
        action_items.append(
            "Verifikasi kecukupan pelindungan data negara tujuan atau siapkan instrumen transfer data lintas batas sesuai UU PDP."
        )

    if score >= 75 and not (requires_dpia and not answers.get("has_ropa", False)):
        risk_level = "LOW"
    elif score >= 45:
        risk_level = "MEDIUM"
    else:
        risk_level = "HIGH"

    date_str = datetime.now(UTC).strftime("%d %B %Y")
    clean_org = organization_label.strip() or "Organisasi Anda"
    return AssessmentResult(
        readiness_score=score,
        risk_level=risk_level,
        has_specific_data=has_specific_data,
        requires_dpia=requires_dpia,
        requires_dpo=requires_dpo,
        action_items=action_items[:8],
        ropa_markdown=_build_ropa_draft(clean_org, answers, date_str),
        incident_notice_markdown=_build_incident_notice_draft(clean_org, date_str),
    )
