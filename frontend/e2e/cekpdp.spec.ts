import { expect, test } from "@playwright/test";

test.describe("CekPDP.id End-to-End Flows", () => {
  test("landing page renders and executes mocked URL scan cleanly", async ({ page }) => {
    await page.route("**/api/v1/stats", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          total_scans: 42,
          total_policies_generated: 19,
          avg_compliance_score: 64.5,
        }),
      });
    });

    await page.route("**/api/v1/scan", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          scan_id: "550e8400-e29b-41d4-a716-446655440000",
          target_host: "contoh-umkm.id",
          compliance_score: 65,
          risk_level: "MEDIUM",
          checks: {
            https_enabled: true,
            privacy_policy_found: false,
            privacy_policy_url: null,
            trackers_detected: ["Google Analytics", "Meta Pixel"],
            personal_data_forms: 1,
            security_headers: {
              HSTS: true,
              CSP: false,
              "Referrer-Policy": false,
              "X-Content-Type-Options": true,
            },
            privacy_contact_found: false,
            policy_clauses_found: [],
          },
          ai_summary:
            "Website sudah menggunakan HTTPS, namun belum ditemukan tautan Kebijakan Privasi yang jelas.",
          recommendations: [
            "Tambahkan halaman Kebijakan Privasi di footer website.",
            "Jelaskan penggunaan Google Analytics dan Meta Pixel.",
            "Sediakan kontak resmi untuk hak penghapusan data pribadi.",
          ],
          disclaimer:
            "Hasil ini merupakan analisis teknis awal untuk edukasi dan bukan merupakan nasihat hukum resmi.",
          llm_provider: "gemini",
          cached: false,
        }),
      });
    });

    await page.goto("/");
    await expect(page.getByRole("heading", { name: /Audit Kesiapan/i })).toBeVisible();
    await expect(page.getByText(/Disclaimer Hukum/i)).toBeVisible();

    await page.fill("#scan-url-input", "https://contoh-umkm.id");
    await page.getByRole("button", { name: /Audit Sekarang/i }).click();

    await expect(page.getByTestId("scan-results")).toBeVisible();
    await expect(page.getByTestId("compliance-score")).toHaveText("65");
    await expect(page.getByTestId("risk-badge")).toHaveText("Cukup Baik");
    await expect(page.getByText("Google Analytics", { exact: true })).toBeVisible();
    await expect(page.getByText("Meta Pixel", { exact: true })).toBeVisible();
  });

  test("privacy policy generator renders sanitized HTML and markdown tabs", async ({ page }) => {
    await page.route("**/api/v1/generate-policy", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          markdown_content: "# Kebijakan Privasi Kedai Kopi Nusantara\n\nKontak: privasi@kopi.id",
          html_content:
            "<h1>Kebijakan Privasi Kedai Kopi Nusantara</h1><script>window.__xss=true</script><p>Kontak: privasi@kopi.id</p>",
          generated_at: "2027-01-16T08:00:00Z",
          llm_provider: "deterministic_template",
        }),
      });
    });

    await page.goto("/generator/");
    await page.fill("#business-name", "Kedai Kopi Nusantara");
    await page.fill("#website-url", "https://kopi.id");
    await page.fill("#contact-email", "privasi@kopi.id");
    await page.getByRole("button", { name: /Buat Draf Kebijakan Privasi/i }).click();

    await expect(page.getByTestId("policy-output")).toBeVisible();
    await expect(
      page.getByRole("heading", { name: "Kebijakan Privasi Kedai Kopi Nusantara" }),
    ).toBeVisible();
    const xssTriggered = await page.evaluate(() => Boolean((window as { __xss?: boolean }).__xss));
    expect(xssTriggered).toBe(false);

    await page.getByRole("button", { name: "markdown" }).click();
    await expect(page.locator("pre")).toContainText("# Kebijakan Privasi Kedai Kopi Nusantara");
  });

  test("12-point PP 33/2026 assessment evaluates triggers and privacy policy page loads", async ({
    page,
  }) => {
    await page.route("**/api/v1/assess", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          readiness_score: 50,
          risk_level: "MEDIUM",
          has_specific_data: true,
          requires_dpia: true,
          requires_dpo: false,
          action_items: ["Susun ROPA sesuai Pasal 74 PP 33/2026."],
          ropa_markdown: "# Draf ROPA",
          incident_notice_markdown: "# Template 3x24 Jam",
          disclaimer: "Edukasi awal, bukan nasihat hukum resmi.",
        }),
      });
    });

    await page.goto("/asesmen/");
    await page.fill("#org-label", "Klinik Digital Bandung");
    await page.getByText(/Memproses Data Pribadi Spesifik/i).click();
    await page.getByRole("button", { name: /Evaluasi Kesiapan PP 33\/2026/i }).click();

    await expect(page.getByTestId("assessment-result")).toBeVisible();
    await expect(page.getByText("Wajib DPIA (AI/Spesifik)")).toBeVisible();

    await page.goto("/kebijakan-privasi/");
    await expect(
      page.getByRole("heading", { name: "Kebijakan Privasi CekPDP.id" }),
    ).toBeVisible();
  });
});
