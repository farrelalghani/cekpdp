# CekPDP.id

[![CekPDP.id CI](https://github.com/farrelalghani/cekpdp/actions/workflows/ci.yml/badge.svg)](https://github.com/farrelalghani/cekpdp/actions/workflows/ci.yml)

Platform publik gratis berbasis AI untuk **audit kesiapan privasi website**, **asesmen 12 poin PP 33/2026**, dan **generator draf Kebijakan Privasi Bahasa Indonesia** sesuai **UU No. 27 Tahun 2022 (UU PDP)** — dirancang dengan prinsip **Zero PII Storage** dan biaya operasional **Rp 0/bulan**.

---

## Fitur Utama (MVP v1.0)

1. **URL Scanner & Audit Pasif Anti-SSRF (`POST /api/v1/scan`)**
   - Memvalidasi URL dan memblokir seluruh IP privat/loopback/metadata (`127.0.0.0/8`, `10.0.0.0/8`, `172.16.0.0/12`, `192.168.0.0/16`, `169.254.169.254`, IPv6 internal) pada setiap lompatan redirect.
   - Mendeteksi HTTPS, HTTP security headers (`HSTS`, `CSP`, `Referrer-Policy`, `X-Content-Type-Options`), tautan Kebijakan Privasi (+ inspeksi 1-hop klausul utama), skrip tracker (Google Analytics, Meta Pixel, TikTok Pixel, Hotjar, Clarity, Mixpanel, PostHog), formulir data pribadi, serta kontak privasi/DPO.
   - Menghitung skor deterministik `0–100` (`HIGH` / `MEDIUM` / `LOW`) lalu menyusun narasi ramah UMKM melalui workflow **LangGraph** dengan fallback berantai (**Gemini → Groq → OpenRouter → Template Deterministik**).

2. **Generator Draf Kebijakan Privasi Stateless (`POST /api/v1/generate-policy`)**
   - Tanpa login dan **0 PII disimpan ke database**.
   - Identitas usaha/email diinjeksi **setelah** proses LLM sehingga data pribadi tidak pernah dikirim ke penyedia LLM *free tier*.
   - Sanitasi HTML ketat di backend (`bleach`) dan frontend (`DOMPurify`), lengkap dengan ekspor **Markdown**, **HTML**, **Cetak/Unduh PDF lokal**, dan tombol **Bagikan WhatsApp (`wa.me`)**.

3. **Asesmen 12 Poin PP 33/2026 (`POST /api/v1/assess`)**
   - Klasifikasi **Data Umum vs Data Spesifik** (Pasal 4 UU PDP), pemicu wajib **DPIA** untuk AI/ML (Pasal 120–122 PP 33/2026), dan pemicu wajib **PPDP/DPO** (Pasal 53 & Putusan MK 151/PUU-XXII/2024).
   - Menghasilkan unduhan instan draf **ROPA Pasal 74** dan **Template Notifikasi Insiden 3×24 Jam**.

---

## Arsitektur Sistem (Rp 0/bulan)

```mermaid
flowchart TD
    U[User Browser] --> CF[Cloudflare Pages<br/>Next.js 15 Static Export]
    CF -->|Anonymous Events| PH[PostHog]
    CF -->|REST JSON| API[FastAPI + LangGraph<br/>Multi-Stage Docker]
    API -->|SHA-256 Hash Only| DB[(Neon PostgreSQL)]
    API -->|Non-PII Summary| LLM[Gemini -> Groq -> OpenRouter]
    API -->|Traces| LF[Langfuse]
    UR[UptimeRobot] -->|GET /api/v1/health| API
```

---

## Menjalankan Secara Lokal

### Backend (FastAPI)
```bash
cd backend
python -m venv .venv
# Windows PowerShell: .\.venv\Scripts\Activate.ps1
# Linux/macOS: source .venv/bin/activate
pip install -r requirements-dev.txt
copy .env.example .env
uvicorn app.main:app --reload --port 8000
```

### Frontend (Next.js 15)
```bash
cd frontend
npm install
copy .env.example .env.local
npm run dev
```

### Testing & Linting
```bash
# Backend
cd backend
ruff check app tests
pytest -v --cov=app

# Frontend
cd frontend
npm run lint
npm run typecheck
npm run build
npx playwright test
```

### Docker Compose (Opsional)
```bash
docker compose up --build
```

---

## Panduan Deployment Gratis (Rp 0/bulan)

1. **Database — Neon PostgreSQL (Free Tier)**
   - Buat project Neon baru, jalankan `backend/migrations/001_initial_schema.sql`, salin `DATABASE_URL`.
2. **Backend — Render Free (Docker)**
   - Hubungkan repo GitHub ini menggunakan `render.yaml` (`rootDir: backend`, `Dockerfile`).
   - Isi env vars: `CORS_ORIGINS`, `DATABASE_URL`, `GEMINI_API_KEY`, `GROQ_API_KEY`, `LANGFUSE_PUBLIC_KEY`, `LANGFUSE_SECRET_KEY`.
3. **Frontend — Cloudflare Pages (Static Export)**
   - Hubungkan repo GitHub:
     - Root directory: `frontend`
     - Build command: `npm run build`
     - Build output directory: `out`
     - Env vars: `NEXT_PUBLIC_API_BASE_URL` (URL Render/Koyeb Anda), `NEXT_PUBLIC_POSTHOG_KEY` (opsional).
4. **Uptime & Observability**
   - Pasang monitor **UptimeRobot** ke `https://<backend-anda>/api/v1/health` setiap 10–14 menit untuk meminimalkan *cold start*.

---

## Disclaimer Hukum
CekPDP.id adalah alat bantu edukasi awal berbasis analisis teknis pasif untuk mendukung kesiapan **UU No. 27 Tahun 2022 (UU PDP)** dan **PP Nomor 33 Tahun 2026**. Hasil audit dan draf dokumen bukan merupakan nasihat hukum resmi.
