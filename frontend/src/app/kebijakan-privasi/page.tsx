import type { Metadata } from "next";
import { ShieldCheck } from "lucide-react";

export const metadata: Metadata = {
  title: "Kebijakan Privasi — CekPDP.id",
  description: "Transparansi pemrosesan data dan arsitektur Zero PII pada CekPDP.id.",
};

export default function KebijakanPrivasiPage() {
  return (
    <article className="mx-auto max-w-4xl px-4 py-10 sm:px-6">
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-10">
        <div className="inline-flex items-center gap-2 rounded-full border border-teal-200 bg-teal-50 px-3 py-1 text-xs font-semibold text-teal-800">
          <ShieldCheck className="h-4 w-4" aria-hidden="true" />
          Privacy-by-Design • UU No. 27/2022 & PP 33/2026
        </div>

        <h1 className="mt-4 text-3xl font-extrabold tracking-tight text-slate-900">
          Kebijakan Privasi CekPDP.id
        </h1>
        <p className="mt-2 text-sm text-slate-500">Terakhir diperbarui: Desember 2026</p>

        <div className="prose-policy mt-6 text-sm">
          <h2>1. Prinsip Zero PII Storage</h2>
          <p>
            CekPDP.id dirancang khusus agar dapat digunakan secara gratis tanpa login dan tanpa
            mengumpulkan data pribadi sensitif (seperti NIK, foto KTP, nomor rekening, atau kata
            sandi).
          </p>

          <h2>2. Data yang Diproses Saat Menggunakan CekPDP.id</h2>
          <ul>
            <li>
              <strong>Audit URL Website:</strong> Sistem hanya menyimpan{" "}
              <code>SHA-256 hash</code> dari nama domain, skor numerik, jumlah tracker, jumlah
              formulir, dan durasi pemrosesan. Alamat IP mentah dan query parameter URL{" "}
              <strong>tidak disimpan</strong> di database.
            </li>
            <li>
              <strong>Generator Kebijakan Privasi:</strong> Nama usaha, URL, dan email kontak yang
              Anda isi hanya diproses di memori sementara selama permintaan berlangsung dan langsung
              dibuang setelah respons dikirim. Bahkan saat fitur penyempurnaan AI aktif, identitas
              usaha/email Anda diganti dengan placeholder sebelum dikirim ke penyedia LLM.
            </li>
            <li>
              <strong>Asesmen 12 Poin PP 33/2026:</strong> Diproses sepenuhnya secara{" "}
              <em>stateless</em> tanpa pencatatan jawaban pengguna.
            </li>
          </ul>

          <h2>3. Penyedia Infrastruktur & Sub-Prosesor</h2>
          <ul>
            <li>
              <strong>Cloudflare Pages:</strong> Hosting antarmuka web statis dan perlindungan jaringan.
            </li>
            <li>
              <strong>Render / Koyeb (Container API):</strong> Menjalankan layanan audit FastAPI.
            </li>
            <li>
              <strong>Neon PostgreSQL:</strong> Menyimpan log metrik agregat anonim (tanpa PII).
            </li>
            <li>
              <strong>PostHog (Opsional, Anonim):</strong> Analitik penggunaan agregat dengan
              penonaktifan perekaman sesi (<em>session replay off</em>) dan penyaringan IP.
            </li>
            <li>
              <strong>Google Gemini / Groq &amp; Langfuse (Opsional):</strong> Hanya menerima
              ringkasan teknis non-PII untuk narasi audit dan tracing performa.
            </li>
          </ul>

          <h2>4. Hak Subjek Data & Kontak</h2>
          <p>
            Karena CekPDP.id tidak menyimpan akun maupun data pribadi identitas pengguna, tidak ada
            profil pribadi yang dapat diperjualbelikan atau dilacak lintas situs. Untuk pertanyaan
            terkait keterbukaan kode dan privasi, silakan ajukan melalui repositori resmi GitHub{" "}
            <a
              href="https://github.com/farrelalghani/cekpdp"
              target="_blank"
              rel="noopener noreferrer"
              className="text-teal-700 underline"
            >
              farrelalghani/cekpdp
            </a>
            .
          </p>
        </div>
      </div>
    </article>
  );
}
