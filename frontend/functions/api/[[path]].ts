interface PagesContext {
  request: Request;
  env: Record<string, string | undefined>;
  params: { path?: string | string[] };
}

type RiskLevel = "HIGH" | "MEDIUM" | "LOW";

const DISCLAIMER =
  "Hasil ini merupakan analisis teknis awal untuk edukasi dan bukan merupakan nasihat hukum resmi.";

const MAX_RESPONSE_BYTES = 2_097_152;
const MAX_REDIRECTS = 5;
const BLOCKED_HOSTS = new Set(["localhost", "localhost.localdomain"]);
const BLOCKED_SUFFIXES = [".local", ".localhost", ".internal", ".home.arpa"];

const scanStats = {
  totalScans: 0,
  totalPolicies: 0,
  scoreSum: 0,
};

const scanCache = new Map<string, { expiresAt: number; payload: Record<string, unknown> }>();

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
    },
  });
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function isDisallowedIp(host: string): boolean {
  const clean = host.replace(/^\[|\]$/g, "").toLowerCase();
  if (clean === "::1" || clean === "::" || clean.startsWith("fc") || clean.startsWith("fd") || clean.startsWith("fe80:")) {
    return true;
  }
  const ipv4Mapped = clean.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/);
  const ip = ipv4Mapped ? ipv4Mapped[1] : clean;
  const parts = ip.split(".").map((p) => Number(p));
  if (parts.length !== 4 || parts.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) {
    return false;
  }
  const [a, b] = parts;
  if (a === 0 || a === 10 || a === 127) return true;
  if (a === 169 && b === 254) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 168) return true;
  if (a === 100 && b >= 64 && b <= 127) return true;
  if (a >= 224) return true;
  return false;
}

function validateAndNormalizeUrl(rawUrl: string): URL {
  let cleaned = rawUrl.trim();
  if (!cleaned) {
    throw new Error("URL tidak boleh kosong.");
  }
  if (!cleaned.includes("://")) {
    cleaned = `https://${cleaned}`;
  }
  let parsed: URL;
  try {
    parsed = new URL(cleaned);
  } catch {
    throw new Error("Format URL tidak valid.");
  }
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    throw new Error("INVALID_SCHEME: Hanya skema http:// dan https:// yang diizinkan.");
  }
  if (parsed.username || parsed.password) {
    throw new Error("INVALID_SCHEME: URL dengan kredensial (user:pass@) tidak diizinkan.");
  }
  parsed.hash = "";
  return parsed;
}

function assertSafeHost(hostname: string): void {
  const host = hostname.trim().toLowerCase().replace(/\.+$/, "");
  if (!host) throw new Error("SSRF: Nama domain tidak valid.");
  if (BLOCKED_HOSTS.has(host) || BLOCKED_SUFFIXES.some((s) => host.endsWith(s))) {
    throw new Error("SSRF: Akses ke host lokal atau jaringan internal diblokir.");
  }
  if (isDisallowedIp(host)) {
    throw new Error("SSRF: Akses ke alamat IP privat atau internal diblokir.");
  }
}

async function sha256Hex(value: string): Promise<string> {
  const data = new TextEncoder().encode(value.trim().toLowerCase().replace(/\.+$/, ""));
  const digest = await crypto.subtle.digest("SHA-256", data);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

async function fetchPublicPage(rawUrl: string): Promise<{
  finalUrl: string;
  targetHost: string;
  headers: Headers;
  html: string;
  httpsEnabled: boolean;
}> {
  let current = validateAndNormalizeUrl(rawUrl);
  const visited = new Set<string>();

  for (let hop = 0; hop <= MAX_REDIRECTS; hop += 1) {
    assertSafeHost(current.hostname);
    const key = current.toString();
    if (visited.has(key)) {
      throw new Error("FETCH: Terdeteksi redirect melingkar pada URL target.");
    }
    visited.add(key);

    const res = await fetch(key, {
      method: "GET",
      redirect: "manual",
      signal: AbortSignal.timeout(8000),
      headers: {
        "User-Agent": "CekPDPBot/1.0 (+https://cekpdp.pages.dev; Passive UU PDP Scanner)",
        Accept: "text/html,application/xhtml+xml;q=0.9,*/*;q=0.1",
      },
    });

    if ([301, 302, 303, 307, 308].includes(res.status)) {
      const location = res.headers.get("location");
      if (!location) throw new Error("FETCH: Pengalihan tidak memiliki header Location.");
      current = validateAndNormalizeUrl(new URL(location, current).toString());
      continue;
    }

    const buffer = await res.arrayBuffer();
    const sliced = buffer.byteLength > MAX_RESPONSE_BYTES ? buffer.slice(0, MAX_RESPONSE_BYTES) : buffer;
    const html = new TextDecoder("utf-8", { fatal: false }).decode(sliced);
    return {
      finalUrl: key,
      targetHost: current.hostname.toLowerCase(),
      headers: res.headers,
      html,
      httpsEnabled: current.protocol === "https:",
    };
  }
  throw new Error("FETCH: Terlalu banyak pengalihan (redirect) pada URL target.");
}

function parseAuditHtml(html: string, headers: Headers, baseUrl: string, httpsEnabled: boolean) {
  const lowerHtml = html.toLowerCase();
  const securityHeaders: Record<string, boolean> = {
    HSTS: Boolean(headers.get("strict-transport-security")),
    CSP: Boolean(headers.get("content-security-policy")),
    "Referrer-Policy": Boolean(headers.get("referrer-policy")),
    "X-Content-Type-Options": Boolean(headers.get("x-content-type-options")),
  };

  let privacyPolicyUrl: string | null = null;
  const anchorRegex = /<a\s+[^>]*href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi;
  const privacyKeywords = [
    "kebijakan privasi",
    "kebijakan-privasi",
    "privacy policy",
    "privacy-policy",
    "privacy_policy",
    "perlindungan data",
    "privasi",
    "privacy",
    "/pdp",
  ];
  let match: RegExpExecArray | null;
  while ((match = anchorRegex.exec(html)) !== null) {
    const href = match[1].trim();
    if (!href || /^(#|javascript:|mailto:|tel:)/i.test(href)) continue;
    const anchorText = match[2].replace(/<[^>]+>/g, " ").toLowerCase();
    const combined = `${anchorText} ${href.toLowerCase()}`;
    if (privacyKeywords.some((kw) => combined.includes(kw))) {
      try {
        const resolved = new URL(href, baseUrl);
        if (resolved.protocol === "http:" || resolved.protocol === "https:") {
          privacyPolicyUrl = resolved.toString();
          break;
        }
      } catch {
        // Ignore malformed relative href
      }
    }
  }

  const trackerDefs: Array<[string, string[]]> = [
    ["Google Analytics", ["googletagmanager.com", "google-analytics.com", "gtag(", "ga("]],
    ["Meta Pixel", ["connect.facebook.net", "fbevents.js", "fbq("]],
    ["TikTok Pixel", ["analytics.tiktok.com", "ttq.load"]],
    ["Hotjar", ["static.hotjar.com", "hj("]],
    ["Microsoft Clarity", ["clarity.ms/tag", "window.clarity"]],
    ["Mixpanel", ["cdn.mxpnl.com", "mixpanel.init"]],
    ["PostHog", ["posthog.com", "posthog.init"]],
  ];
  const trackersDetected = trackerDefs
    .filter(([, sigs]) => sigs.some((sig) => lowerHtml.includes(sig)))
    .map(([name]) => name);

  const formRegex = /<form\b[^>]*>([\s\S]*?)<\/form>/gi;
  const piiRegex = /\b(email|e-mail|tel|phone|telepon|no_hp|hp|whatsapp|wa|nik|ktp|alamat|address|nama|name|password)\b/i;
  let personalDataForms = 0;
  let formMatch: RegExpExecArray | null;
  while ((formMatch = formRegex.exec(html)) !== null) {
    const inner = formMatch[1];
    if (/type=["']?(email|tel|password)["']?/i.test(inner) || piiRegex.test(inner)) {
      personalDataForms += 1;
    }
  }

  const privacyContactFound = /(mailto:(?:privasi|privacy|dpo|ppdp|cs|support|admin|kontak)@|\b(?:privasi|privacy|dpo|ppdp)@[a-z0-9.-]+\.[a-z]{2,})/i.test(html);

  let score = 0;
  if (httpsEnabled) score += 25;
  if (privacyPolicyUrl) score += 30;
  const presentHeaders = Object.values(securityHeaders).filter(Boolean).length;
  score += Math.round((presentHeaders / 4) * 15);
  if (privacyContactFound) score += 10;

  let transparency = 20;
  if (trackersDetected.length > 0 && !privacyPolicyUrl) transparency -= 10;
  if (personalDataForms > 0 && !privacyPolicyUrl) transparency -= 10;
  if (trackersDetected.length >= 3 && !privacyPolicyUrl) transparency -= 5;
  score += Math.max(transparency, 0);
  score = Math.max(0, Math.min(100, score));

  const riskLevel: RiskLevel = score >= 75 ? "LOW" : score >= 45 ? "MEDIUM" : "HIGH";

  const riskText =
    riskLevel === "LOW"
      ? "relatif siap menghadapi kewajiban dasar UU PDP & PP 33/2026"
      : riskLevel === "MEDIUM"
        ? "memiliki fondasi dasar, namun masih ada celah kepatuhan penting"
        : "memerlukan perbaikan mendesak agar sesuai kaidah UU PDP & PP 33/2026";

  const summaryParts = [`Skor kesiapan awal website berada di ${score}/100 (${riskText}).`];
  if (!httpsEnabled) summaryParts.push("Koneksi belum menggunakan HTTPS.");
  if (!privacyPolicyUrl) summaryParts.push("Tautan Kebijakan Privasi belum terdeteksi di halaman utama.");
  if (trackersDetected.length > 0) summaryParts.push(`Terdeteksi tracker pihak ketiga (${trackersDetected.join(", ")}).`);
  if (personalDataForms > 0) summaryParts.push(`Ditemukan ${personalDataForms} formulir yang berpotensi mengumpulkan data pribadi.`);

  const recommendations: string[] = [];
  if (!httpsEnabled) recommendations.push("Aktifkan sertifikat SSL/TLS (HTTPS) dan alihkan seluruh trafik HTTP ke HTTPS.");
  if (!privacyPolicyUrl) recommendations.push("Tambahkan halaman Kebijakan Privasi berbahasa Indonesia di footer website.");
  if (trackersDetected.length > 0) {
    recommendations.push(`Cantumkan penjelasan penggunaan tracker (${trackersDetected.join(", ")}) serta opsi persetujuan cookie.`);
  }
  if (personalDataForms > 0) {
    recommendations.push("Tambahkan pemberitahuan tujuan pengumpulan data dan checkbox persetujuan yang tidak pre-checked di formulir.");
  }
  const missingHeaders = Object.entries(securityHeaders).filter(([, ok]) => !ok).map(([k]) => k);
  if (missingHeaders.length > 0) {
    recommendations.push(`Pasang HTTP security header yang belum ada (${missingHeaders.join(", ")}).`);
  }
  if (!privacyContactFound) {
    recommendations.push("Sediakan kontak resmi (misal privasi@domainanda.id) untuk hak akses dan penghapusan data.");
  }
  if (recommendations.length === 0) {
    recommendations.push("Lakukan tinjauan berkala minimal 6 bulan sekali terhadap ROPA (Pasal 74) dan vendor pihak ketiga.");
  }

  return {
    checks: {
      https_enabled: httpsEnabled,
      privacy_policy_found: Boolean(privacyPolicyUrl),
      privacy_policy_url: privacyPolicyUrl,
      trackers_detected: trackersDetected,
      personal_data_forms: personalDataForms,
      security_headers: securityHeaders,
      privacy_contact_found: privacyContactFound,
      policy_clauses_found: [] as string[],
    },
    compliance_score: score,
    risk_level: riskLevel,
    ai_summary: summaryParts.join(" "),
    recommendations: recommendations.slice(0, 5),
  };
}

function buildPolicyContent(input: {
  business_name: string;
  website_url: string;
  business_category: string;
  data_collected: string[];
  third_party_services: string[];
  contact_email: string;
  retention_months: number;
}) {
  const categoryMap: Record<string, string> = {
    UMKM_RETAIL: "UMKM / Toko Online / Ritel",
    EDUKASI: "Lembaga Pendidikan / Sekolah / Kursus",
    KESEHATAN: "Klinik / Layanan Kesehatan",
    JASA: "Layanan Jasa / Konsultan / Agensi",
    SAAS_DIGITAL: "Aplikasi Digital / SaaS / Startup",
    KOMUNITAS: "Organisasi / Komunitas / Yayasan",
    LAINNYA: "Usaha / Institusi Umum",
  };
  const catLabel = categoryMap[input.business_category] || "Usaha / Institusi Umum";
  const dateStr = new Date().toLocaleDateString("id-ID", { day: "2-digit", month: "long", year: "numeric" });
  const dataItems = input.data_collected.length > 0 ? input.data_collected : ["Data komunikasi yang diberikan secara sukarela"];
  const thirdItems =
    input.third_party_services.length > 0
      ? input.third_party_services
      : ["Saat ini tidak membagikan data pribadi kepada pihak ketiga untuk pemasaran."];

  const markdown = `# Kebijakan Privasi ${input.business_name}

**Tanggal Berlaku:** ${dateStr}  
**Kategori Pengendali Data:** ${catLabel}  
**Situs Web:** ${input.website_url}

## 1. Komitmen Perlindungan Data Pribadi
${input.business_name} berkomitmen melindungi privasi dan Data Pribadi pengguna sesuai **UU No. 27 Tahun 2022 (UU PDP)** dan **PP Nomor 33 Tahun 2026**.

## 2. Jenis Data Pribadi yang Dikumpulkan
${dataItems.map((i) => `- ${i}`).join("\n")}

## 3. Dasar Hukum & Tujuan Pemrosesan (Pasal 20 & 30 UU PDP)
Kami memproses Data Pribadi berdasarkan persetujuan eksplisit, pelaksanaan kontrak/transaksi, dan/atau kewajiban hukum untuk mengoperasikan layanan, memproses pesanan, dan memenuhi ketentuan regulasi.

## 4. Layanan Pihak Ketiga & Prosesor Data
${thirdItems.map((i) => `- ${i}`).join("\n")}

## 5. Jangka Waktu Penyimpanan (Retensi Data)
Data disimpan selama diperlukan untuk tujuan pemrosesan atau hingga **${input.retention_months} bulan** sejak interaksi terakhir, kemudian dihapus atau dianonimkan secara aman.

## 6. Hak Subjek Data Pribadi (Pasal 6–13 UU PDP)
Anda berhak mengakses, memperoleh salinan, memperbarui, menarik persetujuan, meminta penghapusan, serta mengajukan keberatan atas pemrosesan otomatis.

## 7. Keamanan & Notifikasi Insiden (3 × 24 Jam)
Kami menerapkan enkripsi HTTPS/TLS dan pembatasan akses. Jika terjadi kegagalan pelindungan data, pemberitahuan tertulis disampaikan paling lambat **3 x 24 jam kalender** sesuai Pasal 46 UU PDP & PP 33/2026.

## 8. Kontak Pengendali Data / PPDP
- **Email Privasi:** ${input.contact_email}
- **Situs Web:** ${input.website_url}

---
*Catatan: Draf ini dibuat sebagai alat bantu edukasi awal oleh CekPDP.id dan bukan merupakan nasihat hukum resmi.*`;

  const html = [
    `<h1>Kebijakan Privasi ${escapeHtml(input.business_name)}</h1>`,
    `<p><strong>Tanggal Berlaku:</strong> ${escapeHtml(dateStr)}<br/><strong>Kategori:</strong> ${escapeHtml(catLabel)}<br/><strong>Situs Web:</strong> ${escapeHtml(input.website_url)}</p>`,
    `<h2>1. Komitmen Perlindungan Data Pribadi</h2><p>${escapeHtml(input.business_name)} berkomitmen melindungi Data Pribadi sesuai <strong>UU No. 27 Tahun 2022 (UU PDP)</strong> dan <strong>PP 33/2026</strong>.</p>`,
    `<h2>2. Jenis Data Pribadi yang Dikumpulkan</h2><ul>${dataItems.map((i) => `<li>${escapeHtml(i)}</li>`).join("")}</ul>`,
    `<h2>3. Dasar Hukum & Tujuan Pemrosesan (Pasal 20 & 30)</h2><p>Pemrosesan dilakukan berdasarkan persetujuan eksplisit, pelaksanaan kontrak/transaksi, dan kewajiban hukum.</p>`,
    `<h2>4. Layanan Pihak Ketiga & Prosesor Data</h2><ul>${thirdItems.map((i) => `<li>${escapeHtml(i)}</li>`).join("")}</ul>`,
    `<h2>5. Jangka Waktu Retensi</h2><p>Data disimpan hingga <strong>${input.retention_months} bulan</strong> sejak interaksi terakhir sebelum dihapus atau dianonimkan.</p>`,
    `<h2>6. Hak Subjek Data Pribadi (Pasal 6–13)</h2><p>Anda berhak mengakses, memperbaiki, menarik persetujuan, dan meminta penghapusan Data Pribadi Anda.</p>`,
    `<h2>7. Keamanan & Notifikasi Insiden 3 × 24 Jam</h2><p>Pemberitahuan tertulis kegagalan pelindungan data disampaikan maksimal <strong>3 × 24 jam kalender</strong> sesuai Pasal 46 UU PDP.</p>`,
    `<h2>8. Kontak Privasi / PPDP</h2><ul><li><strong>Email:</strong> ${escapeHtml(input.contact_email)}</li><li><strong>Situs Web:</strong> ${escapeHtml(input.website_url)}</li></ul>`,
    `<hr/><p><em>Catatan: Draf ini merupakan alat bantu edukasi awal oleh CekPDP.id dan bukan nasihat hukum resmi.</em></p>`,
  ].join("\n");

  return { markdown, html, generatedAt: new Date().toISOString() };
}

function evaluateAssessment(body: Record<string, unknown>) {
  const org = String(body.organization_label || "Organisasi Anda").trim() || "Organisasi Anda";
  const hasSpecific = Boolean(body.processes_specific_data);
  const usesAi = Boolean(body.uses_ai_ml_profiling);
  const largeScale = Boolean(body.large_scale_monitoring);
  const crossBorder = Boolean(body.cross_border_transfer);
  const requiresDpia = hasSpecific || usesAi || largeScale;
  const requiresDpo = (hasSpecific && largeScale) || Boolean(body.public_service_processing);

  const controls: Array<[string, string]> = [
    ["has_privacy_policy", "Susun dan publikasikan Kebijakan Privasi Bahasa Indonesia di footer."],
    ["has_ropa", "Buat Daftar Aktivitas Pemrosesan Data (ROPA) sesuai Pasal 74 PP 33/2026."],
    ["has_processor_agreement", "Siapkan perjanjian pemrosesan data tertulis dengan vendor (Pasal 14)."],
    ["has_consent_mechanism", "Pasang persetujuan eksplisit (checkbox tidak tercentang otomatis)."],
    ["has_retention_policy", "Tetapkan jadwal retensi dan penghapusan data secara berkala."],
    ["has_incident_sop_72h", "Susun SOP deteksi dan notifikasi insiden maksimal 3×24 jam kalender."],
    ["has_data_subject_channel", "Sediakan kanal resmi hak akses, koreksi, dan hapus data."],
    ["has_encryption_rbac", "Terapkan enkripsi HTTPS/TLS, pembatasan akses (RBAC), dan log dasar."],
  ];

  const passed = controls.filter(([k]) => Boolean(body[k])).length;
  const score = Math.round((passed / controls.length) * 100);
  const actionItems = controls.filter(([k]) => !body[k]).map(([, msg]) => msg);
  if (requiresDpia) {
    actionItems.unshift("Prioritas Tinggi: Lakukan Penilaian Dampak Pelindungan Data (DPIA) sesuai Pasal 34 UU PDP & Pasal 120–122 PP 33/2026.");
  }
  if (requiresDpo) {
    actionItems.unshift("Prioritas Tinggi: Tunjuk Petugas Pelindungan Data Pribadi (PPDP/DPO) sesuai Pasal 53 UU PDP.");
  }
  if (crossBorder) {
    actionItems.push("Verifikasi kecukupan pelindungan data negara tujuan untuk transfer lintas batas.");
  }

  const riskLevel: RiskLevel = score >= 75 && !(requiresDpia && !body.has_ropa) ? "LOW" : score >= 45 ? "MEDIUM" : "HIGH";
  const dateStr = new Date().toLocaleDateString("id-ID", { day: "2-digit", month: "long", year: "numeric" });

  const ropaMarkdown = `# Draf ROPA — Daftar Aktivitas Pemrosesan Data (Pasal 74 PP 33/2026)\n\n**Pengendali Data:** ${org}\n**Tanggal:** ${dateStr}\n\n| Aktivitas | Klasifikasi Data | AI/ML | Retensi | Pengamanan |\n| :--- | :--- | :--- | :--- | :--- |\n| Formulir & layanan | ${hasSpecific ? "Umum & Spesifik" : "Umum"} | ${usesAi ? "Ya (Wajib DPIA)" : "Tidak"} | Maks. 24 bln | HTTPS, RBAC |\n| Analitik & transaksi | Umum | ${usesAi ? "Ya" : "Tidak"} | Sesuai regulasi | Minimisasi data |\n`;
  const incidentMarkdown = `# Template Pemberitahuan Insiden (3 × 24 Jam)\n*Pasal 46 UU PDP & PP 33/2026*\n\n**Pengendali Data:** ${org}\n**Tanggal Deteksi:** [ISI TANGGAL & JAM WIB]\n**Batas Notifikasi:** [ISI +72 JAM]\n\n1. Data yang terungkap & jumlah subjek terdampak\n2. Kronologi & penyebab teknis\n3. Langkah pemulihan & kontak darurat PPDP\n`;

  return {
    readiness_score: score,
    risk_level: riskLevel,
    has_specific_data: hasSpecific,
    requires_dpia: requiresDpia,
    requires_dpo: requiresDpo,
    action_items: actionItems.slice(0, 8),
    ropa_markdown: ropaMarkdown,
    incident_notice_markdown: incidentMarkdown,
    disclaimer: DISCLAIMER,
  };
}

export async function onRequest(context: PagesContext): Promise<Response> {
  const { request, params } = context;
  const segments = Array.isArray(params.path) ? params.path : params.path ? [params.path] : [];
  const route = `/${segments.join("/")}`;
  const method = request.method.toUpperCase();

  if (method === "GET" && route === "/v1/health") {
    return jsonResponse({ status: "ok", version: "1.0.0", runtime: "cloudflare-pages-functions" });
  }

  if (method === "GET" && route === "/v1/stats") {
    const avg = scanStats.totalScans > 0 ? Math.round((scanStats.scoreSum / scanStats.totalScans) * 10) / 10 : 0;
    return jsonResponse({
      total_scans: scanStats.totalScans,
      total_policies_generated: scanStats.totalPolicies,
      avg_compliance_score: avg,
    });
  }

  if (method === "POST" && route === "/v1/scan") {
    let body: { url?: string };
    try {
      body = (await request.json()) as { url?: string };
    } catch {
      return jsonResponse({ detail: "Payload JSON tidak valid." }, 400);
    }
    if (!body.url || typeof body.url !== "string") {
      return jsonResponse({ detail: "URL website wajib diisi." }, 422);
    }

    let normalized: URL;
    try {
      normalized = validateAndNormalizeUrl(body.url);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "URL tidak valid.";
      return jsonResponse({ detail: msg.replace(/^[A-Z_]+:\s*/, "") }, 422);
    }

    try {
      assertSafeHost(normalized.hostname);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Host diblokir.";
      return jsonResponse({ detail: msg.replace(/^[A-Z_]+:\s*/, "") }, 400);
    }

    const domainHash = await sha256Hex(normalized.hostname);
    const cached = scanCache.get(domainHash);
    if (cached && Date.now() < cached.expiresAt) {
      return jsonResponse({ ...cached.payload, cached: true });
    }

    try {
      const fetched = await fetchPublicPage(normalized.toString());
      const audit = parseAuditHtml(fetched.html, fetched.headers, fetched.finalUrl, fetched.httpsEnabled);
      const payload = {
        scan_id: crypto.randomUUID(),
        target_host: fetched.targetHost,
        compliance_score: audit.compliance_score,
        risk_level: audit.risk_level,
        checks: audit.checks,
        ai_summary: audit.ai_summary,
        recommendations: audit.recommendations,
        disclaimer: DISCLAIMER,
        llm_provider: "edge_deterministic",
        cached: false,
      };
      scanCache.set(domainHash, { expiresAt: Date.now() + 86_400_000, payload });
      scanStats.totalScans += 1;
      scanStats.scoreSum += audit.compliance_score;
      return jsonResponse(payload);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Gagal menghubungi website target.";
      if (msg.startsWith("SSRF:")) {
        return jsonResponse({ detail: msg.replace(/^SSRF:\s*/, "") }, 400);
      }
      if (msg.startsWith("INVALID_SCHEME:")) {
        return jsonResponse({ detail: msg.replace(/^INVALID_SCHEME:\s*/, "") }, 422);
      }
      return jsonResponse({ detail: msg.replace(/^FETCH:\s*/, "") }, 502);
    }
  }

  if (method === "POST" && route === "/v1/generate-policy") {
    let body: Record<string, unknown>;
    try {
      body = (await request.json()) as Record<string, unknown>;
    } catch {
      return jsonResponse({ detail: "Payload JSON tidak valid." }, 400);
    }
    const businessName = String(body.business_name || "").trim();
    const websiteUrl = String(body.website_url || "").trim();
    const contactEmail = String(body.contact_email || "").trim();
    if (!businessName || !websiteUrl || !contactEmail) {
      return jsonResponse({ detail: "Nama usaha, URL website, dan email kontak wajib diisi." }, 422);
    }
    const dataCollected = Array.isArray(body.data_collected) ? body.data_collected.map(String) : [];
    const thirdParties = Array.isArray(body.third_party_services) ? body.third_party_services.map(String) : [];
    const retention = Math.max(1, Math.min(120, Math.round(Number(body.retention_months) || 24)));

    const generated = buildPolicyContent({
      business_name: businessName,
      website_url: websiteUrl,
      business_category: String(body.business_category || "UMKM_RETAIL"),
      data_collected: dataCollected,
      third_party_services: thirdParties,
      contact_email: contactEmail,
      retention_months: retention,
    });
    scanStats.totalPolicies += 1;
    return jsonResponse({
      markdown_content: generated.markdown,
      html_content: generated.html,
      generated_at: generated.generatedAt,
      llm_provider: "edge_deterministic",
    });
  }

  if (method === "POST" && route === "/v1/assess") {
    let body: Record<string, unknown>;
    try {
      body = (await request.json()) as Record<string, unknown>;
    } catch {
      return jsonResponse({ detail: "Payload JSON tidak valid." }, 400);
    }
    return jsonResponse(evaluateAssessment(body));
  }

  return jsonResponse({ detail: "Endpoint tidak ditemukan." }, 404);
}
