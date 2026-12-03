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

const DEFAULT_JADWAL_SIDOARJO: JadwalImsakiyahHari[] = Array.from({ length: 30 }, (_, idx) => {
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
        ? "Santunan / Buka Puasa Bersama Jamaah & Warga Sekitar"
        : "Shalat Tarawih berjamaah, tadarus Al-Qur'an, dan kultum ba'da Isya",
  };
});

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
    { label: "Imsak", jam: activeJadwal.imsak, highlight: true },
    { label: "Subuh", jam: activeJadwal.subuh, highlight: false },
    { label: "Dzuhur", jam: activeJadwal.dzuhur, highlight: false },
    { label: "Ashar", jam: activeJadwal.ashar, highlight: false },
    { label: "Maghrib (Buka)", jam: activeJadwal.maghrib, highlight: true },
    { label: "Isya / Tarawih", jam: activeJadwal.isya, highlight: false },
  ];

  return (
    <div
      className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 overflow-y-auto"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="imsakiyah-sidoarjo-title"
    >
      <div
        className="bg-white rounded-3xl max-w-2xl w-full p-5 sm:p-6 shadow-2xl border border-slate-100 space-y-5 my-auto text-[#0b1c30]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header Modal */}
        <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-3.5">
          <div>
            <span className="inline-block text-[10px] font-extrabold uppercase tracking-wider text-emerald-800 bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 rounded-full">
              Kab. Sidoarjo &bull; WIB
            </span>
            <h3
              id="imsakiyah-sidoarjo-title"
              className="text-lg sm:text-xl font-extrabold text-[#0b1c30] mt-1.5"
            >
              Jadwal Imsakiyah Sidoarjo
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Panduan waktu sahur, imsak, berbuka puasa, dan agenda Ramadhan di {namaMasjid}.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-xs font-bold text-slate-700 shrink-0"
          >
            ✕ Tutup
          </button>
        </div>

        {/* Pemilih Hari Ramadhan (Scroll Menyamping di HP) */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-xs">
            <span className="font-bold text-slate-700">
              Pilih Hari: {activeJadwal.tanggalHijriah}
            </span>
            <span className="text-[11px] text-slate-400">{activeJadwal.tanggalMasehi}</span>
          </div>
          <div className="flex flex-row overflow-x-auto gap-1.5 pb-1.5">
            {list.map((item) => {
              const active = item.hari === activeJadwal.hari;
              return (
                <button
                  key={item.hari}
                  type="button"
                  onClick={() => setSelectedHari(item.hari)}
                  className={`shrink-0 px-3 py-1.5 rounded-xl text-xs font-bold border transition ${
                    active
                      ? "bg-[#047857] text-white border-[#047857] shadow-xs"
                      : "bg-slate-50 text-slate-700 border-slate-200 hover:bg-emerald-50 hover:border-emerald-200"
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
          {waktuUtama.map((w) => (
            <div
              key={w.label}
              className={`rounded-2xl p-3.5 border ${
                w.highlight
                  ? "bg-emerald-50/90 border-emerald-200"
                  : "bg-slate-50/80 border-slate-200/80"
              }`}
            >
              <span
                className={`block text-[11px] font-bold ${
                  w.highlight ? "text-emerald-800" : "text-slate-500"
                }`}
              >
                {w.label}
              </span>
              <strong
                className={`block text-xl font-black tracking-tight mt-0.5 tabular-nums ${
                  w.highlight ? "text-[#022c22]" : "text-slate-900"
                }`}
              >
                {w.jam} <span className="text-xs font-semibold text-slate-500">WIB</span>
              </strong>
            </div>
          ))}
        </div>

        {activeJadwal.catatanProgram && (
          <div className="rounded-2xl bg-amber-50/80 border border-amber-200/80 px-4 py-3 text-xs text-amber-950">
            <span className="font-bold">Agenda Hari Ini: </span>
            {activeJadwal.catatanProgram}
          </div>
        )}

        {/* Koneksi Langsung ke Program Ramadhan */}
        <div className="space-y-2.5 pt-1">
          <div className="flex items-center justify-between">
            <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-700">
              Terhubung ke Program Ramadhan
            </h4>
            <span className="text-[11px] text-slate-400">Klik untuk menuju bagian</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            {programRamadhan.map((prog) => (
              <a
                key={prog.id}
                href={prog.targetHref}
                onClick={onClose}
                className="group rounded-2xl border border-slate-200 hover:border-emerald-400 bg-white hover:bg-emerald-50/40 p-3.5 transition flex flex-col justify-between gap-2"
              >
                <div>
                  {prog.badge && (
                    <span className="inline-block text-[10px] font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full mb-1">
                      {prog.badge}
                    </span>
                  )}
                  <p className="text-xs font-extrabold text-slate-900 leading-snug group-hover:text-emerald-800">
                    {prog.judul}
                  </p>
                  <p className="text-[11px] text-slate-500 mt-1 leading-relaxed">
                    {prog.ringkasan}
                  </p>
                </div>
                <span className="text-[11px] font-bold text-emerald-700">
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
