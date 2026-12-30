"""Stateless Indonesian Privacy Policy generator aligned with UU PDP & PP 33/2026."""

from datetime import UTC, datetime
import html as html_lib

import bleach
import markdown

from app.services.llm_client import LLMClient

_CATEGORY_LABELS: dict[str, str] = {
    "UMKM_RETAIL": "UMKM / Toko Online / Ritel",
    "EDUKASI": "Lembaga Pendidikan / Sekolah / Kursus",
    "KESEHATAN": "Klinik / Layanan Kesehatan",
    "JASA": "Layanan Jasa / Konsultan / Agensi",
    "SAAS_DIGITAL": "Aplikasi Digital / SaaS / Startup",
    "KOMUNITAS": "Organisasi / Komunitas / Yayasan",
    "LAINNYA": "Usaha / Institusi Umum",
}

_ALLOWED_HTML_TAGS = [
    "h1",
    "h2",
    "h3",
    "h4",
    "p",
    "ul",
    "ol",
    "li",
    "strong",
    "em",
    "br",
    "hr",
    "blockquote",
    "table",
    "thead",
    "tbody",
    "tr",
    "th",
    "td",
    "a",
]
_ALLOWED_HTML_ATTRS = {"a": ["href", "title", "rel"]}

_BUSINESS_NAME_TOKEN = "{{BUSINESS_NAME}}"
_WEBSITE_TOKEN = "{{WEBSITE_URL}}"
_CONTACT_TOKEN = "{{CONTACT_EMAIL}}"


def render_safe_html(markdown_content: str) -> str:
    """Convert Markdown to strictly sanitized HTML to eliminate XSS vectors."""
    raw_html = markdown.markdown(markdown_content, extensions=["tables", "sane_lists"])
    cleaned = bleach.clean(
        raw_html,
        tags=_ALLOWED_HTML_TAGS,
        attributes=_ALLOWED_HTML_ATTRS,
        protocols=["http", "https", "mailto"],
        strip=True,
    )
    return cleaned


def _build_deterministic_policy_markdown(
    *,
    business_category: str,
    data_collected: list[str],
    third_party_services: list[str],
    retention_months: int,
    effective_date: str,
) -> str:
    category_label = _CATEGORY_LABELS.get(business_category, "Usaha / Institusi Umum")
    data_bullets = "\n".join(f"- {html_lib.escape(item)}" for item in data_collected)
    if not data_bullets:
        data_bullets = "- Data dasar komunikasi yang diberikan secara sukarela oleh pengguna"

    if third_party_services:
        third_party_section = "\n".join(f"- {html_lib.escape(svc)}" for svc in third_party_services)
        third_party_note = (
            "Kami hanya membagikan data secukupnya kepada mitra pemroses data berikut "
            "berdasarkan perjanjian kerahasiaan dan perlindungan data sesuai Pasal 14–15 PP 33/2026:"
        )
    else:
        third_party_section = "- Saat ini kami tidak membagikan data pribadi kepada pihak ketiga untuk tujuan pemasaran."
        third_party_note = (
            "Apabila di kemudian hari terdapat penambahan prosesor data pihak ketiga, "
            "kami akan memperbarui dokumen ini dan memastikan adanya perjanjian tertulis yang sah."
        )

    return f"""# Kebijakan Privasi {_BUSINESS_NAME_TOKEN}

**Tanggal Berlaku:** {effective_date}  
**Kategori Pengendali Data:** {category_label}  
**Situs Web:** {_WEBSITE_TOKEN}

## 1. Komitmen Perlindungan Data Pribadi
{_BUSINESS_NAME_TOKEN} berkomitmen melindungi privasi dan Data Pribadi setiap pengunjung, pelanggan, maupun pengguna layanan kami sesuai dengan **Undang-Undang Nomor 27 Tahun 2022 tentang Pelindungan Data Pribadi (UU PDP)** dan **Peraturan Pemerintah Nomor 33 Tahun 2026**.

## 2. Jenis Data Pribadi yang Kami Kumpulkan
Dalam menyelenggarakan layanan, kami dapat mengumpulkan dan memproses Data Pribadi berikut secara terbatas dan proporsional (*minimisasi data*):
{data_bullets}

## 3. Dasar Hukum dan Tujuan Pemrosesan (Pasal 20 & 30 UU PDP)
Kami memproses Data Pribadi berdasarkan dasar pemrosesan yang sah, meliputi persetujuan eksplisit Anda, pemenuhan kewajiban kontrak/transaksi, dan/atau kewajiban hukum, untuk tujuan:
- Menyediakan, mengoperasikan, dan meningkatkan layanan {_BUSINESS_NAME_TOKEN};
- Memproses pesanan, pembayaran, pengiriman, atau layanan pelanggan;
- Mengirimkan pemberitahuan layanan yang relevan dan sah;
- Memenuhi kewajiban administrasi, perpajakan, dan regulasi di Indonesia.

## 4. Layanan Pihak Ketiga & Prosesor Data
{third_party_note}
{third_party_section}

## 5. Jangka Waktu Penyimpanan (Retensi Data)
Kami menyimpan Data Pribadi Anda selama diperlukan untuk memenuhi tujuan pengumpulan data atau selama diwajibkan oleh peraturan perundang-undangan (estimasi standar hingga **{retention_months} bulan** sejak interaksi terakhir). Setelah masa retensi berakhir, data akan dihapus atau dianonimkan secara aman.

## 6. Hak Anda sebagai Subjek Data Pribadi (Pasal 6–13 UU PDP)
Anda berhak untuk:
1. Mendapatkan kejelasan identitas, dasar kepentingan hukum, dan tujuan pemrosesan data;
2. Mengakses dan memperoleh salinan Data Pribadi Anda;
3. Melengkapi, memperbarui, atau memperbaiki ketidakakuratan data;
4. Menarik kembali persetujuan pemrosesan data pribadi;
5. Meminta penghapusan atau pemusnahan data sesuai ketentuan hukum;
6. Mengajukan keberatan atas keputusan yang sepenuhnya didasarkan pada pemrosesan otomatis.

## 7. Keamanan Data & Notifikasi Kegagalan Pelindungan Data
Kami menerapkan langkah pengamanan teknis dan organisatoris yang wajar (enkripsi HTTPS/TLS, pembatasan akses berbasis peran, dan pemantauan keamanan berkala). Apabila terjadi kegagalan pelindungan Data Pribadi yang berisiko, {_BUSINESS_NAME_TOKEN} akan menyampaikan pemberitahuan tertulis paling lambat **3 x 24 jam kalender** sesuai Pasal 46 UU PDP dan PP 33/2026.

## 8. Kontak Pengendali Data / Petugas Pelindungan Data (PPDP)
Untuk pertanyaan, pengaduan, atau pelaksanaan hak Subjek Data Pribadi Anda, silakan hubungi kami melalui:
- **Email Privasi:** {_CONTACT_TOKEN}
- **Situs Web:** {_WEBSITE_TOKEN}

## 9. Perubahan Kebijakan Privasi
Kami dapat memperbarui Kebijakan Privasi ini sewaktu-waktu mengikuti perkembangan layanan dan ketentuan hukum terbaru. Versi terbaru akan selalu ditampilkan pada halaman ini beserta tanggal berlakunya.

---
*Catatan: Draf ini dibuat sebagai alat bantu edukasi awal oleh CekPDP.id dan bukan merupakan nasihat hukum resmi.*
"""


async def generate_privacy_policy(
    *,
    business_name: str,
    website_url: str,
    business_category: str,
    data_collected: list[str],
    third_party_services: list[str],
    contact_email: str,
    retention_months: int = 24,
    llm_client: LLMClient | None = None,
) -> tuple[str, str, str, str]:
    """Generate Privacy Policy Markdown & sanitized HTML without ever sending PII to free-tier LLMs."""
    now = datetime.now(UTC)
    effective_date = now.strftime("%d %B %Y")
    generated_at = now.strftime("%Y-%m-%dT%H:%M:%SZ")

    # Build deterministic Zero-PII draft using placeholder tokens
    markdown_template = _build_deterministic_policy_markdown(
        business_category=business_category,
        data_collected=data_collected,
        third_party_services=third_party_services,
        retention_months=retention_months,
        effective_date=effective_date,
    )
    provider = "deterministic_template"

    # Optionally ask LLM to polish ONLY the anonymized placeholder template (zero raw PII sent)
    if llm_client is not None:
        prompt = (
            "Anda adalah editor Bahasa Indonesia profesional untuk dokumen kepatuhan UU PDP No. 27/2022 & PP 33/2026.\n"
            "Perhalus keterbacaan draf Markdown berikut agar jelas dan ramah pembaca UMKM Indonesia.\n"
            "WAJIB pertahankan seluruh placeholder {{BUSINESS_NAME}}, {{WEBSITE_URL}}, dan {{CONTACT_EMAIL}} persis apa adanya, "
            "jangan menambah klaim hukum palsu, dan pertahankan bagian catatan disclaimer di akhir.\n\n"
            f"{markdown_template}"
        )
        llm_result = await llm_client.generate(
            prompt,
            trace_name="cekpdp_generate_policy",
            json_mode=False,
            metadata={"business_category": business_category, "data_count": len(data_collected)},
        )
        if (
            llm_result is not None
            and _BUSINESS_NAME_TOKEN in llm_result.text
            and _CONTACT_TOKEN in llm_result.text
            and _WEBSITE_TOKEN in llm_result.text
        ):
            markdown_template = llm_result.text
            provider = llm_result.provider

    # Inject user-provided business identifiers locally AFTER LLM call (Zero PII to LLM!)
    safe_name = business_name.strip()
    safe_url = website_url.strip()
    safe_email = contact_email.strip()

    final_markdown = (
        markdown_template.replace(_BUSINESS_NAME_TOKEN, safe_name)
        .replace(_WEBSITE_TOKEN, safe_url)
        .replace(_CONTACT_TOKEN, safe_email)
    )
    safe_html = render_safe_html(final_markdown)
    return final_markdown, safe_html, generated_at, provider
