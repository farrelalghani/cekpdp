"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

const NAV_ITEMS = [
  { href: "/", label: "Audit Website" },
  { href: "/generator/", label: "Generator Privasi" },
  { href: "/asesmen/", label: "Asesmen PP 33/2026" },
  { href: "/kebijakan-privasi/", label: "Privasi Kami" },
];

export function Navbar() {
  const pathname = usePathname();

  return (
    <header className="sticky top-0 z-40 border-b border-slate-200/80 bg-white/90 backdrop-blur">
      <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3 sm:px-6">
        <Link href="/" className="flex items-center gap-2 font-bold text-slate-900">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl shadow-sm">
            <svg viewBox="0 0 32 32" fill="none" className="h-9 w-9" aria-hidden="true">
              <rect width="32" height="32" rx="8" fill="#0F766E" />
              <path
                d="M9 7.5C9 6.67 9.67 6 10.5 6H18.5L23 10.5V16.8C23 21.1 19.95 24.45 16 26C12.05 24.45 9 21.1 9 16.8V7.5Z"
                stroke="#FFFFFF"
                strokeWidth="2.2"
                strokeLinejoin="round"
              />
              <path d="M18.2 6.2V10.8H22.8" stroke="#FFFFFF" strokeWidth="2" strokeLinejoin="round" />
              <path
                d="M12.6 16.4L15 18.8L19.6 13.8"
                stroke="#5EEAD4"
                strokeWidth="2.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </span>
          <div className="leading-tight">
            <span className="block text-base tracking-tight">CekPDP.id</span>
            <span className="block text-[11px] font-medium text-teal-700">
              Siap PP 33/2026 • Zero PII
            </span>
          </div>
        </Link>

        <nav className="flex items-center gap-1 overflow-x-auto sm:gap-2" aria-label="Navigasi utama">
          {NAV_ITEMS.map((item) => {
            const isActive =
              item.href === "/"
                ? pathname === "/"
                : pathname.startsWith(item.href.replace(/\/$/, ""));
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  "whitespace-nowrap rounded-lg px-3 py-1.5 text-sm font-medium transition-colors",
                  isActive
                    ? "bg-teal-50 text-teal-800"
                    : "text-slate-600 hover:bg-slate-100 hover:text-slate-900",
                )}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>
      </div>
    </header>
  );
}
