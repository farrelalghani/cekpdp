import type {
  AssessmentPayload,
  AssessmentResponse,
  GeneratePolicyPayload,
  GeneratePolicyResponse,
  PublicStats,
  ScanResponse,
} from "./types";

const API_BASE = (
  process.env.NEXT_PUBLIC_API_BASE_URL || "http://127.0.0.1:8000"
).replace(/\/+$/, "");

async function requestJson<T>(
  path: string,
  options: RequestInit & { timeoutMs?: number } = {},
): Promise<T> {
  const { timeoutMs = 20000, ...fetchOptions } = options;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetch(`${API_BASE}${path}`, {
      ...fetchOptions,
      signal: controller.signal,
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
        ...(fetchOptions.headers || {}),
      },
    });

    if (!response.ok) {
      let detail = "Terjadi kesalahan pada server. Silakan coba kembali.";
      try {
        const body = (await response.json()) as { detail?: string };
        if (typeof body.detail === "string" && body.detail.trim()) {
          detail = body.detail;
        }
      } catch {
        // Ignore JSON parse errors on error responses
      }
      throw new Error(detail);
    }

    return (await response.json()) as T;
  } catch (err) {
    if (err instanceof Error && err.name === "AbortError") {
      throw new Error(
        "Waktu permintaan habis. Pastikan koneksi stabil dan website target dapat diakses.",
      );
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

export function scanWebsite(url: string): Promise<ScanResponse> {
  return requestJson<ScanResponse>("/api/v1/scan", {
    method: "POST",
    body: JSON.stringify({ url }),
    timeoutMs: 25000,
  });
}

export function generatePolicy(
  payload: GeneratePolicyPayload,
): Promise<GeneratePolicyResponse> {
  return requestJson<GeneratePolicyResponse>("/api/v1/generate-policy", {
    method: "POST",
    body: JSON.stringify(payload),
    timeoutMs: 25000,
  });
}

export function submitAssessment(
  payload: AssessmentPayload,
): Promise<AssessmentResponse> {
  return requestJson<AssessmentResponse>("/api/v1/assess", {
    method: "POST",
    body: JSON.stringify(payload),
    timeoutMs: 15000,
  });
}

export async function fetchPublicStats(): Promise<PublicStats | null> {
  try {
    return await requestJson<PublicStats>("/api/v1/stats", {
      method: "GET",
      timeoutMs: 5000,
    });
  } catch {
    return null;
  }
}
