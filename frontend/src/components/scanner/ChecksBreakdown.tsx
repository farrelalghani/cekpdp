import { CheckCircle2, FileText, Lock, Mail, Radar, ShieldAlert, XCircle } from "lucide-react";
import type { ScanChecks } from "@/lib/types";

interface ChecksBreakdownProps {
  checks: ScanChecks;
}

export function ChecksBreakdown({ checks }: ChecksBreakdownProps) {
  const securityEntries = Object.entries(checks.security_headers || {});

  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
        <div className="mb-2 flex items-center justify-between">
          <span className="flex items-center gap-2 text-sm font-semibold text-slate-800">
            <Lock className="h-4 w-4 text-slate-600" aria-hidden="true" />
            HTTPS / TLS
          </span>
          {checks.https_enabled ? (
            <CheckCircle2 className="h-5 w-5 text-teal-600" aria-label="Aktif" />
          ) : (
            <XCircle className="h-5 w-5 text-rose-600" aria-label="Tidak aktif" />
          )}
        </div>
        <p className="text-xs text-slate-600">
          {checks.https_enabled
            ? "Koneksi terenkripsi aktif untuk melindungi transmisi data pengunjung."
            : "Situs belum menggunakan HTTPS. Risiko intersepsi data tinggi."}
        </p>
      </div>

      <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
        <div className="mb-2 flex items-center justify-between">
          <span className="flex items-center gap-2 text-sm font-semibold text-slate-800">
            <FileText className="h-4 w-4 text-slate-600" aria-hidden="true" />
            Kebijakan Privasi
          </span>
          {checks.privacy_policy_found ? (
            <CheckCircle2 className="h-5 w-5 text-teal-600" aria-label="Ditemukan" />
          ) : (
            <XCircle className="h-5 w-5 text-rose-600" aria-label="Belum ditemukan" />
          )}
        </div>
        {checks.privacy_policy_found && checks.privacy_policy_url ? (
          <a
            href={checks.privacy_policy_url}
            target="_blank"
            rel="noopener noreferrer"
            className="block truncate text-xs font-medium text-teal-700 hover:underline"
          >
            {checks.privacy_policy_url}
          </a>
        ) : (
          <p className="text-xs text-slate-600">
            Tautan Kebijakan Privasi belum terdeteksi di halaman utama.
          </p>
        )}
      </div>

      <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
        <div className="mb-2 flex items-center justify-between">
          <span className="flex items-center gap-2 text-sm font-semibold text-slate-800">
            <Mail className="h-4 w-4 text-slate-600" aria-hidden="true" />
            Kontak Privasi / DPO
          </span>
          {checks.privacy_contact_found ? (
            <CheckCircle2 className="h-5 w-5 text-teal-600" aria-label="Ditemukan" />
          ) : (
            <XCircle className="h-5 w-5 text-amber-600" aria-label="Belum ditemukan" />
          )}
        </div>
        <p className="text-xs text-slate-600">
          {checks.privacy_contact_found
            ? "Email atau tautan kontak resmi terdeteksi di halaman."
            : "Belum ditemukan email privasi/DPO khusus (mis. privasi@domain.id)."}
        </p>
      </div>

      <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
        <div className="mb-2 flex items-center justify-between">
          <span className="flex items-center gap-2 text-sm font-semibold text-slate-800">
            <Radar className="h-4 w-4 text-slate-600" aria-hidden="true" />
            Tracker Pihak Ketiga
          </span>
          <span className="rounded-full bg-slate-200 px-2 py-0.5 text-xs font-semibold text-slate-800">
            {checks.trackers_detected.length}
          </span>
        </div>
        {checks.trackers_detected.length > 0 ? (
          <div className="flex flex-wrap gap-1.5">
            {checks.trackers_detected.map((tracker) => (
              <span
                key={tracker}
                className="rounded-md bg-amber-100 px-2 py-0.5 text-[11px] font-medium text-amber-900"
              >
                {tracker}
              </span>
            ))}
          </div>
        ) : (
          <p className="text-xs text-slate-600">
            Tidak terdeteksi skrip analitik/pixel pihak ketiga umum.
          </p>
        )}
      </div>

      <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
        <div className="mb-2 flex items-center justify-between">
          <span className="flex items-center gap-2 text-sm font-semibold text-slate-800">
            <ShieldAlert className="h-4 w-4 text-slate-600" aria-hidden="true" />
            Formulir Data Pribadi
          </span>
          <span className="rounded-full bg-slate-200 px-2 py-0.5 text-xs font-semibold text-slate-800">
            {checks.personal_data_forms}
          </span>
        </div>
        <p className="text-xs text-slate-600">
          {checks.personal_data_forms > 0
            ? `Terdeteksi ${checks.personal_data_forms} formulir input (nama/email/HP/alamat).`
            : "Tidak terdeteksi formulir pengumpul data pribadi di halaman utama."}
        </p>
      </div>

      <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
        <div className="mb-2 text-sm font-semibold text-slate-800">HTTP Security Headers</div>
        <div className="flex flex-wrap gap-1.5">
          {securityEntries.map(([name, present]) => (
            <span
              key={name}
              className={
                present
                  ? "rounded-md bg-teal-100 px-2 py-0.5 text-[11px] font-medium text-teal-900"
                  : "rounded-md bg-slate-200 px-2 py-0.5 text-[11px] font-medium text-slate-600 line-through"
              }
            >
              {name}
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}
