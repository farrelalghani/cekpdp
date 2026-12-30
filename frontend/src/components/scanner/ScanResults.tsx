"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowRight, CheckCircle2, Sparkles, ThumbsUp } from "lucide-react";
import type { ScanResponse } from "@/lib/types";
import { trackEvent } from "@/components/providers/PostHogProvider";
import { ChecksBreakdown } from "./ChecksBreakdown";
import { ComplianceGauge } from "./ComplianceGauge";

interface ScanResultsProps {
  result: ScanResponse;
}

export function ScanResults({ result }: ScanResultsProps) {
  const [surveyChoice, setSurveyChoice] = useState<string | null>(null);

  const handleSurvey = (savedLabel: string) => {
    setSurveyChoice(savedLabel);
    trackEvent("scan_time_saved_survey", {
      time_saved: savedLabel,
      risk_level: result.risk_level,
    });
  };

  return (
    <section
      className="mx-auto mt-10 max-w-5xl rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8"
      aria-label="Hasil Audit Kesiapan UU PDP"
      data-testid="scan-results"
    >
      <div className="grid gap-8 border-b border-slate-200 pb-8 md:grid-cols-[220px_1fr] md:items-center">
        <ComplianceGauge score={result.compliance_score} riskLevel={result.risk_level} />

        <div>
          <div className="mb-2 flex flex-wrap items-center gap-2">
            <span className="rounded-md bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-700">
              {result.target_host}
            </span>
            <span className="inline-flex items-center gap-1 rounded-md bg-teal-50 px-2.5 py-1 text-xs font-medium text-teal-800">
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              Engine: {result.llm_provider}
            </span>
            {result.cached && (
              <span className="rounded-md bg-sky-50 px-2.5 py-1 text-xs font-medium text-sky-800">
                Cache 24 jam
              </span>
            )}
          </div>

          <h2 className="text-xl font-bold text-slate-900 sm:text-2xl">
            Ringkasan Audit Kesiapan PP 33/2026
          </h2>
          <p className="mt-2 leading-relaxed text-slate-700">{result.ai_summary}</p>

          <div className="mt-5 flex flex-wrap gap-3">
            <Link
              href={`/generator/?url=${encodeURIComponent(`https://${result.target_host}`)}`}
              className="inline-flex items-center gap-2 rounded-xl bg-teal-700 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-teal-800"
            >
              Buat Draf Kebijakan Privasi
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
            <Link
              href="/asesmen/"
              className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 transition-colors hover:bg-slate-50"
            >
              Lanjut Asesmen 12 Poin
            </Link>
          </div>
        </div>
      </div>

      <div className="mt-6">
        <h3 className="mb-3 text-base font-bold text-slate-900">Rincian Pemeriksaan Teknis</h3>
        <ChecksBreakdown checks={result.checks} />
      </div>

      <div className="mt-8">
        <h3 className="mb-3 text-base font-bold text-slate-900">Rekomendasi Prioritas</h3>
        <ol className="space-y-2.5">
          {result.recommendations.map((item, idx) => (
            <li
              key={`${idx}-${item.slice(0, 16)}`}
              className="flex items-start gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-sm text-slate-800"
            >
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-teal-700 text-xs font-bold text-white">
                {idx + 1}
              </span>
              <span>{item}</span>
            </li>
          ))}
        </ol>
      </div>

      <div className="mt-8 flex flex-col items-start justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/80 p-4 sm:flex-row sm:items-center">
        <div className="flex items-center gap-2 text-sm text-slate-700">
          <ThumbsUp className="h-4 w-4 text-teal-700" aria-hidden="true" />
          <span>Berapa menit waktu audit awal yang berhasil Anda hemat?</span>
        </div>
        {surveyChoice ? (
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-teal-700">
            <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
            Terima kasih atas masukan Anda ({surveyChoice})!
          </span>
        ) : (
          <div className="flex flex-wrap gap-2">
            {["15–30 mnt", "30–60 mnt", "> 1 jam"].map((label) => (
              <button
                key={label}
                type="button"
                onClick={() => handleSurvey(label)}
                className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:border-teal-600 hover:text-teal-700"
              >
                {label}
              </button>
            ))}
          </div>
        )}
      </div>

      <p className="mt-5 text-xs text-slate-500">{result.disclaimer}</p>
    </section>
  );
}
