import Link from "next/link";
import { AlertCircle, Shield } from "lucide-react";

export function Footer() {
  return (
    <footer className="mt-16 border-t border-slate-200 bg-white">
      <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
        <div className="mb-6 flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50/70 p-4 text-sm text-amber-950">
          <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-amber-700" aria-hidden="true" />
          <p>
            <strong>Disclaimer Hukum:</strong> CekPDP.id adalah alat bantu edukasi awal berbasis
            analisis teknis pasif untuk membantu kesiapan{" "}
            <strong>UU No. 27 Tahun 2022 (UU PDP)</strong> dan <strong>PP 33/2026</strong>. Hasil
            audit dan draf dokumen bukan merupakan nasihat hukum resmi.
          </p>
        </div>

        <div className="flex flex-col justify-between gap-4 text-sm text-slate-600 sm:flex-row sm:items-center">
          <div className="flex items-center gap-2">
            <Shield className="h-4 w-4 text-teal-700" aria-hidden="true" />
            <span>
              <strong>Zero PII Storage:</strong> IP mentah, email, dan draf kebijakan tidak disimpan
              di database.
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-4">
            <Link href="/kebijakan-privasi/" className="hover:text-teal-700 hover:underline">
              Kebijakan Privasi CekPDP.id
            </Link>
            <a
              href="https://github.com/farrelalghani/cekpdp"
              target="_blank"
              rel="noopener noreferrer"
              className="hover:text-teal-700 hover:underline"
            >
              Open Source (GitHub)
            </a>
          </div>
        </div>
      </div>
    </footer>
  );
}
