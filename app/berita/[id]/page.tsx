import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { createClient } from "@supabase/supabase-js";

const SITE_URL = "https://imaroh.kalibu.id";
const NEWS_OG_IMAGE = `${SITE_URL}/mbm_news.jpg`;

type BeritaDetail = {
  id: string;
  judul: string;
  status: string;
  ringkasan: string;
  foto_url: string | null;
  petugas: string | null;
  tanggal_update: string;
};

async function getBeritaById(id: string): Promise<BeritaDetail | null> {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || "";
  const supabaseKey =
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
    "";
  if (!supabaseUrl || !supabaseKey) return null;

  try {
    const supabase = createClient(supabaseUrl, supabaseKey, {
      auth: { persistSession: false },
    });
    const { data, error } = await supabase
      .from("imaroh_berita_kegiatan")
      .select("id, judul, status, ringkasan, foto_url, petugas, tanggal_update")
      .eq("id", decodeURIComponent(id))
      .eq("tampil_publik", true)
      .maybeSingle();

    if (error || !data) return null;
    return data as BeritaDetail;
  } catch {
    return null;
  }
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { id } = await params;
  const berita = await getBeritaById(id);

  const title = berita
    ? `${berita.judul} — Baitul Mu'minin News`
    : "Baitul Mu'minin News — Kabar Kegiatan & Perawatan Masjid";
  const description = berita?.ringkasan
    ? berita.ringkasan.slice(0, 180)
    : "Update kabar kegiatan, gotong royong, dan perawatan Masjid Baitul Mu'minin Citra Mandiri Regency.";
  const pageUrl = `${SITE_URL}/berita/${encodeURIComponent(id)}`;

  return {
    title,
    description,
    openGraph: {
      type: "article",
      locale: "id_ID",
      url: pageUrl,
      siteName: "Masjid Baitul Mu'minin",
      title,
      description,
      images: [
        {
          url: NEWS_OG_IMAGE,
          width: 1080,
          height: 1350,
          alt: title,
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: [NEWS_OG_IMAGE],
    },
  };
}

async function BeritaDetailContent({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const berita = await getBeritaById(id);

  return (
    <div className="max-w-xl w-full bg-white rounded-3xl shadow-md border border-slate-200 p-6 md:p-8 space-y-5">
      <div className="flex items-center justify-between gap-2">
        <span className="inline-block text-[11px] font-bold uppercase tracking-wider text-emerald-700 bg-emerald-50 border border-emerald-200 px-3 py-1 rounded-full">
          Baitul Mu&apos;minin News
        </span>
        {berita?.tanggal_update && (
          <span className="text-xs font-medium text-slate-400">
            {berita.tanggal_update}
          </span>
        )}
      </div>

      <h1 className="text-xl md:text-2xl font-extrabold text-[#0b1c30] leading-snug">
        {berita?.judul || "Kabar Kegiatan & Perawatan Masjid Baitul Mu'minin"}
      </h1>

      <p className="text-sm text-slate-600 leading-relaxed whitespace-pre-line">
        {berita?.ringkasan ||
          "Silakan kunjungi portal utama Masjid Baitul Mu'minin untuk melihat dokumentasi lengkap dan update kegiatan terbaru."}
      </p>

      {berita?.petugas && (
        <p className="text-xs text-slate-500">
          Petugas Lapangan: <strong className="text-slate-700">{berita.petugas}</strong>
        </p>
      )}

      <div className="pt-4 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
        <Link
          href="/#baitul-muminin-news"
          className="inline-flex items-center justify-center rounded-xl bg-[#047857] hover:bg-[#064e3b] text-white text-xs font-bold px-5 py-2.5 transition"
        >
          Lihat Galeri &amp; Semua Kabar →
        </Link>
        <Link
          href="/"
          className="text-xs font-semibold text-slate-500 hover:text-slate-800"
        >
          Beranda Portal
        </Link>
      </div>
    </div>
  );
}

export default function BeritaSharePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <main className="min-h-screen bg-gradient-to-b from-[#f0fdf4] via-[#f8f9ff] to-[#f0fdf4] text-[#0b1c30] flex items-center justify-center p-4 md:p-8">
      <Suspense
        fallback={
          <div className="max-w-xl w-full bg-white rounded-3xl shadow-md border border-slate-200 p-6 md:p-8 text-xs text-slate-500">
            Memuat kabar kegiatan masjid...
          </div>
        }
      >
        <BeritaDetailContent params={params} />
      </Suspense>
    </main>
  );
}
