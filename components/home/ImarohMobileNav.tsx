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
  { label: "Laporan Inventaris Masjid", href: "#inventaris-masjid", badge: "Aset" },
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
          <div className="fixed inset-0 z-[9999] flex justify-start">
            <div
              onClick={closeMenu}
              className="fixed inset-0 bg-slate-950/60 backdrop-blur-[2px]"
              aria-hidden="true"
            />

            <nav
              id="imaroh-public-drawer"
              aria-label="Navigasi Cepat Portal Imaroh MBM"
              className="relative z-10 flex h-[100dvh] w-80 max-w-[85vw] flex-col justify-between bg-white shadow-2xl border-r border-emerald-200/80 overflow-hidden"
            >
              <div className="overflow-y-auto">
                {/* Header Drawer Gelap agar Logo Putih Tetap Kontras */}
                <div className="bg-gradient-to-br from-[#022c22] via-[#064e3b] to-[#047857] p-5 text-white border-b border-emerald-800/60">
                  <div className="flex items-center justify-between gap-2.5">
                    <div className="flex items-center gap-3 min-w-0">
                      {validLogo ? (
                        <div className="h-10 w-10 rounded-2xl bg-white/10 border border-white/20 p-1.5 flex items-center justify-center shrink-0">
                          <img
                            src={validLogo}
                            alt={namaMasjid}
                            className="h-full w-full object-contain"
                          />
                        </div>
                      ) : (
                        <div className="h-10 w-10 rounded-2xl bg-white/10 border border-white/20 text-white flex items-center justify-center text-lg shrink-0">
                          🕌
                        </div>
                      )}
                      <div className="min-w-0">
                        <p className="text-sm font-extrabold text-white truncate">
                          {namaMasjid}
                        </p>
                        {lokasiSingkat && (
                          <p className="text-[11px] font-medium text-emerald-200/90 truncate">
                            {lokasiSingkat}
                          </p>
                        )}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={closeMenu}
                      aria-label="Tutup menu"
                      className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-bold shrink-0 transition"
                    >
                      ✕
                    </button>
                  </div>
                </div>

                <div className="p-4">
                  <p className="mb-2 px-2 text-[10px] font-extrabold uppercase tracking-wider text-emerald-800/70">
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
              </div>

              <div className="border-t border-slate-100 p-4 bg-slate-50/70">
                <a
                  href={adminHref}
                  onClick={closeMenu}
                  className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-[#064e3b] to-[#047857] hover:brightness-110 text-white px-4 py-2.5 text-xs font-bold shadow-sm transition"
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
        className="inline-flex h-10 w-10 sm:h-11 sm:w-11 items-center justify-center rounded-2xl border border-white/20 bg-white/10 hover:bg-white/20 hover:border-amber-300/50 text-white shadow-[0_4px_14px_-4px_rgba(0,0,0,0.35)] active:scale-95 transition shrink-0"
      >
        {open ? (
          <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4">
            <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
          </svg>
        ) : (
          <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4">
            <path strokeLinecap="round" strokeLinejoin="round" d="M4 6.5h16M4 12h16M4 17.5h16" />
          </svg>
        )}
      </button>

      {drawerOverlay}
    </>
  );
}
