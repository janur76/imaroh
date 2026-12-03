"use client";

import { useEffect, useState } from "react";
import { createClient } from "@supabase/supabase-js";

type BeritaItem = {
  id: string;
  judul: string;
  status: string;
  ringkasan: string;
  foto_url: string | null;
  petugas: string | null;
  tampil_publik: boolean;
  tanggal_update: string;
};

type LightboxState = {
  url: string;
  judul: string;
} | null;

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || "";
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || "";
const supabase =
  supabaseUrl && supabaseAnonKey ? createClient(supabaseUrl, supabaseAnonKey) : null;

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

function buildBeritaDetailUrl(item: BeritaItem, origin: string): string {
  const base = origin || "https://imaroh.kalibu.id";
  return `${base}/berita/${encodeURIComponent(item.id)}`;
}

function buildNewsShareText(item: BeritaItem, shareUrl: string): string {
  const lines = [
    `🕌 *Baitul Mu'minin News* (${item.status || "Update"})`,
    `*${item.judul}*`,
    item.ringkasan.trim(),
  ].filter(Boolean);

  if (item.tanggal_update) {
    lines.push(`Update: ${item.tanggal_update}`);
  }
  lines.push(`Selengkapnya: ${shareUrl}`);

  return lines.join("\n\n");
}

function NewsShareButtons({
  item,
  origin,
  compact = false,
}: {
  item: BeritaItem;
  origin: string;
  compact?: boolean;
}) {
  const shareUrl = buildBeritaDetailUrl(item, origin);
  const shareText = buildNewsShareText(item, shareUrl);

  const waHref = `https://wa.me/?text=${encodeURIComponent(shareText)}`;
  const fbHref = `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(shareUrl)}`;

  const sizeClass = compact
    ? "px-2 py-1 text-[10px] rounded-lg"
    : "px-3 py-1.5 text-xs rounded-xl";

  return (
    <div
      className="inline-flex items-center gap-1.5"
      role="group"
      aria-label={`Bagikan ${item.judul}`}
    >
      <a
        href={waHref}
        target="_blank"
        rel="noopener noreferrer"
        onClick={(e) => e.stopPropagation()}
        className={`inline-flex items-center gap-1 ${sizeClass} font-semibold bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 transition`}
        title="Bagikan kabar ke WhatsApp / WA Group"
        aria-label={`Bagikan ${item.judul} ke WhatsApp`}
      >
        <WhatsAppIcon className="w-3 h-3 text-emerald-700 shrink-0" />
        <span>WA</span>
      </a>
      <a
        href={fbHref}
        target="_blank"
        rel="noopener noreferrer"
        onClick={(e) => e.stopPropagation()}
        className={`inline-flex items-center gap-1 ${sizeClass} font-semibold bg-sky-50 hover:bg-sky-100 text-sky-800 border border-sky-200 transition`}
        title="Bagikan kabar ke Facebook"
        aria-label={`Bagikan ${item.judul} ke Facebook`}
      >
        <FacebookIcon className="w-3 h-3 text-sky-700 shrink-0" />
        <span>FB</span>
      </a>
    </div>
  );
}

function extractDriveFileId(rawUrl: string): string | null {
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;

  const filePathMatch = trimmed.match(/\/file\/d\/([a-zA-Z0-9_-]+)/);
  if (filePathMatch?.[1]) return filePathMatch[1];

  const dPathMatch = trimmed.match(/\/d\/([a-zA-Z0-9_-]+)/);
  if (dPathMatch?.[1] && trimmed.includes("drive.google.com")) return dPathMatch[1];

  const idParamMatch = trimmed.match(/[?&]id=([a-zA-Z0-9_-]+)/);
  if (
    idParamMatch?.[1] &&
    (trimmed.includes("drive.google.com") || trimmed.includes("googleusercontent.com"))
  ) {
    return idParamMatch[1];
  }

  const lhMatch = trimmed.match(/lh3\.googleusercontent\.com\/d\/([a-zA-Z0-9_-]+)/);
  if (lhMatch?.[1]) return lhMatch[1];

  return null;
}

function buildPhotoCandidates(rawUrl: string): string[] {
  const trimmed = rawUrl.trim();
  if (!trimmed) return [];

  const fileId = extractDriveFileId(trimmed);
  if (!fileId) {
    return [trimmed];
  }

  const primary = `https://lh3.googleusercontent.com/d/${fileId}`;
  const thumb = `https://drive.google.com/thumbnail?id=${fileId}&sz=w1200`;
  const ucView = `https://drive.google.com/uc?export=view&id=${fileId}`;

  return Array.from(new Set([primary, thumb, ucView, trimmed]));
}

function parsePhotoGroups(fotoUrl: string | null): string[][] {
  if (!fotoUrl) return [];
  return fotoUrl
    .split(/[\n,]+/)
    .map((entry) => buildPhotoCandidates(entry))
    .filter((candidates) => candidates.length > 0);
}

function statusBadgeStyle(status: string) {
  const s = String(status || "").toLowerCase();
  if (s.includes("selesai")) {
    return "bg-slate-100 text-slate-700 border-slate-200";
  }
  if (s.includes("penyelesaian") || s.includes("hampir")) {
    return "bg-amber-50 text-amber-800 border-amber-200";
  }
  return "bg-emerald-50 text-emerald-800 border-emerald-200";
}

export default function BaitulMumininNewsSection() {
  const [origin, setOrigin] = useState("");
  const [items, setItems] = useState<BeritaItem[]>([]);
  const [selectedNews, setSelectedNews] = useState<BeritaItem | null>(null);
  const [candidateIndexMap, setCandidateIndexMap] = useState<Record<string, number>>({});
  const [lightbox, setLightbox] = useState<LightboxState>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (typeof window !== "undefined") {
      setOrigin(window.location.origin);
    }
  }, []);

  useEffect(() => {
    let active = true;

    async function loadNews() {
      if (!supabase) {
        if (active) setLoading(false);
        return;
      }

      try {
        const { data, error } = await supabase
          .from("imaroh_berita_kegiatan")
          .select("id, judul, status, ringkasan, foto_url, petugas, tampil_publik, tanggal_update")
          .eq("tampil_publik", true)
          .order("tanggal_update", { ascending: false })
          .order("created_at", { ascending: false })
          .limit(6);

        if (!error && active && data) {
          setItems(data);
        }
      } catch (err) {
        console.error("Gagal memuat Baitul Mu'minin News:", err);
      } finally {
        if (active) setLoading(false);
      }
    }

    loadNews();
    return () => {
      active = false;
    };
  }, []);

  const selectedNewsPhotos = selectedNews
    ? parsePhotoGroups(selectedNews.foto_url)
        .map((candidates, idx) => {
          const key = `${selectedNews.id}-${idx}`;
          const currentIdx = candidateIndexMap[key] ?? 0;
          if (currentIdx >= candidates.length) return null;
          return { key, url: candidates[currentIdx], totalCandidates: candidates.length };
        })
        .filter((entry): entry is NonNullable<typeof entry> => entry !== null)
    : [];

  return (
    <section id="baitul-muminin-news" className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
        <div className="flex items-center gap-3">
          <span className="w-1.5 h-8 rounded-full bg-emerald-600" />
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-emerald-700">
              Kabar Kegiatan &amp; Perawatan Masjid
            </p>
            <h2 className="text-xl sm:text-2xl font-extrabold text-[#0b1c30]">
              Baitul Mu&apos;minin News
            </h2>
          </div>
        </div>
        <span className="self-start sm:self-auto text-xs font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 px-3 py-1 rounded-full">
          Update Lapangan Takmir
        </span>
      </div>

      {loading ? (
        <div className="flex flex-row md:grid md:grid-cols-3 overflow-x-auto md:overflow-visible snap-x snap-mandatory gap-4 pb-2 md:pb-0">
          {[1, 2, 3].map((n) => (
            <div
              key={n}
              className="w-[82vw] max-w-[330px] md:w-auto md:max-w-none shrink-0 md:shrink snap-start h-40 rounded-3xl bg-white border border-slate-200/80 animate-pulse p-5"
            />
          ))}
        </div>
      ) : items.length === 0 ? (
        <div className="rounded-3xl bg-white border border-slate-200 p-6 text-center text-xs text-slate-500">
          Belum ada kabar kegiatan terbaru yang dipublikasikan takmir.
        </div>
      ) : (
        <div className="flex flex-row md:grid md:grid-cols-2 lg:grid-cols-3 overflow-x-auto md:overflow-visible snap-x snap-mandatory gap-4 md:gap-5 pb-2 md:pb-0 -mx-1 px-1 md:mx-0 md:px-0 items-stretch">
          {items.map((item) => {
            const groups = parsePhotoGroups(item.foto_url);
            const activePhotos = groups
              .map((candidates, idx) => {
                const key = `${item.id}-${idx}`;
                const currentIdx = candidateIndexMap[key] ?? 0;
                if (currentIdx >= candidates.length) return null;
                return { key, url: candidates[currentIdx], totalCandidates: candidates.length };
              })
              .filter((entry): entry is NonNullable<typeof entry> => entry !== null);

            const handleImageError = (key: string, totalCandidates: number) => {
              setCandidateIndexMap((prev) => {
                const nextIdx = (prev[key] ?? 0) + 1;
                if (nextIdx > totalCandidates) return prev;
                return { ...prev, [key]: nextIdx };
              });
            };

            return (
              <article
                key={item.id}
                className="w-[82vw] max-w-[330px] md:w-auto md:max-w-none shrink-0 md:shrink snap-start h-auto rounded-3xl bg-white border border-slate-200/80 shadow-sm overflow-hidden flex flex-col justify-between"
              >
                <div>
                  {activePhotos.length === 1 && (
                    <button
                      type="button"
                      onClick={() => setLightbox({ url: activePhotos[0].url, judul: item.judul })}
                      className="w-full h-44 bg-slate-100 overflow-hidden border-b border-slate-100 block text-left"
                    >
                      <img
                        src={activePhotos[0].url}
                        alt={item.judul}
                        className="w-full h-full object-cover hover:scale-[1.02] transition"
                        onError={() =>
                          handleImageError(activePhotos[0].key, activePhotos[0].totalCandidates)
                        }
                      />
                    </button>
                  )}

                  {activePhotos.length > 1 && (
                    <div className="grid grid-cols-2 gap-1 bg-slate-100 border-b border-slate-100 p-1">
                      {activePhotos.slice(0, 4).map((photo, idx) => {
                        const isFourthWithMore = idx === 3 && activePhotos.length > 4;

                        return (
                          <button
                            key={photo.key}
                            type="button"
                            onClick={() => setLightbox({ url: photo.url, judul: item.judul })}
                            className="relative h-28 bg-white rounded-xl overflow-hidden block text-left"
                          >
                            <img
                              src={photo.url}
                              alt={`${item.judul} - foto ${idx + 1}`}
                              className="w-full h-full object-cover hover:scale-[1.03] transition"
                              onError={() =>
                                handleImageError(photo.key, photo.totalCandidates)
                              }
                            />
                            {isFourthWithMore && (
                              <span className="absolute inset-0 bg-slate-900/60 text-white text-xs font-extrabold flex items-center justify-center">
                                +{activePhotos.length - 3} Foto
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  )}

                  <div className="p-5 space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`text-[10px] font-bold px-2.5 py-0.5 rounded-full border ${statusBadgeStyle(
                          item.status
                        )}`}
                      >
                        {item.status || "Sedang Berjalan"}
                      </span>
                      <span className="text-[11px] text-slate-400 font-medium">
                        {item.tanggal_update}
                      </span>
                    </div>

                    <h3 className="text-base font-extrabold text-slate-900 leading-snug">
                      {item.judul}
                    </h3>

                    <p className="text-xs text-slate-600 leading-relaxed whitespace-pre-line line-clamp-4 md:line-clamp-none">
                      {item.ringkasan}
                    </p>
                  </div>
                </div>

                <div className="px-5 py-3 bg-slate-50/80 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
                  <span>
                    Petugas: <strong className="text-slate-700">{item.petugas || "Takmir"}</strong>
                  </span>
                  <div className="flex items-center gap-2">
                    <NewsShareButtons item={item} origin={origin} compact />
                    <button
                      type="button"
                      onClick={() => setSelectedNews(item)}
                      className="text-emerald-700 font-semibold hover:underline"
                    >
                      Detail
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Modal Detail Kabar Kegiatan & Perawatan Masjid */}
      {selectedNews && (
        <div
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto"
          onClick={() => setSelectedNews(null)}
        >
          <div
            className="bg-white rounded-3xl max-w-2xl w-full p-6 shadow-2xl border border-slate-100 space-y-5 my-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-3.5">
              <div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <span
                    className={`text-[10px] font-bold px-2.5 py-0.5 rounded-full border ${statusBadgeStyle(
                      selectedNews.status
                    )}`}
                  >
                    {selectedNews.status || "Sedang Berjalan"}
                  </span>
                  {selectedNews.tanggal_update && (
                    <span className="text-[10px] font-semibold text-slate-500 bg-slate-100 px-2.5 py-0.5 rounded-full">
                      {selectedNews.tanggal_update}
                    </span>
                  )}
                </div>
                <h3 className="text-lg font-extrabold text-[#0b1c30] mt-1.5">
                  {selectedNews.judul}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setSelectedNews(null)}
                className="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-xs font-bold text-slate-700 shrink-0"
              >
                ✕ Tutup
              </button>
            </div>

            <p className="text-xs sm:text-sm text-slate-600 leading-relaxed whitespace-pre-line">
              {selectedNews.ringkasan}
            </p>

            <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-slate-50 border border-slate-200/80 px-3.5 py-2.5 text-xs text-slate-600">
              <span>
                Petugas: <strong className="text-slate-800">{selectedNews.petugas || "Takmir"}</strong>
              </span>
              <NewsShareButtons item={selectedNews} origin={origin} />
            </div>

            {selectedNewsPhotos.length > 0 && (
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                {selectedNewsPhotos.map((photo, idx) => (
                  <button
                    key={photo.key}
                    type="button"
                    onClick={() =>
                      setLightbox({
                        url: photo.url,
                        judul: `${selectedNews.judul} - Foto ${idx + 1}`,
                      })
                    }
                    className="h-32 rounded-2xl bg-slate-100 border border-slate-200 overflow-hidden block text-left"
                  >
                    <img
                      src={photo.url}
                      alt={`${selectedNews.judul} - foto ${idx + 1}`}
                      className="w-full h-full object-cover"
                    />
                  </button>
                ))}
              </div>
            )}

            <div className="flex justify-end pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setSelectedNews(null)}
                className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition"
              >
                Selesai
              </button>
            </div>
          </div>
        </div>
      )}

      {lightbox && (
        <div
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setLightbox(null)}
        >
          <div
            className="bg-white rounded-3xl max-w-2xl w-full p-5 shadow-2xl space-y-3"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-3">
              <h3 className="text-sm font-extrabold text-slate-900 truncate">{lightbox.judul}</h3>
              <button
                type="button"
                onClick={() => setLightbox(null)}
                className="px-3 py-1 rounded-xl bg-slate-100 hover:bg-slate-200 text-xs font-bold text-slate-700"
              >
                ✕ Tutup
              </button>
            </div>
            <div className="rounded-2xl bg-slate-100 overflow-hidden max-h-[70vh] flex items-center justify-center">
              <img
                src={lightbox.url}
                alt={lightbox.judul}
                className="max-w-full max-h-[70vh] object-contain"
              />
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
```[cite: 19]

---

### 2. Kode Lengkap `SyiarMasjidSection.tsx` (Syiar)

```tsx
"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { buildPhotoCandidates } from "@/lib/syiar";

export interface SyiarItem {
  id: string;
  badge: string;
  judul: string;
  ringkasan: string;
  posterUrl: string;
  href: string;
  galeriFoto?: string[];
}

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

function normalizeGaleriList(galeriFoto?: string[]): string[][] {
  if (!galeriFoto || galeriFoto.length === 0) return [];
  return galeriFoto
    .flatMap((entry) => String(entry || "").split(/[\n,]+/))
    .map((url) => buildPhotoCandidates(url))
    .filter((candidates) => candidates.length > 0);
}

function buildAbsoluteShareUrl(href?: string, origin?: string): string {
  const cleanHref = String(href || "").trim();
  const baseOrigin = String(origin || "").trim();

  if (cleanHref.startsWith("http://") || cleanHref.startsWith("https://")) {
    return cleanHref;
  }

  if (baseOrigin) {
    if (cleanHref.startsWith("/")) {
      return `${baseOrigin}${cleanHref}`;
    }
    return `${baseOrigin}/#syiar-masjid-heading`;
  }

  return cleanHref || "#syiar-masjid-heading";
}

function buildShareText(item: SyiarItem, namaMasjid: string, shareUrl: string): string {
  const lines = [
    `🕌 *${item.badge}* — ${namaMasjid}`,
    `*${item.judul}*`,
    item.ringkasan.trim(),
  ].filter(Boolean);

  if (shareUrl && shareUrl.startsWith("http")) {
    lines.push(`Info selengkapnya: ${shareUrl}`);
  }

  return lines.join("\n\n");
}

function ShareActionButtons({
  item,
  namaMasjid,
  origin,
  compact = false,
}: {
  item: SyiarItem;
  namaMasjid: string;
  origin: string;
  compact?: boolean;
}) {
  const shareUrl = buildAbsoluteShareUrl(item.href, origin);
  const shareText = buildShareText(item, namaMasjid, shareUrl);

  const waHref = `https://wa.me/?text=${encodeURIComponent(shareText)}`;
  const fbHref = `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(
    shareUrl.startsWith("http") ? shareUrl : "https://imaroh.kalibu.id"
  )}`;

  const sizeClass = compact
    ? "px-2.5 py-1.5 text-[11px] rounded-lg"
    : "px-3 py-2 text-xs rounded-xl";

  return (
    <div className="inline-flex items-center gap-1.5" role="group" aria-label={`Bagikan ${item.judul}`}>
      <a
        href={waHref}
        target="_blank"
        rel="noopener noreferrer"
        onClick={(e) => e.stopPropagation()}
        className={`inline-flex items-center gap-1.5 ${sizeClass} font-semibold bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 transition`}
        title="Bagikan ke WhatsApp / WA Group"
        aria-label={`Bagikan ${item.judul} ke WhatsApp`}
      >
        <WhatsAppIcon className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
        <span>WA</span>
      </a>
      <a
        href={fbHref}
        target="_blank"
        rel="noopener noreferrer"
        onClick={(e) => e.stopPropagation()}
        className={`inline-flex items-center gap-1.5 ${sizeClass} font-semibold bg-sky-50 hover:bg-sky-100 text-sky-800 border border-sky-200 transition`}
        title="Bagikan ke Facebook"
        aria-label={`Bagikan ${item.judul} ke Facebook`}
      >
        <FacebookIcon className="w-3.5 h-3.5 text-sky-700 shrink-0" />
        <span>FB</span>
      </a>
    </div>
  );
}

const DEFAULT_SYIAR_ITEMS: SyiarItem[] = [
  {
    id: "kajian-rutin",
    badge: "Kajian Rutin",
    judul: "Kajian Rutin Kitab Nashoihud Diniyah",
    ringkasan:
      "Setiap hari Sabtu ba'da Subuh (04.30 – Syuruq) bersama Ust. Habib Al Amin, S.Th.I.M.Sy di Masjid Baitul Mu'minin.",
    posterUrl: "/kajian-rutin.jpg",
    href: "/syiar/kajian-rutin",
    galeriFoto: [],
  },
  {
    id: "tabungan-qurban",
    badge: "Syiar Qurban",
    judul: "Ayoo Menabung Qurban Baitul Mu'minin",
    ringkasan:
      "Program tabungan & angsuran Qurban Paket Sapi dan Kambing untuk persiapan ibadah Qurban lebih awal dan terencana.",
    posterUrl: "/tabungan-qurban.jpg",
    href: "/syiar/tabungan-qurban",
  },
];

interface SyiarMasjidSectionProps {
  items?: SyiarItem[];
  namaMasjid?: string;
}

export default function SyiarMasjidSection({
  items = DEFAULT_SYIAR_ITEMS,
  namaMasjid = "Masjid Baitul Mu'minin",
}: SyiarMasjidSectionProps) {
  const [origin, setOrigin] = useState("");
  const [selectedItem, setSelectedItem] = useState<SyiarItem | null>(null);
  const [zoomedPhoto, setZoomedPhoto] = useState<{ url: string; judul: string } | null>(null);
  const [candidateIndexMap, setCandidateIndexMap] = useState<Record<string, number>>({});

  useEffect(() => {
    if (typeof window !== "undefined") {
      setOrigin(window.location.origin);
    }
  }, []);

  if (!items || items.length === 0) return null;

  const handleImageError = (key: string, totalCandidates: number) => {
    setCandidateIndexMap((prev) => {
      const nextIdx = (prev[key] ?? 0) + 1;
      if (nextIdx > totalCandidates) return prev;
      return { ...prev, [key]: nextIdx };
    });
  };

  const activeGaleriGroups = normalizeGaleriList(selectedItem?.galeriFoto);
  const activeGaleriPhotos = activeGaleriGroups
    .map((candidates, idx) => {
      const key = `${selectedItem?.id || "galeri"}-${idx}`;
      const currentIdx = candidateIndexMap[key] ?? 0;
      if (currentIdx >= candidates.length) return null;
      return {
        key,
        url: candidates[currentIdx],
        totalCandidates: candidates.length,
      };
    })
    .filter((entry): entry is NonNullable<typeof entry> => entry !== null);

  return (
    <section
      aria-labelledby="syiar-masjid-heading"
      className="bg-white rounded-3xl p-6 md:p-8 shadow-sm border border-slate-200/80 space-y-6"
    >
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2 border-b border-slate-100 pb-4">
        <div>
          <span className="inline-block text-[11px] font-bold uppercase tracking-wider text-emerald-700 bg-emerald-50 border border-emerald-200/70 px-3 py-1 rounded-full">
            Syiar &amp; Informasi Masjid
          </span>
          <h2
            id="syiar-masjid-heading"
            className="text-xl md:text-2xl font-extrabold text-[#0b1c30] mt-2"
          >
            Papan Informasi &amp; Program {namaMasjid}
          </h2>
          <p className="text-xs md:text-sm text-slate-500 mt-1">
            Informasi kegiatan kajian, program syiar, dan pengumuman resmi untuk jamaah.
          </p>
        </div>
      </div>

      <div className="flex flex-row md:grid md:grid-cols-2 overflow-x-auto md:overflow-visible snap-x snap-mandatory gap-4 md:gap-6 pb-2 md:pb-0 -mx-1 px-1 md:mx-0 md:px-0 items-stretch">
        {items.map((item) => {
          const fotoCount = normalizeGaleriList(item.galeriFoto).length;
          const posterKey = `poster-${item.id}`;
          const posterCandidates = buildPhotoCandidates(item.posterUrl);
          const posterIdx = candidateIndexMap[posterKey] ?? 0;
          const activePosterSrc =
            posterCandidates[Math.min(posterIdx, Math.max(0, posterCandidates.length - 1))] ||
            item.posterUrl;

          return (
            <article
              key={item.id}
              className="w-[82vw] max-w-[330px] md:w-auto md:max-w-none shrink-0 md:shrink snap-start h-auto group rounded-2xl border border-slate-200 bg-slate-50/50 hover:bg-white hover:border-emerald-300 hover:shadow-md transition-all duration-200 overflow-hidden flex flex-col justify-between"
            >
              <div>
                <button
                  type="button"
                  onClick={() => setSelectedItem(item)}
                  className="block relative aspect-[3/4] w-full bg-slate-100 overflow-hidden border-b border-slate-200/80 text-left"
                >
                  <img
                    src={activePosterSrc}
                    alt={item.judul}
                    loading="lazy"
                    decoding="async"
                    onError={() => handleImageError(posterKey, posterCandidates.length)}
                    className="w-full h-full object-cover object-top group-hover:scale-[1.015] transition-transform duration-300"
                  />
                  <span className="absolute top-3 left-3 px-3 py-1 rounded-full text-[11px] font-bold bg-[#0b1c30]/85 text-white backdrop-blur-xs">
                    {item.badge}
                  </span>
                  {fotoCount > 0 && (
                    <span className="absolute bottom-3 right-3 px-2.5 py-1 rounded-full text-[10px] font-extrabold bg-emerald-600/95 text-white shadow-xs">
                      📷 {fotoCount} Foto Kegiatan
                    </span>
                  )}
                </button>

                <div className="p-5 space-y-2">
                  <h3 className="text-base md:text-lg font-bold text-[#0b1c30] leading-snug">
                    {item.judul}
                  </h3>
                  <p className="text-xs md:text-sm text-slate-600 leading-relaxed line-clamp-4 md:line-clamp-none">
                    {item.ringkasan}
                  </p>
                </div>
              </div>

              <div className="px-5 pb-5 pt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-200/70">
                <button
                  type="button"
                  onClick={() => setSelectedItem(item)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold transition shadow-xs"
                >
                  <span>Lihat Detail &amp; Foto</span>
                  <span aria-hidden="true">→</span>
                </button>

                <div className="flex flex-wrap items-center gap-2">
                  <ShareActionButtons
                    item={item}
                    namaMasjid={namaMasjid}
                    origin={origin}
                    compact
                  />
                  {item.href && (
                    <Link
                      href={item.href}
                      className="text-[11px] font-semibold text-emerald-700 hover:underline"
                    >
                      Halaman Info
                    </Link>
                  )}
                </div>
              </div>
            </article>
          );
        })}
      </div>

      {/* Modal Detail & Dokumentasi Foto Kegiatan Kajian */}
      {selectedItem && (
        <div
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto"
          onClick={() => setSelectedItem(null)}
        >
          <div
            className="bg-white rounded-3xl max-w-2xl w-full p-6 shadow-2xl border border-slate-100 space-y-5 my-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-3.5">
              <div>
                <span className="inline-block text-[10px] font-bold uppercase tracking-wider text-emerald-700 bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 rounded-full">
                  {selectedItem.badge}
                </span>
                <h3 className="text-lg font-extrabold text-[#0b1c30] mt-1.5">
                  {selectedItem.judul}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setSelectedItem(null)}
                className="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-xs font-bold text-slate-700 shrink-0"
              >
                ✕ Tutup
              </button>
            </div>

            <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
              {selectedItem.ringkasan}
            </p>

            <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-slate-50 border border-slate-200/80 px-3.5 py-2.5">
              <span className="text-[11px] font-semibold text-slate-600">
                Bagikan informasi ini:
              </span>
              <ShareActionButtons
                item={selectedItem}
                namaMasjid={namaMasjid}
                origin={origin}
              />
            </div>

            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-700">
                  Dokumentasi Kegiatan ({activeGaleriPhotos.length} Foto)
                </h4>
                {activeGaleriPhotos.length > 0 && (
                  <span className="text-[11px] text-slate-400">
                    Klik foto untuk memperbesar
                  </span>
                )}
              </div>

              {activeGaleriPhotos.length > 0 ? (
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                  {activeGaleriPhotos.map((photo, idx) => (
                    <button
                      key={photo.key}
                      type="button"
                      onClick={() =>
                        setZoomedPhoto({
                          url: photo.url,
                          judul: `${selectedItem.judul} - Foto ${idx + 1}`,
                        })
                      }
                      className="h-32 rounded-2xl bg-slate-100 border border-slate-200 overflow-hidden block text-left group/img"
                    >
                      <img
                        src={photo.url}
                        alt={`${selectedItem.judul} - dokumentasi ${idx + 1}`}
                        className="w-full h-full object-cover group-hover/img:scale-[1.03] transition"
                        onError={() => handleImageError(photo.key, photo.totalCandidates)}
                      />
                    </button>
                  ))}
                </div>
              ) : (
                <div className="rounded-2xl bg-slate-50 border border-slate-200/80 p-5 text-center text-xs text-slate-500">
                  Belum ada foto dokumentasi kegiatan yang dilampirkan untuk agenda ini.
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-100">
              {selectedItem.href ? (
                <Link
                  href={selectedItem.href}
                  className="text-xs font-bold text-emerald-700 hover:underline"
                >
                  Buka halaman informasi lengkap →
                </Link>
              ) : (
                <span />
              )}
              <button
                type="button"
                onClick={() => setSelectedItem(null)}
                className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition"
              >
                Selesai
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Lightbox Foto Dokumentasi */}
      {zoomedPhoto && (
        <div
          className="fixed inset-0 z-[60] bg-black/80 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setZoomedPhoto(null)}
        >
          <div
            className="bg-white rounded-3xl max-w-2xl w-full p-5 shadow-2xl space-y-3"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-3">
              <h4 className="text-sm font-extrabold text-slate-900 truncate">
                {zoomedPhoto.judul}
              </h4>
              <button
                type="button"
                onClick={() => setZoomedPhoto(null)}
                className="px-3 py-1 rounded-xl bg-slate-100 hover:bg-slate-200 text-xs font-bold text-slate-700"
              >
                ✕ Tutup
              </button>
            </div>
            <div className="rounded-2xl bg-slate-100 overflow-hidden max-h-[70vh] flex items-center justify-center">
              <img
                src={zoomedPhoto.url}
                alt={zoomedPhoto.judul}
                className="max-w-full max-h-[70vh] object-contain"
              />
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
```[cite: 18]

---

### 3. Kode Lengkap `PhbiSection.tsx` (PHBI)

```tsx
"use client";

import { useEffect, useState } from "react";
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

          {activeAgenda.badge_tanggal && (
            <span className="inline-flex items-center gap-2 self-start sm:self-auto rounded-full bg-emerald-50 border border-emerald-200 px-3.5 py-1.5 text-xs font-semibold text-emerald-800">
              <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
              {activeAgenda.badge_tanggal}
            </span>
          )}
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
                  onClick={() => setActiveIndex(idx)}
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
            <div className="flex lg:hidden flex-row overflow-x-auto snap-x snap-mandatory gap-4 pb-2 -mx-1 px-1 items-start">
              {agendas.map((item, idx) => (
                <div
                  key={item.id || item.slug || idx}
                  className="w-[88vw] max-w-[360px] shrink-0 snap-start"
                >
                  <PhbiAgendaCard item={item} origin={origin} />
                </div>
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
