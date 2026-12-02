"use client";

import React, { useEffect, useState } from "react";
import { createPortal } from "react-dom";

export interface NavSectionItem {
  label: string;
  href: string;
  badge?: string;
}

const DEFAULT_SECTIONS: NavSectionItem[] = [
  { label: "Ringkasan Kas & Saldo", href: "#ringkasan-kas" },
  { label: "Rincian Pos Dana (ISAK 35)", href: "#pos-dana" },
  { label: "Mutasi Kas Terbaru", href: "#mutasi" },
  { label: "Transfer Bank & QRIS", href: "#qris" },
  { label: "Agenda & Jadwal Kajian", href: "#kajian" },
  { label: "Kalkulator Zakat", href: "#kalkulator-zakat", badge: "Zakat" },
  { label: "Berita & Syiar MBM", href: "#syiar-masjid" },
];

interface ImarohMobileNavProps {
  namaMasjid?: string;
  lokasiSingkat?: string;
  logoUrl?: string;
  items?: NavSectionItem[];
  adminHref?: string;
}

export default function ImarohMobileNav({
  namaMasjid = "Masjid Baitul Mu'minin",
  lokasiSingkat = "Perum Citra Mandiri Regency",
  logoUrl,
  items = DEFAULT_SECTIONS,
  adminHref = "/admin/login",
}: ImarohMobileNavProps) {
  const [open, setOpen] = useState(false);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!open) return;

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };

    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKeyDown);

    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  const closeMenu = () => setOpen(false);
  const validLogo = typeof logoUrl === "string" && logoUrl.trim().length > 0 ? logoUrl : "";

  const drawerOverlay =
    open && mounted
      ? createPortal(
          <div className="fixed inset-0 z-[9999] flex justify-end">
            <div
              onClick={closeMenu}
              className="fixed inset-0 bg-slate-950/50 backdrop-blur-[1px]"
              aria-hidden="true"
            />

            <nav
              id="imaroh-public-drawer"
              aria-label="Navigasi Cepat Portal Imaroh MBM"
              className="relative z-10 flex h-[100dvh] w-80 max-w-[85vw] flex-col justify-between bg-white p-5 shadow-2xl border-l border-emerald-100"
            >
              <div className="overflow-y-auto pr-0.5">
                <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-4">
                  <div className="flex items-center gap-2.5 min-w-0">
                    {validLogo ? (
                      <img
                        src={validLogo}
                        alt={namaMasjid}
                        className="h-9 w-9 rounded-full object-contain shrink-0"
                      />
                    ) : (
                      <span className="text-xl shrink-0">🕌</span>
                    )}
                    <div className="min-w-0">
                      <p className="text-sm font-extrabold text-[#0b1c30] truncate">
                        {namaMasjid}
                      </p>
                      {lokasiSingkat && (
                        <p className="text-[11px] text-slate-500 truncate">
                          {lokasiSingkat}
                        </p>
                      )}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={closeMenu}
                    aria-label="Tutup menu"
                    className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 text-xs font-bold shrink-0"
                  >
                    ✕
                  </button>
                </div>

                <p className="mt-4 mb-2 px-2 text-[10px] font-extrabold uppercase tracking-wider text-slate-400">
                  Lompat ke Bagian Halaman
                </p>

                <ul className="space-y-1">
                  {items.map((item) => (
                    <li key={item.href}>
                      <a
                        href={item.href}
                        onClick={closeMenu}
                        className="flex items-center justify-between rounded-xl px-3.5 py-2.5 text-xs sm:text-sm font-semibold text-slate-700 hover:bg-emerald-50 hover:text-[#047857] transition"
                      >
                        <span>{item.label}</span>
                        {item.badge && (
                          <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-[10px] font-bold text-[#047857]">
                            {item.badge}
                          </span>
                        )}
                      </a>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="border-t border-slate-100 pt-4 mt-3">
                <a
                  href={adminHref}
                  onClick={closeMenu}
                  className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 px-4 py-2.5 text-xs font-bold text-[#047857] transition"
                >
                  <span>🔐</span>
                  <span>Login Takmir / Admin</span>
                </a>
              </div>
            </nav>
          </div>,
          document.body
        )
      : null;

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-expanded={open}
        aria-controls="imaroh-public-drawer"
        aria-label={open ? "Tutup menu navigasi" : "Buka menu navigasi"}
        className="inline-flex h-9 w-9 sm:h-10 sm:w-10 items-center justify-center rounded-xl border border-emerald-200 bg-emerald-50 text-[#047857] hover:bg-emerald-100 transition shrink-0"
      >
        {open ? (
          <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
            <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
          </svg>
        ) : (
          <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
            <path strokeLinecap="round" strokeLinejoin="round" d="M4 6h16M4 12h16M4 18h16" />
          </svg>
        )}
      </button>

      {drawerOverlay}
    </>
  );
}
