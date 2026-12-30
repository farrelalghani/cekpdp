"use client";

import { useState, type FormEvent } from "react";
import { AlertTriangle, CheckCircle2, ClipboardCheck, FileDown, Loader2 } from "lucide-react";
import { submitAssessment } from "@/lib/api";
import { downloadTextFile } from "@/lib/pdf-export";
import type { AssessmentPayload, AssessmentResponse } from "@/lib/types";
import { trackEvent } from "@/components/providers/PostHogProvider";

interface QuestionItem {
  key: keyof Omit<AssessmentPayload, "organization_label">;
  label: string;
  description: string;
  group: "profil" | "kontrol";
}

const QUESTIONS: QuestionItem[] = [
  {
    key: "processes_specific_data",
    label: "Memproses Data Pribadi Spesifik (Pasal 4 UU PDP)",
    description: "Data kesehatan, biometrik, genetika, anak, catatan kejahatan, atau keuangan sensitif.",
    group: "profil",
  },
  {
    key: "uses_ai_ml_profiling",
    label: "Menggunakan AI / ML atau Profiling Otomatis (Pasal 120–122 PP 33/2026)",
    description: "Rekomendasi otomatis, penilaian kredit, skor risiko, atau pemrosesan berbasis model AI.",
    group: "profil",
  },
  {
    key: "large_scale_monitoring",
    label: "Pemantauan Skala Besar / Sistematis",
    description: "Tracking intensif perilaku pengunjung lintas halaman atau jumlah subjek data sangat besar.",
    group: "profil",
  },
  {
    key: "public_service_processing",
    label: "Layanan Publik atau Kepentingan Umum",
    description: "Instansi pendidikan, layanan masyarakat, atau pengelola fasilitas publik.",
    group: "profil",
  },
  {
    key: "cross_border_transfer",
    label: "Transfer Data ke Luar Negeri",
    description: "Menggunakan server cloud, email, atau analitik yang berlokasi di luar Indonesia.",
    group: "profil",
  },
  {
    key: "uses_third_party_processors",
    label: "Menggunakan Vendor / Prosesor Data Pihak Ketiga",
    description: "Payment gateway, CRM, jasa kirim, agensi pemasaran, atau SaaS pihak ketiga.",
    group: "profil",
  },
  {
    key: "has_privacy_policy",
    label: "Sudah memiliki halaman Kebijakan Privasi Bahasa Indonesia",
    description: "Dapat diakses langsung dari footer website maupun aplikasi.",
    group: "kontrol",
  },
  {
    key: "has_ropa",
    label: "Sudah memiliki daftar aktivitas pemrosesan (ROPA Pasal 74)",
    description: "Mencatat jenis data, tujuan, dasar hukum, vendor, dan masa simpan.",
    group: "kontrol",
  },
  {
    key: "has_processor_agreement",
    label: "Sudah ada perjanjian tertulis dengan prosesor data (Pasal 14)",
    description: "Klausul perlindungan data / DPA bersama vendor pihak ketiga.",
    group: "kontrol",
  },
  {
    key: "has_consent_mechanism",
    label: "Sudah menerapkan persetujuan eksplisit (tidak pre-checked)",
    description: "Checkbox persetujuan terpisah yang mudah ditarik kembali.",
    group: "kontrol",
  },
  {
    key: "has_retention_policy",
    label: "Sudah menetapkan jadwal retensi & penghapusan data",
    description: "Data yang tidak lagi dibutuhkan dihapus atau dianonimkan berkala.",
    group: "kontrol",
  },
  {
    key: "has_incident_sop_72h",
    label: "Sudah punya SOP notifikasi kebocoran data 3×24 jam",
    description: "Tim mengetahui prosedur pelaporan insiden ke subjek data & otoritas.",
    group: "kontrol",
  },
  {
    key: "has_data_subject_channel",
    label: "Sudah menyediakan kanal hak akses, koreksi & hapus data",
    description: "Misalnya email khusus privasi atau formulir mandiri.",
    group: "kontrol",
  },
  {
    key: "has_encryption_rbac",
    label: "Sudah menerapkan HTTPS/TLS, pembatasan akses (RBAC) & log",
    description: "Prinsip least-privilege dan pengamanan kredensial dasar.",
    group: "kontrol",
  },
];

const INITIAL_PAYLOAD: AssessmentPayload = {
  organization_label: "",
  processes_specific_data: false,
  uses_ai_ml_profiling: false,
  large_scale_monitoring: false,
  public_service_processing: false,
  cross_border_transfer: false,
  uses_third_party_processors: false,
  has_privacy_policy: false,
  has_ropa: false,
  has_processor_agreement: false,
  has_consent_mechanism: false,
  has_retention_policy: false,
  has_incident_sop_72h: false,
  has_data_subject_channel: false,
  has_encryption_rbac: false,
};

export default function AsesmenPage() {
  const [form, setForm] = useState<AssessmentPayload>(INITIAL_PAYLOAD);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<AssessmentResponse | null>(null);

  const handleToggle = (key: QuestionItem["key"]) => {
    setForm((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const response = await submitAssessment({
        ...form,
        organization_label: form.organization_label.trim() || "Organisasi Anda",
      });
      setResult(response);
      trackEvent("assessment_completed", {
        readiness_score: response.readiness_score,
        requires_dpia: response.requires_dpia,
        requires_dpo: response.requires_dpo,
      });
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Gagal memproses asesmen. Silakan coba kembali.",
      );
    } finally {
      setLoading(false);
    }
  };

  const profilItems = QUESTIONS.filter((q) => q.group === "profil");
  const kontrolItems = QUESTIONS.filter((q) => q.group === "kontrol");

  return (
    <div className="mx-auto max-w-5xl px-4 py-10 sm:px-6">
      <div className="mb-8 max-w-3xl">
        <div className="inline-flex items-center gap-2 rounded-full border border-teal-200 bg-teal-50 px-3 py-1 text-xs font-semibold text-teal-800">
          <ClipboardCheck className="h-3.5 w-3.5" aria-hidden="true" />
          Asesmen Mandiri PP 33/2026 • Stateless
        </div>
        <h1 className="mt-3 text-3xl font-extrabold tracking-tight text-slate-900">
          Cek Kewajiban DPIA, PPDP/DPO & Unduh Draf ROPA
        </h1>
        <p className="mt-2 text-sm text-slate-600 sm:text-base">
          Jawab daftar periksa di bawah untuk mengetahui kesiapan operasional Anda menghadapi{" "}
          <strong>PP Nomor 33 Tahun 2026</strong> beserta draf dokumen{" "}
          <strong>ROPA (Pasal 74)</strong> dan <strong>Notifikasi Insiden 3×24 Jam</strong>.
        </p>
      </div>

      <form onSubmit={handleSubmit} className="space-y-6 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <div>
          <label htmlFor="org-label" className="block text-sm font-semibold text-slate-800">
            Nama Usaha / Organisasi (hanya dipakai pada file unduhan lokal)
          </label>
          <input
            id="org-label"
            type="text"
            value={form.organization_label}
            onChange={(e) => setForm((prev) => ({ ...prev, organization_label: e.target.value }))}
            placeholder="Contoh: Klinik Sehat Nusantara"
            className="mt-1.5 w-full max-w-md rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm outline-none focus:border-teal-600"
          />
        </div>

        <div>
          <h2 className="text-base font-bold text-slate-900">Bagian A: Profil Risiko Pemrosesan</h2>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            {profilItems.map((item) => (
              <label
                key={item.key}
                className="flex cursor-pointer items-start gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 hover:border-teal-400"
              >
                <input
                  type="checkbox"
                  checked={Boolean(form[item.key])}
                  onChange={() => handleToggle(item.key)}
                  className="mt-0.5 h-4 w-4 rounded border-slate-300 text-teal-700"
                />
                <span>
                  <span className="block text-sm font-semibold text-slate-900">{item.label}</span>
                  <span className="mt-0.5 block text-xs text-slate-600">{item.description}</span>
                </span>
              </label>
            ))}
          </div>
        </div>

        <div>
          <h2 className="text-base font-bold text-slate-900">
            Bagian B: Kesiapan Kontrol Kepatuhan
          </h2>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            {kontrolItems.map((item) => (
              <label
                key={item.key}
                className="flex cursor-pointer items-start gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 hover:border-teal-400"
              >
                <input
                  type="checkbox"
                  checked={Boolean(form[item.key])}
                  onChange={() => handleToggle(item.key)}
                  className="mt-0.5 h-4 w-4 rounded border-slate-300 text-teal-700"
                />
                <span>
                  <span className="block text-sm font-semibold text-slate-900">{item.label}</span>
                  <span className="mt-0.5 block text-xs text-slate-600">{item.description}</span>
                </span>
              </label>
            ))}
          </div>
        </div>

        {error && (
          <div className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <button
          type="submit"
          disabled={loading}
          className="inline-flex items-center gap-2 rounded-xl bg-teal-700 px-6 py-3 text-sm font-semibold text-white shadow-sm hover:bg-teal-800 disabled:opacity-60"
        >
          {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
          Evaluasi Kesiapan PP 33/2026
        </button>
      </form>

      {result && (
        <section
          className="mt-8 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm"
          data-testid="assessment-result"
        >
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-5">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Skor Kesiapan Kontrol
              </p>
              <div className="mt-1 text-4xl font-extrabold text-teal-700">
                {result.readiness_score}/100
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              <span
                className={`rounded-full border px-3 py-1 text-xs font-semibold ${
                  result.requires_dpia
                    ? "border-rose-200 bg-rose-50 text-rose-800"
                    : "border-teal-200 bg-teal-50 text-teal-800"
                }`}
              >
                {result.requires_dpia ? "Wajib DPIA (AI/Spesifik)" : "DPIA Belum Terpicu"}
              </span>
              <span
                className={`rounded-full border px-3 py-1 text-xs font-semibold ${
                  result.requires_dpo
                    ? "border-amber-200 bg-amber-50 text-amber-800"
                    : "border-teal-200 bg-teal-50 text-teal-800"
                }`}
              >
                {result.requires_dpo ? "Wajib PPDP / DPO" : "PPDP/DPO Opsional"}
              </span>
            </div>
          </div>

          <div className="mt-5">
            <h3 className="text-base font-bold text-slate-900">Langkah Tindak Lanjut Prioritas</h3>
            <ul className="mt-2.5 space-y-2">
              {result.action_items.length > 0 ? (
                result.action_items.map((item, idx) => (
                  <li
                    key={`${idx}-${item.slice(0, 14)}`}
                    className="flex items-start gap-2.5 rounded-xl bg-slate-50 p-3 text-sm text-slate-800"
                  >
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-teal-700" />
                    <span>{item}</span>
                  </li>
                ))
              ) : (
                <li className="text-sm text-teal-800">
                  Seluruh kontrol dasar sudah terpenuhi. Lakukan peninjauan berkala setiap 6 bulan.
                </li>
              )}
            </ul>
          </div>

          <div className="mt-6 flex flex-wrap gap-3">
            <button
              type="button"
              onClick={() => downloadTextFile("draf-ropa-pasal-74.md", result.ropa_markdown)}
              className="inline-flex items-center gap-2 rounded-xl bg-teal-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-teal-800"
            >
              <FileDown className="h-4 w-4" />
              Unduh Draf ROPA (Markdown)
            </button>
            <button
              type="button"
              onClick={() =>
                downloadTextFile("template-insiden-3x24-jam.md", result.incident_notice_markdown)
              }
              className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-800 hover:bg-slate-50"
            >
              <FileDown className="h-4 w-4" />
              Unduh Template Insiden 3×24 Jam
            </button>
          </div>
          <p className="mt-4 text-xs text-slate-500">{result.disclaimer}</p>
        </section>
      )}
    </div>
  );
}
