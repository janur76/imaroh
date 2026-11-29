"use client";

import { useState, useEffect } from "react";

interface SyiarShareActionsProps {
  badge: string;
  judul: string;
  ringkasan: string;
  sharePath: string;
  posterUrl?: string;
  namaMasjid?: string;
}

export default function SyiarShareActions({
  badge,
  judul,
  ringkasan,
  sharePath,
  posterUrl,
  namaMasjid = "Masjid Baitul Mu'minin",
}: SyiarShareActionsProps) {
  const [origin, setOrigin] = useState("https://imaroh.kalibu.id");
  const [downloading, setDownloading] = useState(false);

  useEffect(() => {
    if (typeof window !== "undefined" && window.location.origin) {
      setOrigin(window.location.origin);
    }
  }, []);

  const cleanPath = sharePath.startsWith("/") ? sharePath : `/${sharePath}`;
  const fullUrl = `${origin}${cleanPath}`;
  const shareText = [
    `🕌 *${badge}* — ${namaMasjid}`,
    `*${judul}*`,
    ringkasan.trim(),
    `Info selengkapnya: ${fullUrl}`,
  ]
    .filter(Boolean)
    .join("\n\n");

  const waHref = `https://wa.me/?text=${encodeURIComponent(shareText)}`;
  const fbHref = `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(fullUrl)}`;

  const handleDownloadPoster = async () => {
    if (!posterUrl) return;
    setDownloading(true);
    try {
      const res = await fetch(posterUrl);
      if (!res.ok) throw new Error("Fetch failed");
      const blob = await res.blob();
      const objectUrl = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = objectUrl;
      const ext = blob.type.includes("png") ? "png" : "jpg";
      const safeSlug = judul
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-|-$/g, "");
      link.download = `${safeSlug || "poster-syiar"}.${ext}`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(objectUrl);
    } catch {
      window.open(posterUrl, "_blank", "noopener,noreferrer");
    } finally {
      setDownloading(false);
    }
  };

  return (
    <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-2xl bg-slate-50 border border-slate-200/80 px-3.5 py-2.5">
      <span className="text-[11px] font-semibold text-slate-600">
        Bagikan informasi ini:
      </span>
      <div className="flex flex-wrap items-center gap-1.5">
        <a
          href={waHref}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-semibold bg-emerald-600 hover:bg-emerald-700 text-white transition"
        >
          <span>WhatsApp</span>
        </a>
        <a
          href={fbHref}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-semibold bg-sky-600 hover:bg-sky-700 text-white transition"
        >
          <span>Facebook</span>
        </a>
        {posterUrl && (
          <button
            type="button"
            onClick={handleDownloadPoster}
            disabled={downloading}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-semibold bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 transition disabled:opacity-60"
          >
            <span>{downloading ? "Menyimpan..." : "Unduh Poster"}</span>
          </button>
        )}
      </div>
    </div>
  );
}
