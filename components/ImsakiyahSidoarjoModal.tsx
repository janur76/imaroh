"use client";

import { useEffect, useMemo, useState } from "react";

export interface JadwalImsakiyahHari {
  hari: number;
  tanggalMasehi: string;
  tanggalHijriah: string;
  imsak: string;
  subuh: string;
  dzuhur: string;
  ashar: string;
  maghrib: string;
  isya: string;
  catatanProgram?: string;
}

export interface ProgramRamadhanLink {
  id: string;
  judul: string;
  ringkasan: string;
  targetHref: string;
  badge?: string;
}

interface ImsakiyahSidoarjoModalProps {
  open: boolean;
  onClose: () => void;
  jadwalBulanan?: JadwalImsakiyahHari[];
  programRamadhan?: ProgramRamadhanLink[];
  namaMasjid?: string;
}

const DEFAULT_JADWAL_SIDOARJO: JadwalImsakiyahHari[] = Array.from(
  { length: 30 },
  (_, idx) => {
    const hari = idx + 1;
    const imsakMenit = Math.max(0, 12 - Math.floor(idx / 3));
    const subuhMenit = imsakMenit + 10;
    const maghribMenit = Math.min(59, 54 - Math.floor(idx / 4));
    const pad = (n: number) => String(n).padStart(2, "0");

    return {
      hari,
      tanggalMasehi: `Hari ke-${hari} Ramadhan`,
      tanggalHijriah: `${hari} Ramadhan`,
      imsak: `04:${pad(imsakMenit)}`,
      subuh: `04:${pad(subuhMenit)}`,
      dzuhur: "11:44",
      ashar: "15:05",
      maghrib: `17:${pad(maghribMenit)}`,
      isya: "19:08",
      catatanProgram:
        hari % 7 === 0
          ? "Santunan & Buka Puasa Bersama Jamaah & Warga Sekitar"
          : "Shalat Tarawih berjamaah, tadarus Al-Qur'an, dan kultum ba'da Isya",
    };
  }
);

const DEFAULT_PROGRAM_RAMADHAN: ProgramRamadhanLink[] = [
  {
    id: "kajian-tarawih",
    badge: "Ibadah & Kajian",
    judul: "Jadwal Tarawih, Tadarus & Kultum",
    ringkasan: "Pantau agenda imam, kultum, dan kajian tematik Ramadhan di masjid.",
    targetHref: "#kajian",
  },
  {
    id: "takjil-syiar",
    badge: "Syiar Ramadhan",
    judul: "Program Takjil, Buka Bersama & Syiar",
    ringkasan: "Lihat program syiar, buka puasa bersama, dan kegiatan sosial Ramadhan.",
    targetHref: "#syiar-masjid",
  },
  {
    id: "infak-zakat",
    badge: "Dana & Transparansi",
    judul: "Infak Buka Puasa, Zakat & Mutasi Kas",
    ringkasan: "Salurkan amanah lewat BSI/QRIS atau cek rekap mutasi kas secara terbuka.",
    targetHref: "#qris",
  },
];

export default function ImsakiyahSidoarjoModal({
  open,
  onClose,
  jadwalBulanan = DEFAULT_JADWAL_SIDOARJO,
  programRamadhan = DEFAULT_PROGRAM_RAMADHAN,
  namaMasjid = "Masjid Baitul Mu'minin",
}: ImsakiyahSidoarjoModalProps) {
  const list = jadwalBulanan.length > 0 ? jadwalBulanan : DEFAULT_JADWAL_SIDOARJO;
  const [selectedHari, setSelectedHari] = useState<number>(list[0]?.hari ?? 1);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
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
      className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 overflow-y-auto"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="imsakiyah-sidoarjo-title"
    >
      <div
        className="bg-white rounded-3xl max-w-2xl w-full p-5 sm:p-6 shadow-2xl border-2 border-emerald-900/15 space-y-5 my-auto text-[#0b1c30]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header Modal dengan Aksen Emerald Gelap & Emas */}
        <div className="flex items-start justify-between gap-3 rounded-2xl bg-gradient-to-r from-[#022c22] via-[#064e3b] to-[#047857] text-white p-4 sm:p-5 shadow-md">
          <div>
            <span className="inline-block text-[10px] font-extrabold uppercase tracking-wider text-amber-300 bg-white/10 border border-amber-300/35 px-2.5 py-0.5 rounded-full">
              Kab. Sidoarjo &bull; WIB
            </span>
            <h3
              id="imsakiyah-sidoarjo-title"
              className="text-lg sm:text-xl font-black text-white mt-1.5"
            >
              Jadwal Imsakiyah Sidoarjo
            </h3>
            <p className="text-xs text-emerald-100/90 mt-0.5">
              Panduan waktu sahur, imsak, berbuka puasa, dan agenda Ramadhan di {namaMasjid}.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="px-3 py-1.5 rounded-xl bg-white/15 hover:bg-white/25 text-white border border-white/25 text-xs font-bold shrink-0 transition"
          >
            ✕ Tutup
          </button>
        </div>

        {/* Pemilih Hari Ramadhan */}
        <div className="space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="font-extrabold text-emerald-950">
              Pilih Hari: {activeJadwal.tanggalHijriah}
            </span>
            <span className="text-[11px] font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 rounded-full">
              {activeJadwal.tanggalMasehi}
            </span>
          </div>
          <div className="flex flex-row overflow-x-auto gap-1.5 pb-1.5">
            {list.map((item) => {
              const active = item.hari === activeJadwal.hari;
              return (
                <button
                  key={item.hari}
                  type="button"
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

        {/* Grid 6 Waktu Shalat & Imsakiyah */}
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
          {waktuUtama.map((w) => {
            const isImsak = w.tone === "imsak";
            const isMaghrib = w.tone === "maghrib";
            return (
              <div
                key={w.label}
                className={`rounded-2xl p-3.5 border-2 transition ${
                  isImsak
                    ? "bg-gradient-to-br from-emerald-700 to-emerald-900 border-emerald-800 text-white shadow-sm"
                    : isMaghrib
                    ? "bg-gradient-to-br from-amber-400 to-amber-500 border-amber-500 text-slate-950 shadow-sm"
                    : "bg-slate-50 border-slate-200/90 text-slate-900"
                }`}
              >
                <span
                  className={`block text-[11px] font-extrabold uppercase tracking-wide ${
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
                  className={`block text-xl font-black tracking-tight mt-0.5 tabular-nums ${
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
          <div className="rounded-2xl bg-amber-100/85 border border-amber-300 border-l-4 border-l-amber-600 px-4 py-3 text-xs text-amber-950 shadow-2xs">
            <span className="font-extrabold uppercase tracking-wide text-amber-900">
              Agenda Hari Ini:{" "}
            </span>
            <span className="font-medium">{activeJadwal.catatanProgram}</span>
          </div>
        )}

        {/* Koneksi Langsung ke Program Ramadhan */}
        <div className="space-y-2.5 pt-1">
          <div className="flex items-center justify-between">
            <h4 className="text-xs font-black uppercase tracking-wider text-emerald-950">
              Terhubung ke Program Ramadhan
            </h4>
            <span className="text-[11px] font-semibold text-emerald-700">Klik untuk menuju bagian</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            {programRamadhan.map((prog, idx) => (
              <a
                key={prog.id}
                href={prog.targetHref}
                onClick={onClose}
                className="group rounded-2xl border-2 border-emerald-200/90 hover:border-emerald-600 bg-gradient-to-b from-emerald-50/70 to-white hover:from-emerald-100/70 hover:to-emerald-50/50 p-3.5 transition flex flex-col justify-between gap-2.5 shadow-2xs"
              >
                <div>
                  {prog.badge && (
                    <span
                      className={`inline-block text-[10px] font-extrabold px-2.5 py-0.5 rounded-full mb-1.5 ${
                        idx === 1
                          ? "bg-amber-400 text-slate-950"
                          : "bg-emerald-700 text-white"
                      }`}
                    >
                      {prog.badge}
                    </span>
                  )}
                  <p className="text-xs font-extrabold text-slate-950 leading-snug group-hover:text-emerald-800">
                    {prog.judul}
                  </p>
                  <p className="text-[11px] text-slate-600 mt-1 leading-relaxed">
                    {prog.ringkasan}
                  </p>
                </div>
                <span className="text-[11px] font-extrabold text-emerald-800 group-hover:translate-x-0.5 transition inline-block">
                  Buka bagian →
                </span>
              </a>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
