import type { RiskLevel } from "@/lib/types";

interface ComplianceGaugeProps {
  score: number;
  riskLevel: RiskLevel;
}

const RISK_META: Record<
  RiskLevel,
  { label: string; stroke: string; badgeClass: string; textClass: string }
> = {
  LOW: {
    label: "Siap UU PDP",
    stroke: "#0f766e",
    badgeClass: "bg-teal-50 text-teal-800 border-teal-200",
    textClass: "text-teal-700",
  },
  MEDIUM: {
    label: "Cukup Baik",
    stroke: "#d97706",
    badgeClass: "bg-amber-50 text-amber-800 border-amber-200",
    textClass: "text-amber-700",
  },
  HIGH: {
    label: "Perlu Perbaikan Mendesak",
    stroke: "#dc2626",
    badgeClass: "bg-rose-50 text-rose-800 border-rose-200",
    textClass: "text-rose-700",
  },
};

export function ComplianceGauge({ score, riskLevel }: ComplianceGaugeProps) {
  const meta = RISK_META[riskLevel];
  const radius = 56;
  const circumference = 2 * Math.PI * radius;
  const clampedScore = Math.max(0, Math.min(100, score));
  const offset = circumference - (clampedScore / 100) * circumference;

  return (
    <div className="flex flex-col items-center justify-center gap-3">
      <div className="relative h-36 w-36">
        <svg className="h-full w-full -rotate-90" viewBox="0 0 140 140" aria-hidden="true">
          <circle
            cx="70"
            cy="70"
            r={radius}
            fill="none"
            stroke="#e2e8f0"
            strokeWidth="12"
          />
          <circle
            cx="70"
            cy="70"
            r={radius}
            fill="none"
            stroke={meta.stroke}
            strokeWidth="12"
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={offset}
            className="transition-all duration-700 ease-out"
          />
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <span
            className={`text-4xl font-extrabold tracking-tight ${meta.textClass}`}
            data-testid="compliance-score"
          >
            {clampedScore}
          </span>
          <span className="text-xs font-medium text-slate-500">dari 100</span>
        </div>
      </div>

      <span
        className={`inline-flex items-center rounded-full border px-3 py-1 text-xs font-semibold ${meta.badgeClass}`}
        data-testid="risk-badge"
      >
        {meta.label}
      </span>
    </div>
  );
}
