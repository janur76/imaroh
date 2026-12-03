"use client";

import { useEffect, useRef, useState } from "react";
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
  const [isPaused, setIsPaused] = useState(false);
  const [prefersReducedMotion, setPrefersReducedMotion] = useState(false);

  const scrollRef = useRef<HTMLDivElement | null>(null);
  const pauseUntilRef = useRef<number>(0);

  useEffect(() => {
    if (typeof window === "undefined") return;
    setOrigin(window.location.origin);

    const mediaQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
    setPrefersReducedMotion(mediaQuery.matches);
    const onChange = () => setPrefersReducedMotion(mediaQuery.matches);
    mediaQuery.addEventListener("change", onChange);
    return () => mediaQuery.removeEventListener("change", onChange);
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

  const hasModalOpen = Boolean(selectedNews || lightbox);
  const shouldAutoDrift =
    !loading && items.length > 1 && !isPaused && !hasModalOpen && !prefersReducedMotion;

  useEffect(() => {
    if (!shouldAutoDrift) return;
    const el = scrollRef.current;
    if (!el) return;

    let rafId = 0;
    let lastTime = performance.now();
    // Kecepatan pelan (~26 px/detik) agar nyaman dibaca dan mudah disentuh manual
    const speedPxPerSec = 26;

    const step = (now: number) => {
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;

      const container = scrollRef.current;
      if (container && now >= pauseUntilRef.current) {
        const halfWidth = container.scrollWidth / 2;
        if (halfWidth > 0) {
          container.scrollLeft += speedPxPerSec * dt;
          if (container.scrollLeft >= halfWidth) {
            container.scrollLeft -= halfWidth;
          }
        }
      }

      rafId = window.requestAnimationFrame(step);
    };

    rafId = window.requestAnimationFrame(step);
    return () => window.cancelAnimationFrame(rafId);
  }, [shouldAutoDrift, items.length]);

  const handleManualWheelOrDrag = () => {
    // Jeda otomatis 4 detik setelah user menggeser manual pakai jari/mouse
    pauseUntilRef.current = performance.now() + 4000;
    const el = scrollRef.current;
    if (!el || items.length <= 1) return;
    const halfWidth = el.scrollWidth / 2;
    if (halfWidth > 0 && el.scrollLeft >= halfWidth) {
      el.scrollLeft -= halfWidth;
    } else if (halfWidth > 0 && el.scrollLeft < 0) {
      el.scrollLeft += halfWidth;
    }
  };

  const displayItems = items.length > 1 ? [...items, ...items] : items;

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
        <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
          {items.length > 1 && (
            <button
              type="button"
              onClick={() => setIsPaused((prev) => !prev)}
              className="inline-flex items-center gap-1.5 text-[11px] font-bold text-emerald-800 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 px-2.5 py-1 rounded-full transition"
              title="Jeda atau lanjutkan gerak otomatis kabar"
            >
              <span>{isPaused ? "▶ Jalan Otomatis" : "⏸ Jeda"}</span>
              <span className="text-emerald-600 font-normal">• Geser manual bebas</span>
            </button>
          )}
          <span className="text-xs font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 px-3 py-1 rounded-full">
            Update Lapangan Takmir
          </span>
        </div>
      </div>

      {loading ? (
        <div className="flex flex-row overflow-x-auto gap-4 pb-2">
          {[1, 2, 3].map((n) => (
            <div
              key={n}
              className="w-[82vw] max-w-[330px] md:w-[340px] shrink-0 h-40 rounded-3xl bg-white border border-slate-200/80 animate-pulse p-5"
            />
          ))}
        </div>
      ) : items.length === 0 ? (
        <div className="rounded-3xl bg-white border border-slate-200 p-6 text-center text-xs text-slate-500">
          Belum ada kabar kegiatan terbaru yang dipublikasikan takmir.
        </div>
      ) : (
        <div
          ref={scrollRef}
          onMouseEnter={() => setIsPaused(true)}
          onMouseLeave={() => setIsPaused(false)}
          onTouchStart={() => setIsPaused(true)}
          onTouchEnd={() => {
            pauseUntilRef.current = performance.now() + 3500;
            setIsPaused(false);
          }}
          onPointerDown={handleManualWheelOrDrag}
          onWheel={handleManualWheelOrDrag}
          onScroll={handleManualWheelOrDrag}
          className="flex flex-row overflow-x-auto gap-4 md:gap-5 pb-3 -mx-1 px-1 items-stretch cursor-grab active:cursor-grabbing"
          aria-label="Daftar kabar kegiatan masjid berjalan otomatis dan dapat digeser manual"
        >
          {displayItems.map((item, loopIdx) => {
            const cardKey = `${item.id}-${loopIdx}`;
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
                key={cardKey}
                className="w-[82vw] max-w-[330px] md:w-[350px] shrink-0 h-auto rounded-3xl bg-white border border-slate-200/80 shadow-sm overflow-hidden flex flex-col justify-between"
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
                        draggable={false}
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
                            key={`${photo.key}-${loopIdx}`}
                            type="button"
                            onClick={() => setLightbox({ url: photo.url, judul: item.judul })}
                            className="relative h-28 bg-white rounded-xl overflow-hidden block text-left"
                          >
                            <img
                              src={photo.url}
                              alt={`${item.judul} - foto ${idx + 1}`}
                              draggable={false}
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

                    <p className="text-xs text-slate-600 leading-relaxed whitespace-pre-line line-clamp-4">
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
