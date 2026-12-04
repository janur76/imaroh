"use client";

import { useEffect, useMemo, useState } from "react";
import {
  DEFAULT_JADWAL_IMSAKIYAH_SIDOARJO,
  DEFAULT_PROGRAM_RAMADHAN,
  JadwalImsakiyahHari,
  ProgramRamadhanLink,
} from "@/lib/imsakiyah-sidoarjo";

interface ImsakiyahSidoarjoModalProps {
  open: boolean;
  onClose: () => void;
  jadwalBulanan?: JadwalImsakiyahHari[];
  programRamadhan?: ProgramRamadhanLink[];
  namaMasjid?: string;
  tanggalMulaiRamadhan?: string; // opsional YYYY-MM-DD
}

function getTodayHariNumber(list: JadwalImsakiyahHari[], startRamadhanIso?: string): number {
  if (!list.length) return 1;

  const nowWib = new Date(
    new Date().toLocaleString("en-US", { timeZone: "Asia/Jakarta" })
  );
  const yyyy = nowWib.getFullYear();
  const mm = String(nowWib.getMonth() + 1).padStart(2, "0");
  const dd = String(nowWib.getDate()).padStart(2, "0");
  const todayIso = `${yyyy}-${mm}-${dd}`;

  const directMatch = list.find((item) =>
    String(item.tanggalMasehi || "").trim().startsWith(todayIso)
  );
  if (directMatch) return directMatch.hari;

  if (startRamadhanIso && /^\d{4}-\d{2}-\d{2}$/.test(startRamadhanIso.trim())) {
    const clean = startRamadhanIso.trim();
    const startUtc = Date.UTC(
      Number(clean.slice(0, 4)),
      Number(clean.slice(5, 7)) - 1,
      Number(clean.slice(8, 10))
    );
    const todayUtc = Date.UTC(yyyy, nowWib.getMonth(), nowWib.getDate());
    const diffDays = Math.floor((todayUtc - startUtc) / 86_400_000) + 1;
    if (diffDays >= 1 && diffDays <= 30) {
      return diffDays;
    }
  }

  return list[0].hari;
}

export default function ImsakiyahSidoarjoModal({
  open,
  onClose,
  jadwalBulanan = DEFAULT_JADWAL_IMSAKIYAH_SIDOARJO,
  programRamadhan = DEFAULT_PROGRAM_RAMADHAN,
  namaMasjid = "Masjid Baitul Mu'minin",
  tanggalMulaiRamadhan,
}: ImsakiyahSidoarjoModalProps) {
  const list = jadwalBulanan.length > 0 ? jadwalBulanan : DEFAULT_JADWAL_IMSAKIYAH_SIDOARJO;
  const programs = programRamadhan.length > 0 ? programRamadhan : DEFAULT_PROGRAM_RAMADHAN;

  const todayHari = useMemo(
    () => getTodayHariNumber(list, tanggalMulaiRamadhan),
    [list, tanggalMulaiRamadhan]
  );

  const [selectedHari, setSelectedHari] = useState<number>(todayHari);

  useEffect(() => {
    if (open) {
      setSelectedHari(todayHari);
    }
  }, [open, todayHari]);

  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [open, onClose]);

  const activeJadwal = useMemo(() => {
    return list.find((item) => item.hari === selectedHari) || list[0];
  }, [list, selectedHari]);

  if (!open || !activeJadwal) return null;

  const waktuUtama = [
    { label: "Imsak", jam: activeJadwal.imsak, tone: "imsak" as const },
    { label: "Subuh", jam: activeJadwal.subuh, tone: "normal" as const },
    { label: "Dzuhur", jam: activeJadwal.dzuhur, tone: "normal" as const },
    { label: "Ashar", jam: activeJadwal.ashar, tone: "normal" as const },
    { label: "Maghrib (Buka)", jam: activeJadwal.maghrib, tone: "maghrib" as const },
    { label: "Isya / Tarawih", jam: activeJadwal.isya, tone: "normal" as const },
  ];

  return (
    <div
      className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="imsakiyah-sidoarjo-title"
    >
      <div
        className="bg-white rounded-3xl max-w-2xl w-full max-h-[92dvh] flex flex-col overflow-hidden shadow-2xl border-2 border-emerald-900/15 text-[#0b1c30]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header Modal Tetap */}
        <div className="shrink-0 p-4 sm:p-6 pb-3 sm:pb-4 border-b border-slate-100 bg-white">
          <div className="flex items-start justify-between gap-3 rounded-2xl bg-gradient-to-r from-[#022c22] via-[#064e3b] to-[#047857] text-white p-4 sm:p-5 shadow-md">
            <div className="min-w-0">
              <span className="inline-block text-[10px] font-extrabold uppercase tracking-wider text-amber-300 bg-white/10 border border-amber-300/35 px-2.5 py-0.5 rounded-full">
                Kab. Sidoarjo &bull; WIB
              </span>
              <h3
                id="imsakiyah-sidoarjo-title"
                className="text-lg sm:text-xl font-black text-white mt-1.5 leading-tight"
              >
                Jadwal Imsakiyah Sidoarjo
              </h3>
              <p className="text-xs text-emerald-100/90 mt-0.5 leading-relaxed">
                Panduan waktu sahur, imsak, berbuka puasa, dan agenda Ramadhan di {namaMasjid}.
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Tutup modal Jadwal Imsakiyah"
              className="px-3 py-1.5 rounded-xl bg-white/15 hover:bg-white/25 text-white border border-white/25 text-xs font-bold shrink-0 transition"
            >
              ✕ Tutup
            </button>
          </div>
        </div>

        {/* Area Isi Modal Scrollable */}
        <div className="flex-1 overflow-y-auto overscroll-contain px-4 py-4 sm:px-6 sm:py-5 space-y-5">
          {/* Pemilih Hari + Tombol Hari Ini */}
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-extrabold text-emerald-950">
                Pilih Hari: {activeJadwal.tanggalHijriah}
              </span>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setSelectedHari(todayHari)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-extrabold border transition ${
                    selectedHari === todayHari
                      ? "bg-emerald-700 text-amber-300 border-emerald-800"
                      : "bg-amber-400 hover:bg-amber-300 text-slate-950 border-amber-500 shadow-2xs"
                  }`}
                >
                  Hari Ini (H-{todayHari})
                </button>
                <span className="text-[11px] font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 rounded-full">
                  {activeJadwal.tanggalMasehi}
                </span>
              </div>
            </div>

            <div className="flex flex-row overflow-x-auto gap-1.5 pb-1.5">
              {list.map((item) => {
                const active = item.hari === activeJadwal.hari;
                return (
                  <button
                    key={item.hari}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setSelectedHari(item.hari)}
                    className={`shrink-0 px-3 py-1.5 rounded-xl text-xs font-extrabold border transition ${
                      active
                        ? "bg-[#064e3b] text-amber-300 border-[#064e3b] shadow-sm"
                        : "bg-slate-100 text-slate-700 border-slate-300 hover:bg-emerald-100 hover:text-emerald-950 hover:border-emerald-400"
                    }`}
                  >
                    H-{item.hari}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Grid 6 Waktu Shalat */}
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
            {waktuUtama.map((w) => {
              const isImsak = w.tone === "imsak";
              const isMaghrib = w.tone === "maghrib";
              return (
                <div
                  key={w.label}
                  className={`rounded-2xl p-3.5 border-2 transition flex flex-col justify-between min-h-[78px] min-w-0 ${
                    isImsak
                      ? "bg-gradient-to-br from-emerald-700 to-emerald-900 border-emerald-800 text-white shadow-sm"
                      : isMaghrib
                      ? "bg-gradient-to-br from-amber-400 to-amber-500 border-amber-500 text-slate-950 shadow-sm"
                      : "bg-slate-50 border-slate-200/90 text-slate-900"
                  }`}
                >
                  <span
                    className={`block text-[11px] font-extrabold uppercase tracking-wide leading-tight truncate ${
                      isImsak
                        ? "text-emerald-200"
                        : isMaghrib
                        ? "text-amber-950"
                        : "text-slate-600"
                    }`}
                  >
                    {w.label}
                  </span>
                  <strong
                    className={`block text-xl font-black tracking-tight mt-1 tabular-nums ${
                      isImsak ? "text-white" : isMaghrib ? "text-slate-950" : "text-slate-900"
                    }`}
                  >
                    {w.jam}{" "}
                    <span
                      className={`text-xs font-bold ${
                        isImsak
                          ? "text-emerald-200"
                          : isMaghrib
                          ? "text-amber-950/80"
                          : "text-slate-500"
                      }`}
                    >
                      WIB
                    </span>
                  </strong>
                </div>
              );
            })}
          </div>

          {activeJadwal.catatanProgram && (
            <div className="rounded-2xl bg-amber-100/85 border border-amber-300 border-l-4 border-l-amber-600 px-4 py-3 text-xs text-amber-950 shadow-2xs leading-relaxed break-words">
              <span className="font-extrabold uppercase tracking-wide text-amber-900">
                Agenda Hari Ini:{" "}
              </span>
              <span className="font-medium">{activeJadwal.catatanProgram}</span>
            </div>
          )}

          {/* 3 Kartu Terhubung ke Program Ramadhan */}
          <div className="space-y-2.5 pt-1">
            <div className="flex flex-wrap items-center justify-between gap-1">
              <h4 className="text-xs font-black uppercase tracking-wider text-emerald-950">
                Terhubung ke Program Ramadhan
              </h4>
              <span className="text-[11px] font-semibold text-emerald-700">
                Klik untuk menuju bagian
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 items-stretch">
              {programs.slice(0, 3).map((prog, idx) => {
                const isExternal = /^https?:\/\//i.test(prog.targetHref);
                return (
                  <a
                    key={prog.id || idx}
                    href={prog.targetHref || "#kajian"}
                    target={isExternal ? "_blank" : undefined}
                    rel={isExternal ? "noopener noreferrer" : undefined}
                    onClick={onClose}
                    className="group h-full min-w-0 rounded-2xl border-2 border-emerald-200/90 hover:border-emerald-600 bg-gradient-to-b from-emerald-50/70 to-white hover:from-emerald-100/70 hover:to-emerald-50/50 p-3.5 transition flex flex-col justify-between gap-3 shadow-2xs"
                  >
                    <div className="min-w-0">
                      {prog.badge && (
                        <span
                          className={`inline-block max-w-full truncate text-[10px] font-extrabold px-2.5 py-0.5 rounded-full mb-1.5 ${
                            idx === 1
                              ? "bg-amber-400 text-slate-950"
                              : "bg-emerald-700 text-white"
                          }`}
                        >
                          {prog.badge}
                        </span>
                      )}
                      <p className="text-xs font-extrabold text-slate-950 leading-snug group-hover:text-emerald-800 line-clamp-2 min-h-[2.1rem] break-words">
                        {prog.judul}
                      </p>
                      <p className="text-[11px] text-slate-600 mt-1 leading-relaxed line-clamp-3 break-words">
                        {prog.ringkasan}
                      </p>
                    </div>
                    <span className="text-[11px] font-extrabold text-emerald-800 group-hover:translate-x-0.5 transition inline-block shrink-0">
                      {isExternal ? "Buka tautan ↗" : "Buka bagian →"}
                    </span>
                  </a>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
