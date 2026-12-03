"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { buildPhotoCandidates } from "@/lib/syiar";
import { DEFAULT_PHBI_AGENDAS, PhbiAgendaRecord } from "@/lib/phbi";

function WhatsAppIcon({ className = "w-3.5 h-3.5" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" className={className}>
      <path d="M12.031 2c-5.516 0-9.969 4.357-9.969 9.733 0 1.714.455 3.388 1.32 4.863L2 22l5.568-1.434a10.07 10.07 0 0 0 4.463 1.045h.004c5.515 0 9.965-4.357 9.965-9.733 0-2.601-1.037-5.046-2.92-6.885A10.036 10.036 0 0 0 12.031 2Zm5.822 13.806c-.244.674-1.418 1.288-1.976 1.37-.505.075-1.145.107-1.844-.115-.425-.135-.97-.314-1.668-.612-2.934-1.242-4.85-4.142-4.997-4.334-.147-.192-1.193-1.554-1.193-2.965 0-1.41.755-2.104 1.024-2.39.269-.287.586-.359.781-.359.196 0 .391.002.562.01.18.009.423-.067.661.494.244.578.831 1.988.904 2.132.073.145.122.313.024.506-.097.193-.146.313-.293.482-.146.169-.307.377-.439.506-.146.144-.299.301-.128.59.17.289.757 1.225 1.625 1.982 1.117.975 2.058 1.278 2.351 1.422.293.145.464.121.635-.073.171-.193.732-.837.927-1.125.195-.289.391-.241.659-.145.269.096 1.707.79 2 .934.293.145.488.217.561.337.074.121.074.7-.17 1.374Z" />
    </svg>
  );
}

function FacebookIcon({ className = "w-3.5 h-3.5" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" className={className}>
      <path d="M13.5 22v-8.2h2.76l.41-3.2H13.5V8.56c0-.93.26-1.56 1.6-1.56h1.71V4.14c-.3-.04-1.31-.13-2.5-.13-2.47 0-4.16 1.51-4.16 4.28v2.31H7.35v3.2h2.79V22h3.36Z" />
    </svg>
  );
}

function buildPhbiDetailUrl(agenda: PhbiAgendaRecord, origin: string): string {
  const base = origin || "https://imaroh.kalibu.id";
  const slug = String(agenda.slug || agenda.id || "terdekat").trim();
  return `${base}/phbi/${encodeURIComponent(slug)}`;
}

function buildPhbiShareText(agenda: PhbiAgendaRecord, shareUrl: string): string {
  const header = agenda.label_atas || "Syiar Masjid Baitul Mu'minin";
  const lines = [
    `🕌 *${header}*`,
    `*${agenda.judul}*`,
    agenda.deskripsi ? String(agenda.deskripsi).trim() : "",
  ].filter(Boolean);

  if (agenda.waktu_utama) {
    lines.push(`🗓️ Waktu: ${agenda.waktu_utama}`);
  }
  if (agenda.lokasi_utama) {
    lines.push(`📍 Lokasi: ${agenda.lokasi_utama}`);
  }
  lines.push(`Info agenda: ${shareUrl}`);

  return lines.join("\n\n");
}

function PhbiShareButtons({
  agenda,
  origin,
}: {
  agenda: PhbiAgendaRecord;
  origin: string;
}) {
  const shareUrl = buildPhbiDetailUrl(agenda, origin);
  const shareText = buildPhbiShareText(agenda, shareUrl);

  const waHref = `https://wa.me/?text=${encodeURIComponent(shareText)}`;
  const fbHref = `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(shareUrl)}`;

  return (
    <div
      className="inline-flex items-center gap-1.5"
      role="group"
      aria-label={`Bagikan ${agenda.judul}`}
    >
      <a
        href={waHref}
        target="_blank"
        rel="noopener noreferrer"
        className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 px-3 py-2 text-xs font-semibold transition"
        title="Bagikan agenda PHBI ke WhatsApp / WA Group"
        aria-label={`Bagikan ${agenda.judul} ke WhatsApp`}
      >
        <WhatsAppIcon className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
        <span>WA</span>
      </a>
      <a
        href={fbHref}
        target="_blank"
        rel="noopener noreferrer"
        className="inline-flex items-center gap-1.5 rounded-xl bg-sky-50 hover:bg-sky-100 text-sky-800 border border-sky-200 px-3 py-2 text-xs font-semibold transition"
        title="Bagikan agenda PHBI ke Facebook"
        aria-label={`Bagikan ${agenda.judul} ke Facebook`}
      >
        <FacebookIcon className="w-3.5 h-3.5 text-sky-700 shrink-0" />
        <span>FB</span>
      </a>
    </div>
  );
}

function PhbiAgendaCard({
  item,
  origin,
}: {
  item: PhbiAgendaRecord;
  origin: string;
}) {
  const [posterFallbackIdx, setPosterFallbackIdx] = useState(0);

  const posterRaw = item.poster_url || "/phbi_isra.jpg";
  const posterCandidates = buildPhotoCandidates(posterRaw);
  const posterSrc =
    posterCandidates[Math.min(posterFallbackIdx, Math.max(0, posterCandidates.length - 1))] ||
    posterRaw;

  const catatanDanaText =
    item.catatan_dana ||
    `Seluruh pemasukan dan pembiayaan acara dicatat pada mutasi kas dengan label ${
      item.label_kas || "[PHBI]"
    } agar saldo kas operasional utama tetap bersih dan mudah ditelusuri.`;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Kolom Poster PHBI (Utuh Tanpa Crop) */}
      <div className="lg:col-span-5 flex justify-center">
        <div className="w-full max-w-[360px] rounded-3xl overflow-hidden border border-slate-200 bg-[#0d2f45] shadow-md">
          <img
            src={posterSrc}
            alt={`Poster ${item.judul} Masjid Baitul Mu'minin Citra Mandiri Regency`}
            onError={() => setPosterFallbackIdx((i) => i + 1)}
            className="w-full h-auto block object-contain"
          />
        </div>
      </div>

      {/* Kolom Detail Agenda, Ajakan & Pencatatan Keuangan */}
      <div className="lg:col-span-7 rounded-3xl bg-white border border-slate-200/80 p-6 sm:p-8 shadow-sm flex flex-col justify-between gap-6">
        <div className="space-y-5">
          <div className="flex flex-wrap items-center gap-2">
            {item.tag_peringatan && (
              <span className="rounded-full bg-emerald-600 px-3 py-1 text-xs font-semibold text-white">
                {item.tag_peringatan}
              </span>
            )}
            {item.tag_lokasi && (
              <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-medium text-slate-700">
                {item.tag_lokasi}
              </span>
            )}
          </div>

          <h3 className="text-2xl sm:text-3xl font-bold text-slate-900 leading-snug">
            {item.judul}
          </h3>

          <p className="text-sm sm:text-base text-slate-600 leading-relaxed">
            {item.deskripsi}
          </p>

          {/* Info Ringkas */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 pt-1">
            <div className="rounded-2xl bg-slate-50 border border-slate-100 p-4">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                Perkiraan Waktu
              </p>
              <p className="mt-1 text-sm font-bold text-slate-800">
                {item.waktu_utama || "Menunggu penetapan"}
              </p>
              <p className="mt-0.5 text-xs text-slate-500">
                {item.waktu_catatan || "Jadwal rinci mengikuti penetapan takmir"}
              </p>
            </div>

            <div className="rounded-2xl bg-slate-50 border border-slate-100 p-4">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                Lokasi &amp; Kreasi Syiar
              </p>
              <p className="mt-1 text-sm font-bold text-slate-800">
                {item.lokasi_utama || "Masjid Baitul Mu'minin"}
              </p>
              <p className="mt-0.5 text-xs text-slate-500">
                {item.lokasi_catatan || "Citra Mandiri Regency"}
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

        {/* Tombol Navigasi & Share ke Section yang Sudah Ada */}
        <div className="pt-4 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3">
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

          <PhbiShareButtons agenda={item} origin={origin} />
        </div>
      </div>
    </div>
  );
}

export default function PhbiSection() {
  const [origin, setOrigin] = useState("");
  const [agendas, setAgendas] = useState<PhbiAgendaRecord[]>(DEFAULT_PHBI_AGENDAS);
  const [activeIndex, setActiveIndex] = useState(0);
  const scrollRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (typeof window !== "undefined") {
      setOrigin(window.location.origin);
    }

    fetch("/api/phbi", { cache: "no-store" })
      .then((res) => res.json())
      .then((data) => {
        if (data?.ok && Array.isArray(data.items) && data.items.length > 0) {
          setAgendas(data.items);
          setActiveIndex(0);
        }
      })
      .catch(() => {});
  }, []);

  const safeIndex = activeIndex < agendas.length ? activeIndex : 0;
  const activeAgenda = agendas[safeIndex] || DEFAULT_PHBI_AGENDAS[0];

  const handleMobileScroll = () => {
    const el = scrollRef.current;
    if (!el || agendas.length <= 1) return;
    const firstCard = el.firstElementChild as HTMLElement | null;
    const step = firstCard ? firstCard.offsetWidth + 16 : el.clientWidth * 0.88;
    if (step <= 0) return;
    const idx = Math.min(agendas.length - 1, Math.max(0, Math.round(el.scrollLeft / step)));
    setActiveIndex(idx);
  };

  const selectAgendaIndex = (idx: number) => {
    setActiveIndex(idx);
    const el = scrollRef.current;
    if (!el) return;
    const firstCard = el.firstElementChild as HTMLElement | null;
    const step = firstCard ? firstCard.offsetWidth + 16 : el.clientWidth * 0.88;
    el.scrollTo({ left: idx * step, behavior: "smooth" });
  };

  return (
    <section id="phbi" className="py-12 md:py-16 bg-slate-50/80">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Header Section */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-6">
          <div className="flex items-center gap-3">
            <span className="w-1.5 h-8 rounded-full bg-emerald-600" />
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-emerald-700">
                {activeAgenda.label_atas || "Syiar Masjid Baitul Mu'minin"}
              </p>
              <h2 className="text-2xl md:text-3xl font-bold text-slate-900">
                Agenda PHBI Terdekat
              </h2>
            </div>
          </div>

          <div className="flex items-center gap-2 self-start sm:self-auto">
            {agendas.length > 1 && (
              <span className="lg:hidden inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2.5 py-1 rounded-full">
                <span>← Geser →</span>
              </span>
            )}
            {activeAgenda.badge_tanggal && (
              <span className="inline-flex items-center gap-2 rounded-full bg-emerald-50 border border-emerald-200 px-3.5 py-1.5 text-xs font-semibold text-emerald-800">
                <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
                {activeAgenda.badge_tanggal}
              </span>
            )}
          </div>
        </div>

        {/* Navigasi Pill Ringkas jika terdapat lebih dari 1 Agenda PHBI yang Tayang */}
        {agendas.length > 1 && (
          <div className="flex flex-row sm:flex-wrap overflow-x-auto sm:overflow-visible snap-x snap-mandatory items-center gap-2 mb-6 pb-2 sm:pb-0">
            <span className="text-xs font-semibold text-slate-500 mr-1 shrink-0">
              Agenda PHBI:
            </span>
            {agendas.map((item, idx) => {
              const isActive = idx === safeIndex;
              const pillTitle = item.tag_peringatan || item.judul;
              return (
                <button
                  key={item.id || item.slug || idx}
                  type="button"
                  onClick={() => selectAgendaIndex(idx)}
                  className={`shrink-0 sm:shrink snap-start inline-flex items-center gap-2 rounded-full px-3.5 py-1.5 text-xs font-semibold transition border ${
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

        {/* Konten Utama: Horizontal Scroll di HP bila Agenda > 1, Grid Normal di Desktop */}
        {agendas.length > 1 ? (
          <>
            <div
              ref={scrollRef}
              onScroll={handleMobileScroll}
              className="flex lg:hidden flex-row overflow-x-auto snap-x snap-mandatory gap-4 pb-2 -mx-1 px-1 items-start"
            >
              {agendas.map((item, idx) => (
                <div
                  key={item.id || item.slug || idx}
                  className="w-[88vw] max-w-[360px] shrink-0 snap-start"
                >
                  <PhbiAgendaCard item={item} origin={origin} />
                </div>
              ))}
            </div>
            <div className="flex lg:hidden items-center justify-center gap-1.5 pt-2">
              {agendas.map((item, idx) => (
                <button
                  key={item.id || item.slug || idx}
                  type="button"
                  onClick={() => selectAgendaIndex(idx)}
                  aria-label={`Geser ke agenda PHBI ${idx + 1}`}
                  className={`h-1.5 rounded-full transition-all ${
                    safeIndex === idx ? "w-5 bg-emerald-600" : "w-1.5 bg-slate-300"
                  }`}
                />
              ))}
            </div>
            <div className="hidden lg:block">
              <PhbiAgendaCard item={activeAgenda} origin={origin} />
            </div>
          </>
        ) : (
          <PhbiAgendaCard item={activeAgenda} origin={origin} />
        )}
      </div>
    </section>
  );
}
