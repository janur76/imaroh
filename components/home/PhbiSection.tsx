"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { buildPhotoCandidates } from "@/lib/syiar";
import { DEFAULT_PHBI_AGENDAS, PhbiAgendaRecord } from "@/lib/phbi";

export default function PhbiSection() {
  const [agendas, setAgendas] = useState<PhbiAgendaRecord[]>(DEFAULT_PHBI_AGENDAS);
  const [activeIndex, setActiveIndex] = useState(0);
  const [posterFallbackIdx, setPosterFallbackIdx] = useState(0);

  useEffect(() => {
    fetch("/api/phbi", { cache: "no-store" })
      .then((res) => res.json())
      .then((data) => {
        if (data?.ok && Array.isArray(data.items) && data.items.length > 0) {
          setAgendas(data.items);
          setActiveIndex(0);
          setPosterFallbackIdx(0);
        }
      })
      .catch(() => {});
  }, []);

  const safeIndex = activeIndex < agendas.length ? activeIndex : 0;
  const agenda = agendas[safeIndex] || DEFAULT_PHBI_AGENDAS[0];

  const posterRaw = agenda.poster_url || "/phbi_isra.jpg";
  const posterCandidates = buildPhotoCandidates(posterRaw);
  const posterSrc =
    posterCandidates[Math.min(posterFallbackIdx, Math.max(0, posterCandidates.length - 1))] ||
    posterRaw;

  const catatanDanaText =
    agenda.catatan_dana ||
    `Seluruh pemasukan dan pembiayaan acara dicatat pada mutasi kas dengan label ${
      agenda.label_kas || "[PHBI]"
    } agar saldo kas operasional utama tetap bersih dan mudah ditelusuri.`;

  return (
    <section id="phbi" className="py-12 md:py-16 bg-slate-50/80">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Header Section */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-6">
          <div className="flex items-center gap-3">
            <span className="w-1.5 h-8 rounded-full bg-emerald-600" />
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-emerald-700">
                {agenda.label_atas || "Syiar Masjid Baitul Mu'minin"}
              </p>
              <h2 className="text-2xl md:text-3xl font-bold text-slate-900">
                Agenda PHBI Terdekat
              </h2>
            </div>
          </div>

          {agenda.badge_tanggal && (
            <span className="inline-flex items-center gap-2 self-start sm:self-auto rounded-full bg-emerald-50 border border-emerald-200 px-3.5 py-1.5 text-xs font-semibold text-emerald-800">
              <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
              {agenda.badge_tanggal}
            </span>
          )}
        </div>

        {/* Navigasi Pill Ringkas jika terdapat lebih dari 1 Agenda PHBI yang Tayang */}
        {agendas.length > 1 && (
          <div className="flex flex-wrap items-center gap-2 mb-6">
            <span className="text-xs font-semibold text-slate-500 mr-1">
              Agenda PHBI:
            </span>
            {agendas.map((item, idx) => {
              const isActive = idx === safeIndex;
              const pillTitle = item.tag_peringatan || item.judul;
              return (
                <button
                  key={item.id || item.slug || idx}
                  type="button"
                  onClick={() => {
                    setActiveIndex(idx);
                    setPosterFallbackIdx(0);
                  }}
                  className={`inline-flex items-center gap-2 rounded-full px-3.5 py-1.5 text-xs font-semibold transition border ${
                    isActive
                      ? "bg-emerald-600 text-white border-emerald-600 shadow-sm"
                      : "bg-white text-slate-700 border-slate-200 hover:bg-emerald-50 hover:border-emerald-200 hover:text-emerald-800"
                  }`}
                >
                  <span>{pillTitle}</span>
                  {item.badge_tanggal && (
                    <span
                      className={`text-[11px] font-normal ${
                        isActive ? "text-emerald-100" : "text-slate-400"
                      }`}
                    >
                      • {item.badge_tanggal}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        )}

        {/* Konten Utama: Poster Vertikal Utuh + Kartu Informasi */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Kolom Poster PHBI (Utuh Tanpa Crop) */}
          <div className="lg:col-span-5 flex justify-center">
            <div className="w-full max-w-[360px] rounded-3xl overflow-hidden border border-slate-200 bg-[#0d2f45] shadow-md">
              <img
                src={posterSrc}
                alt={`Poster ${agenda.judul} Masjid Baitul Mu'minin Citra Mandiri Regency`}
                onError={() => setPosterFallbackIdx((i) => i + 1)}
                className="w-full h-auto block object-contain"
              />
            </div>
          </div>

          {/* Kolom Detail Agenda, Ajakan & Pencatatan Keuangan */}
          <div className="lg:col-span-7 rounded-3xl bg-white border border-slate-200/80 p-6 sm:p-8 shadow-sm flex flex-col justify-between gap-6">
            <div className="space-y-5">
              <div className="flex flex-wrap items-center gap-2">
                {agenda.tag_peringatan && (
                  <span className="rounded-full bg-emerald-600 px-3 py-1 text-xs font-semibold text-white">
                    {agenda.tag_peringatan}
                  </span>
                )}
                {agenda.tag_lokasi && (
                  <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-medium text-slate-700">
                    {agenda.tag_lokasi}
                  </span>
                )}
              </div>

              <h3 className="text-2xl sm:text-3xl font-bold text-slate-900 leading-snug">
                {agenda.judul}
              </h3>

              <p className="text-sm sm:text-base text-slate-600 leading-relaxed">
                {agenda.deskripsi}
              </p>

              {/* Info Ringkas */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 pt-1">
                <div className="rounded-2xl bg-slate-50 border border-slate-100 p-4">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                    Perkiraan Waktu
                  </p>
                  <p className="mt-1 text-sm font-bold text-slate-800">
                    {agenda.waktu_utama || "Menunggu penetapan"}
                  </p>
                  <p className="mt-0.5 text-xs text-slate-500">
                    {agenda.waktu_catatan || "Jadwal rinci mengikuti penetapan takmir"}
                  </p>
                </div>

                <div className="rounded-2xl bg-slate-50 border border-slate-100 p-4">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                    Lokasi &amp; Kreasi Syiar
                  </p>
                  <p className="mt-1 text-sm font-bold text-slate-800">
                    {agenda.lokasi_utama || "Masjid Baitul Mu'minin"}
                  </p>
                  <p className="mt-0.5 text-xs text-slate-500">
                    {agenda.lokasi_catatan || "Citra Mandiri Regency"}
                  </p>
                </div>
              </div>

              {/* Catatan Alur Kas PHBI */}
              <div className="rounded-2xl bg-emerald-50/80 border border-emerald-100 p-4">
                <p className="text-xs font-bold uppercase tracking-wider text-emerald-900 mb-1">
                  Transparansi Dana &amp; Pembiayaan PHBI
                </p>
                <p className="text-xs sm:text-sm text-emerald-900/90 leading-relaxed">
                  {catatanDanaText}
                </p>
              </div>
            </div>

            {/* Tombol Navigasi ke Section yang Sudah Ada */}
            <div className="pt-4 border-t border-slate-100 flex flex-wrap items-center gap-3">
              <Link
                href="#qris"
                className="inline-flex items-center justify-center rounded-xl bg-emerald-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700 transition"
              >
                Info Infak / Donasi
              </Link>
              <Link
                href="#mutasi"
                className="inline-flex items-center justify-center rounded-xl bg-white border border-slate-200 px-5 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 transition"
              >
                Lihat Mutasi Kas
              </Link>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
