"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  ClipboardCheck,
  FileText,
  Loader2,
  Search,
  ShieldCheck,
} from "lucide-react";
import { fetchPublicStats, scanWebsite } from "@/lib/api";
import type { PublicStats, ScanResponse } from "@/lib/types";
import { trackEvent } from "@/components/providers/PostHogProvider";
import { ScanResults } from "@/components/scanner/ScanResults";

const DEMO_URLS = ["example.com", "wikipedia.org", "kemkomdigi.go.id"];

export default function HomePage() {
  const [urlInput, setUrlInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<ScanResponse | null>(null);
  const [stats, setStats] = useState<PublicStats | null>(null);

  useEffect(() => {
    fetchPublicStats().then((data) => {
      if (data) setStats(data);
    });
  }, []);

  const runScan = async (rawTarget: string) => {
    const target = rawTarget.trim();
    if (!target) {
      setError("Masukkan URL website publik yang ingin diaudit.");
      return;
    }

    setError(null);
    setLoading(true);
    setResult(null);

    try {
      const scanData = await scanWebsite(target);
      setResult(scanData);
      trackEvent("website_scanned", {
        compliance_score: scanData.compliance_score,
        risk_level: scanData.risk_level,
        llm_provider: scanData.llm_provider,
      });
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Gagal memindai website. Pastikan domain aktif dan dapat diakses publik.",
      );
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    void runScan(urlInput);
  };

  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 sm:py-14">
      <div className="mx-auto max-w-3xl text-center">
        <div className="inline-flex items-center gap-2 rounded-full border border-teal-200 bg-teal-50 px-3.5 py-1 text-xs font-semibold text-teal-800">
          <ShieldCheck className="h-4 w-4" aria-hidden="true" />
          Momentum PP 33/2026 • Berlaku Penuh 16 Januari 2027
        </div>

        <h1 className="mt-5 text-3xl font-extrabold tracking-tight text-slate-900 sm:text-5xl">
          Audit Kesiapan <span className="text-teal-700">UU PDP</span> Website Anda dalam Hitungan
          Detik
        </h1>
        <p className="mt-4 text-base leading-relaxed text-slate-600 sm:text-lg">
          Periksa HTTPS, tautan Kebijakan Privasi, tracker pihak ketiga, dan formulir data pribadi
          secara pasif — tanpa menyimpan data pribadi Anda (<em>Zero PII Storage</em>).
        </p>

        <form
          onSubmit={handleSubmit}
          className="mt-8 flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-2.5 shadow-sm sm:flex-row"
        >
          <label htmlFor="scan-url-input" className="sr-only">
            URL website yang akan diaudit
          </label>
          <div className="relative flex-1">
            <Search
              className="pointer-events-none absolute top-1/2 left-3.5 h-5 w-5 -translate-y-1/2 text-slate-400"
              aria-hidden="true"
            />
            <input
              id="scan-url-input"
              type="text"
              value={urlInput}
              onChange={(e) => setUrlInput(e.target.value)}
              placeholder="Contoh: https://tokosaya.id"
              autoComplete="url"
              className="w-full rounded-xl border border-transparent bg-slate-50 py-3 pr-4 pl-11 text-sm text-slate-900 outline-none placeholder:text-slate-400 focus:border-teal-600 focus:bg-white sm:text-base"
            />
          </div>
          <button
            type="submit"
            disabled={loading}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-teal-700 px-6 py-3 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-teal-800 disabled:cursor-not-allowed disabled:opacity-60 sm:text-base"
          >
            {loading ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                Memindai...
              </>
            ) : (
              <>
                Audit Sekarang
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </>
            )}
          </button>
        </form>

        <div className="mt-3 flex flex-wrap items-center justify-center gap-2 text-xs text-slate-500">
          <span>Coba cepat:</span>
          {DEMO_URLS.map((demo) => (
            <button
              key={demo}
              type="button"
              disabled={loading}
              onClick={() => {
                setUrlInput(`https://${demo}`);
                void runScan(`https://${demo}`);
              }}
              className="rounded-full border border-slate-200 bg-white px-2.5 py-1 font-medium text-slate-600 hover:border-teal-600 hover:text-teal-700"
            >
              {demo}
            </button>
          ))}
        </div>

        {loading && (
          <p className="mt-5 text-sm font-medium text-teal-700" role="status">
            Memeriksa HTTPS, tracker, formulir, dan menyusun rekomendasi PP 33/2026...
          </p>
        )}

        {error && (
          <div
            className="mt-5 flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-left text-sm text-rose-800"
            role="alert"
          >
            <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{error}</span>
          </div>
        )}
      </div>

      {result && <ScanResults result={result} />}

      {stats && stats.total_scans > 0 && (
        <div className="mx-auto mt-10 grid max-w-3xl grid-cols-3 gap-3 rounded-2xl border border-slate-200 bg-white p-4 text-center shadow-sm">
          <div>
            <div className="text-2xl font-extrabold text-teal-700">{stats.total_scans}</div>
            <div className="text-xs text-slate-600">Website Diaudit</div>
          </div>
          <div>
            <div className="text-2xl font-extrabold text-teal-700">
              {stats.total_policies_generated}
            </div>
            <div className="text-xs text-slate-600">Draf Privasi Dibuat</div>
          </div>
          <div>
            <div className="text-2xl font-extrabold text-teal-700">
              {stats.avg_compliance_score}
            </div>
            <div className="text-xs text-slate-600">Rata-rata Skor</div>
          </div>
        </div>
      )}

      <div className="mt-14 grid gap-5 md:grid-cols-3">
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-xl bg-teal-50 text-teal-700">
            <CheckCircle2 className="h-5 w-5" aria-hidden="true" />
          </div>
          <h2 className="font-bold text-slate-900">1. Pemindai Pasif & Anti-SSRF</h2>
          <p className="mt-1.5 text-sm leading-relaxed text-slate-600">
            Analisis deterministik atas HTTPS, security headers, tautan kebijakan privasi, skrip
            tracker (GA/Meta/TikTok), dan formulir data pribadi.
          </p>
        </div>

        <Link
          href="/generator/"
          className="group rounded-2xl border border-slate-200 bg-white p-6 shadow-sm transition-colors hover:border-teal-500"
        >
          <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-xl bg-teal-50 text-teal-700">
            <FileText className="h-5 w-5" aria-hidden="true" />
          </div>
          <h2 className="font-bold text-slate-900 group-hover:text-teal-700">
            2. Generator Kebijakan Privasi →
          </h2>
          <p className="mt-1.5 text-sm leading-relaxed text-slate-600">
            Buat draf Bahasa Indonesia sesuai UU PDP & PP 33/2026 secara stateless. Unduh langsung
            sebagai Markdown, HTML, atau PDF di browser.
          </p>
        </Link>

        <Link
          href="/asesmen/"
          className="group rounded-2xl border border-slate-200 bg-white p-6 shadow-sm transition-colors hover:border-teal-500"
        >
          <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-xl bg-teal-50 text-teal-700">
            <ClipboardCheck className="h-5 w-5" aria-hidden="true" />
          </div>
          <h2 className="font-bold text-slate-900 group-hover:text-teal-700">
            3. Asesmen 12 Poin PP 33/2026 →
          </h2>
          <p className="mt-1.5 text-sm leading-relaxed text-slate-600">
            Deteksi kewajiban DPIA (AI/ML), penunjukan PPDP/DPO, serta unduh draf ROPA Pasal 74 dan
            template notifikasi insiden 3×24 jam.
          </p>
        </Link>
      </div>
    </div>
  );
}
