import type { Metadata } from "next";
import { Footer } from "@/components/layout/Footer";
import { Navbar } from "@/components/layout/Navbar";
import { PostHogProvider } from "@/components/providers/PostHogProvider";
import "./globals.css";

export const metadata: Metadata = {
  title: "CekPDP.id — Audit Kesiapan PP 33/2026 & Generator Kebijakan Privasi UU PDP",
  description:
    "Alat gratis berbasis AI untuk mengaudit kesiapan privasi website, asesmen 12 poin PP 33/2026, dan membuat draf Kebijakan Privasi sesuai UU No. 27/2022 (Zero PII Storage).",
  icons: {
    icon: "/favicon.svg",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="id">
      <body className="flex min-h-screen flex-col antialiased">
        <PostHogProvider>
          <Navbar />
          <main className="flex-1">{children}</main>
          <Footer />
        </PostHogProvider>
      </body>
    </html>
  );
}
