"use client";

import { Suspense, useEffect, useMemo, useState, type FormEvent } from "react";
import { useSearchParams } from "next/navigation";
import {
  AlertTriangle,
  Check,
  Copy,
  FileDown,
  Loader2,
  Share2,
  ShieldCheck,
} from "lucide-react";
import { generatePolicy } from "@/lib/api";
import { exportHtmlAsPdf } from "@/lib/pdf-export";
import { sanitizeHtml } from "@/lib/sanitize";
import type { GeneratePolicyResponse } from "@/lib/types";
import { trackEvent } from "@/components/providers/PostHogProvider";

const DATA_OPTIONS = [
  "Nama Lengkap",
  "Alamat Email",
  "Nomor WhatsApp / Telepon",
  "Alamat Pengiriman",
  "Riwayat Pesanan / Transaksi",
  "Data Cookie & Analitik",
];

const THIRD_PARTY_OPTIONS = [
  "Google Analytics",
  "Meta Pixel",
  "TikTok Pixel",
  "Midtrans / Xendit (Payment Gateway)",
  "Jasa Ekspedisi / Kurir",
  "Cloudflare / Cloud Hosting",
];

const CATEGORY_OPTIONS = [
  { value: "UMKM_RETAIL", label: "UMKM / Toko Online / Ritel" },
  { value: "EDUKASI", label: "Lembaga Pendidikan / Sekolah / Kursus" },
  { value: "KESEHATAN", label: "Klinik / Layanan Kesehatan" },
  { value: "JASA", label: "Layanan Jasa / Konsultan / Agensi" },
  { value: "SAAS_DIGITAL", label: "Aplikasi Digital / SaaS / Startup" },
  { value: "KOMUNITAS", label: "Organisasi / Komunitas / Yayasan" },
  { value: "LAINNYA", label: "Lainnya" },
];

function GeneratorContent() {
  const searchParams = useSearchParams();
  const [businessName, setBusinessName] = useState("");
  const [websiteUrl, setWebsiteUrl] = useState("");
  const [businessCategory, setBusinessCategory] = useState("UMKM_RETAIL");
  const [contactEmail, setContactEmail] = useState("");
  const [retentionMonths, setRetentionMonths] = useState(24);
  const [dataCollected, setDataCollected] = useState<string[]>([
    "Nama Lengkap",
    "Alamat Email",
    "Nomor WhatsApp / Telepon",
  ]);
  const [thirdParties, setThirdParties] = useState<string[]>(["Google Analytics"]);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<GeneratePolicyResponse | null>(null);
  const [activeTab, setActiveTab] = useState<"preview" | "markdown" | "html">("preview");
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  useEffect(() => {
    const prefillUrl = searchParams.get("url");
    if (prefillUrl) {
      setWebsiteUrl(prefillUrl);
    }
  }, [searchParams]);

  const sanitizedPreview = useMemo(
    () => (result ? sanitizeHtml(result.html_content) : ""),
    [result],
  );

  const toggleItem = (
    list: string[],
    setter: (next: string[]) => void,
    item: string,
  ) => {
    setter(list.includes(item) ? list.filter((x) => x !== item) : [...list, item]);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const response = await generatePolicy({
        business_name: businessName,
        website_url: websiteUrl,
        business_category: businessCategory,
        data_collected: dataCollected,
        third_party_services: thirdParties,
        contact_email: contactEmail,
        retention_months: retentionMonths,
      });
      setResult(response);
      setActiveTab("preview");
      trackEvent("policy_generated", {
        business_category: businessCategory,
        llm_provider: response.llm_provider,
      });
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Gagal menyusun draf Kebijakan Privasi. Silakan coba kembali.",
      );
    } finally {
      setLoading(false);
    }
  };

  const copyText = async (key: string, text: string) => {
    await navigator.clipboard.writeText(text);
    setCopiedKey(key);
    trackEvent("policy_copied", { format: key });
    setTimeout(() => setCopiedKey(null), 2000);
  };

  const handleExportPdf = () => {
    if (!result) return;
    try {
      exportHtmlAsPdf(`Kebijakan Privasi - ${businessName || "Website"}`, result.html_content);
      trackEvent("policy_exported_pdf");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal membuka jendela cetak PDF.");
    }
  };

  const waShareHref = result
    ? `https://wa.me/?text=${encodeURIComponent(
        `Saya baru saja membuat draf Kebijakan Privasi sesuai UU PDP & PP 33/2026 untuk ${businessName} lewat CekPDP.id (gratis & Zero PII).`,
      )}`
    : "#";

  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
      <div className="mb-8 max-w-3xl">
        <div className="inline-flex items-center gap-2 rounded-full border border-teal-200 bg-teal-50 px-3 py-1 text-xs font-semibold text-teal-800">
          <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
          Zero PII • Data hanya diproses di memori & tidak disimpan ke database
        </div>
        <h1 className="mt-3 text-3xl font-extrabold tracking-tight text-slate-900">
          Generator Draf Kebijakan Privasi UU PDP
        </h1>
        <p className="mt-2 text-sm text-slate-600 sm:text-base">
          Lengkapi profil singkat usaha Anda untuk menghasilkan draf Kebijakan Privasi Bahasa
          Indonesia sesuai <strong>UU No. 27/2022</strong> dan <strong>PP 33/2026</strong>.
        </p>
      </div>

      <div className="grid gap-8 lg:grid-cols-[420px_1fr]">
        <form
          onSubmit={handleSubmit}
          className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm"
        >
          <div>
            <label htmlFor="business-name" className="block text-sm font-semibold text-slate-800">
              Nama Usaha / Institusi
            </label>
            <input
              id="business-name"
              type="text"
              required
              value={businessName}
              onChange={(e) => setBusinessName(e.target.value)}
              placeholder="Contoh: Kedai Kopi Nusantara"
              className="mt-1.5 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm outline-none focus:border-teal-600"
            />
          </div>

          <div>
            <label htmlFor="website-url" className="block text-sm font-semibold text-slate-800">
              URL Website
            </label>
            <input
              id="website-url"
              type="text"
              required
              value={websiteUrl}
              onChange={(e) => setWebsiteUrl(e.target.value)}
              placeholder="https://kopinusantara.id"
              className="mt-1.5 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm outline-none focus:border-teal-600"
            />
          </div>

          <div>
            <label htmlFor="business-cat" className="block text-sm font-semibold text-slate-800">
              Kategori Usaha
            </label>
            <select
              id="business-cat"
              value={businessCategory}
              onChange={(e) => setBusinessCategory(e.target.value)}
              className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm outline-none focus:border-teal-600"
            >
              {CATEGORY_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="contact-email" className="block text-sm font-semibold text-slate-800">
              Email Kontak Privasi / Admin
            </label>
            <input
              id="contact-email"
              type="email"
              required
              value={contactEmail}
              onChange={(e) => setContactEmail(e.target.value)}
              placeholder="privasi@kopinusantara.id"
              className="mt-1.5 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm outline-none focus:border-teal-600"
            />
          </div>

          <div>
            <label htmlFor="retention" className="block text-sm font-semibold text-slate-800">
              Estimasi Retensi Data (bulan)
            </label>
            <input
              id="retention"
              type="number"
              min={1}
              max={120}
              value={retentionMonths}
              onChange={(e) => setRetentionMonths(Number(e.target.value) || 24)}
              className="mt-1.5 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm outline-none focus:border-teal-600"
            />
          </div>

          <fieldset>
            <legend className="text-sm font-semibold text-slate-800">
              Data Pribadi yang Dikumpulkan
            </legend>
            <div className="mt-2 space-y-1.5">
              {DATA_OPTIONS.map((item) => (
                <label key={item} className="flex items-center gap-2 text-xs text-slate-700">
                  <input
                    type="checkbox"
                    checked={dataCollected.includes(item)}
                    onChange={() => toggleItem(dataCollected, setDataCollected, item)}
                    className="h-4 w-4 rounded border-slate-300 text-teal-700 focus:ring-teal-600"
                  />
                  {item}
                </label>
              ))}
            </div>
          </fieldset>

          <fieldset>
            <legend className="text-sm font-semibold text-slate-800">
              Layanan Pihak Ketiga / Prosesor
            </legend>
            <div className="mt-2 space-y-1.5">
              {THIRD_PARTY_OPTIONS.map((item) => (
                <label key={item} className="flex items-center gap-2 text-xs text-slate-700">
                  <input
                    type="checkbox"
                    checked={thirdParties.includes(item)}
                    onChange={() => toggleItem(thirdParties, setThirdParties, item)}
                    className="h-4 w-4 rounded border-slate-300 text-teal-700 focus:ring-teal-600"
                  />
                  {item}
                </label>
              ))}
            </div>
          </fieldset>

          {error && (
            <div
              className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800"
              role="alert"
            >
              <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{error}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-teal-700 px-5 py-3 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-teal-800 disabled:opacity-60"
          >
            {loading ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                Menyusun Draf...
              </>
            ) : (
              "Buat Draf Kebijakan Privasi"
            )}
          </button>
        </form>

        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          {!result ? (
            <div className="flex h-full min-h-[360px] flex-col items-center justify-center text-center text-slate-500">
              <ShieldCheck className="mb-3 h-10 w-10 text-teal-600/60" aria-hidden="true" />
              <p className="font-semibold text-slate-700">Draf dokumen akan muncul di sini</p>
              <p className="mt-1 max-w-sm text-sm">
                Isi formulir di sebelah kiri lalu klik{" "}
                <strong>Buat Draf Kebijakan Privasi</strong>. Tersedia ekspor Markdown, HTML, dan
                cetak PDF lokal.
              </p>
            </div>
          ) : (
            <div data-testid="policy-output">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-4">
                <div className="flex gap-1.5">
                  {(["preview", "markdown", "html"] as const).map((tab) => (
                    <button
                      key={tab}
                      type="button"
                      onClick={() => setActiveTab(tab)}
                      className={`rounded-lg px-3 py-1.5 text-xs font-semibold capitalize ${
                        activeTab === tab
                          ? "bg-teal-700 text-white"
                          : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                      }`}
                    >
                      {tab}
                    </button>
                  ))}
                </div>

                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => void copyText("markdown", result.markdown_content)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    {copiedKey === "markdown" ? (
                      <Check className="h-3.5 w-3.5 text-teal-700" />
                    ) : (
                      <Copy className="h-3.5 w-3.5" />
                    )}
                    Salin MD
                  </button>
                  <button
                    type="button"
                    onClick={() => void copyText("html", result.html_content)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    {copiedKey === "html" ? (
                      <Check className="h-3.5 w-3.5 text-teal-700" />
                    ) : (
                      <Copy className="h-3.5 w-3.5" />
                    )}
                    Salin HTML
                  </button>
                  <button
                    type="button"
                    onClick={handleExportPdf}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-teal-800"
                  >
                    <FileDown className="h-3.5 w-3.5" />
                    Unduh PDF
                  </button>
                  <a
                    href={waShareHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-300 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-800 hover:bg-emerald-100"
                  >
                    <Share2 className="h-3.5 w-3.5" />
                    Bagikan WA
                  </a>
                </div>
              </div>

              {activeTab === "preview" && (
                <div
                  className="prose-policy max-h-[600px] overflow-y-auto pr-2 text-sm"
                  dangerouslySetInnerHTML={{ __html: sanitizedPreview }}
                />
              )}
              {activeTab === "markdown" && (
                <pre className="max-h-[600px] overflow-auto rounded-xl bg-slate-900 p-4 text-xs leading-relaxed text-slate-100">
                  {result.markdown_content}
                </pre>
              )}
              {activeTab === "html" && (
                <pre className="max-h-[600px] overflow-auto rounded-xl bg-slate-900 p-4 text-xs leading-relaxed text-slate-100">
                  {result.html_content}
                </pre>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export default function GeneratorPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-6xl px-4 py-12 text-center text-sm text-slate-600">
          Memuat generator kebijakan privasi...
        </div>
      }
    >
      <GeneratorContent />
    </Suspense>
  );
}
