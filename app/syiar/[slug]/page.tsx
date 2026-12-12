import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { createClient } from "@supabase/supabase-js";
import {
  buildPhotoCandidates,
  DEFAULT_SYIAR_PROGRAMS,
  SYIAR_SITE_URL,
  SyiarProgramRecord,
} from "@/lib/syiar";
import SyiarShareActions from "@/components/SyiarShareActions";

const BASE_URL = (SYIAR_SITE_URL || "https://imaroh.kalibu.id").replace(/\/+$/, "");

interface InfoUtamaItem {
  label: string;
  nilai: string;
}

interface PaketQurbanItem {
  kode: string;
  judul: string;
  nominal: string;
  keterangan: string;
}

interface KontakWaItem {
  nama: string;
  nomorTampil: string;
  waLink: string;
}

interface SyiarDetailData {
  slug: string;
  badge: string;
  judul: string;
  subjudul: string;
  posterUrl: string;
  dalil: {
    teks: string;
    sumber: string;
  };
  deskripsi: string;
  infoUtama: InfoUtamaItem[];
  paketList: PaketQurbanItem[];
  kontakWa: KontakWaItem[];
}

type SyiarMode = "infaq_syiar" | "pendaftaran_paket" | "umum";

function detectSyiarMode(data: SyiarDetailData): SyiarMode {
  const haystack = `${data.badge} ${data.judul} ${data.slug}`.toLowerCase();

  if (
    data.paketList.length > 0 ||
    /\b(daftar|pendaftaran|qurban|tabungan|angsuran)\b/.test(haystack)
  ) {
    return "pendaftaran_paket";
  }

  if (/jum['’]?at|infaq|donasi|ramadhan|phbi|syiar/.test(haystack)) {
    return "infaq_syiar";
  }

  return "umum";
}

function formatDalilSumber(sumber?: string): string {
  const clean = String(sumber || "").trim();
  if (!clean) return "";
  const stripped = clean.replace(/^\(+|\)+$/g, "").trim();
  return stripped ? `(${stripped})` : "";
}

function toDetailData(record: SyiarProgramRecord): SyiarDetailData {
  return {
    slug: record.slug,
    badge: record.badge,
    judul: record.judul,
    subjudul: record.subjudul,
    posterUrl: record.poster_url || "/kajian-rutin.jpg",
    dalil: {
      teks: record.dalil_teks,
      sumber: record.dalil_sumber,
    },
    deskripsi: record.deskripsi || record.ringkasan,
    infoUtama: Array.isArray(record.info_utama) ? record.info_utama : [],
    paketList: Array.isArray(record.paket_list) ? record.paket_list : [],
    kontakWa: Array.isArray(record.kontak_wa) ? record.kontak_wa : [],
  };
}

async function getSyiarDetail(slug: string): Promise<SyiarDetailData | null> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL || "";
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || "";

  if (url && key) {
    try {
      const supabase = createClient(url, key, { auth: { persistSession: false } });
      const { data, error } = await supabase
        .from("syiar_program")
        .select("*")
        .eq("slug", slug)
        .eq("tampil_publik", true)
        .maybeSingle();

      if (!error && data) {
        return toDetailData(data as SyiarProgramRecord);
      }
    } catch (err) {
      console.error("Gagal membaca detail syiar dari Supabase:", err);
    }
  }

  const fallbackRecord = DEFAULT_SYIAR_PROGRAMS.find((item) => item.slug === slug);
  return fallbackRecord ? toDetailData(fallbackRecord) : null;
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const data = await getSyiarDetail(slug);

  if (!data) {
    return {
      title: "Program Syi'ar | Masjid Baitul Mu'minin",
      description:
        "Informasi dan agenda syi'ar resmi Masjid Baitul Mu'minin, Citra Mandiri Regency, Sidoarjo.",
    };
  }

  const pageUrl = `${BASE_URL}/syiar/${encodeURIComponent(data.slug)}`;
  const ogImageUrl = `${BASE_URL}/api/syiar/${encodeURIComponent(data.slug)}/poster`;
  const cleanDescription =
    (data.subjudul || data.deskripsi || "Informasi resmi Takmir Masjid Baitul Mu'minin.")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 180);

  return {
    title: `${data.judul} | Masjid Baitul Mu'minin`,
    description: cleanDescription,
    alternates: {
      canonical: pageUrl,
    },
    openGraph: {
      type: "article",
      locale: "id_ID",
      url: pageUrl,
      siteName: "Masjid Baitul Mu'minin",
      title: data.judul,
      description: cleanDescription,
      images: [
        {
          url: ogImageUrl,
          width: 1200,
          height: 630,
          alt: data.judul,
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      title: data.judul,
      description: cleanDescription,
      images: [ogImageUrl],
    },
  };
}

async function SyiarDetailContent({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const data = await getSyiarDetail(slug);

  if (!data) {
    return (
      <main className="min-h-screen bg-[#f8f9ff] flex items-center justify-center px-4">
        <div className="max-w-md w-full bg-white rounded-3xl p-8 border border-slate-200 shadow-sm text-center space-y-4">
          <span className="inline-block text-xs font-bold uppercase tracking-wider text-amber-700 bg-amber-50 px-3 py-1 rounded-full">
            Informasi Tidak Ditemukan
          </span>
          <h1 className="text-xl font-extrabold text-[#0b1c30]">
            Halaman Syi&apos;ar Belum Tersedia
          </h1>
          <p className="text-xs text-slate-500">
            Program atau informasi yang Anda cari tidak ditemukan atau sudah diperbarui.
          </p>
          <Link
            href="/"
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition"
          >
            <span>← Kembali ke Portal Utama</span>
          </Link>
        </div>
      </main>
    );
  }

  const posterCandidates = buildPhotoCandidates(data.posterUrl);
  const posterSrc = posterCandidates[0] || data.posterUrl;
  const sharePath = `/syiar/${data.slug}`;
  const formattedSumber = formatDalilSumber(data.dalil.sumber);
  const mode = detectSyiarMode(data);

  const contactTitle =
    mode === "infaq_syiar"
      ? "Infaq Syi'ar & Kontak Takmir"
      : mode === "pendaftaran_paket"
      ? "Informasi & Pendaftaran via WhatsApp"
      : "Informasi & Kontak Takmir via WhatsApp";

  const contactDescription =
    mode === "infaq_syiar"
      ? "Salurkan infaq terbaik untuk mendukung kelancaran syi'ar masjid atau hubungi pengurus Takmir via WhatsApp."
      : mode === "pendaftaran_paket"
      ? "Klik tombol di bawah untuk langsung terhubung dengan pengurus Takmir / Panitia."
      : "Hubungi pengurus Takmir Masjid Baitul Mu'minin jika membutuhkan informasi lanjutan.";

  const waCtaLabel = mode === "pendaftaran_paket" ? "Daftar / Chat WA →" : "Chat WA →";

  return (
    <main className="min-h-screen bg-gradient-to-b from-[#f0fdf4] via-[#f8f9ff] to-[#f0fdf4] text-[#0b1c30]">
      <header className="sticky top-0 z-40 bg-white/90 backdrop-blur-md border-b border-emerald-100 px-4 md:px-8 py-3.5 shadow-xs">
        <div className="max-w-6xl mx-auto flex items-center justify-between gap-4">
          <Link
            href="/"
            className="inline-flex items-center gap-2 text-xs sm:text-sm font-bold text-[#047857] hover:text-emerald-800 transition"
          >
            <span aria-hidden="true">←</span>
            <span>Kembali ke Portal Masjid</span>
          </Link>
          <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-700 bg-emerald-50 border border-emerald-200/80 px-3 py-1 rounded-full">
            {data.badge}
          </span>
        </div>
      </header>

      <div className="max-w-6xl mx-auto px-4 md:px-8 py-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          <div className="lg:col-span-5 bg-white rounded-3xl p-3 sm:p-4 border border-slate-200 shadow-sm space-y-3">
            <div className="rounded-2xl overflow-hidden bg-slate-100 border border-slate-200/70">
              <img
                src={posterSrc}
                alt={data.judul}
                className="w-full h-auto object-contain"
              />
            </div>
            <p className="text-[11px] text-center text-slate-400">
              Poster Resmi Takmir Masjid Baitul Mu&apos;minin
            </p>
          </div>

          <div className="lg:col-span-7 space-y-6">
            <div className="bg-white rounded-3xl p-6 md:p-8 border border-slate-200 shadow-sm space-y-5">
              <div>
                <span className="inline-block text-[11px] font-bold uppercase tracking-wider text-emerald-700 bg-emerald-50 px-3 py-1 rounded-full">
                  {data.badge}
                </span>
                <h1 className="text-2xl md:text-3xl font-extrabold text-[#0b1c30] mt-2 leading-tight">
                  {data.judul}
                </h1>
                <p className="text-xs md:text-sm font-medium text-slate-500 mt-1">
                  {data.subjudul}
                </p>
              </div>

              <SyiarShareActions
                badge={data.badge}
                judul={data.judul}
                ringkasan={data.subjudul || data.deskripsi}
                sharePath={sharePath}
                posterUrl={posterSrc}
              />

              {data.dalil.teks && (
                <blockquote className="rounded-2xl bg-emerald-50/70 border border-emerald-200/70 p-4 space-y-1">
                  <p className="text-xs md:text-sm italic font-medium text-[#064e3b] leading-relaxed">
                    {data.dalil.teks}
                  </p>
                  {formattedSumber && (
                    <footer className="text-[11px] font-bold text-[#047857]">
                      {formattedSumber}
                    </footer>
                  )}
                </blockquote>
              )}

              <p className="text-xs md:text-sm text-slate-600 leading-relaxed whitespace-pre-line">
                {data.deskripsi}
              </p>

              {data.infoUtama.length > 0 && (
                <div className="rounded-2xl border border-slate-200 overflow-hidden">
                  <dl className="divide-y divide-slate-100 text-xs md:text-sm">
                    {data.infoUtama.map((row, idx) => (
                      <div
                        key={idx}
                        className="grid grid-cols-1 sm:grid-cols-3 gap-1 px-4 py-3 bg-white even:bg-slate-50/60"
                      >
                        <dt className="font-semibold text-slate-500">{row.label}</dt>
                        <dd className="sm:col-span-2 font-bold text-[#0b1c30]">{row.nilai}</dd>
                      </div>
                    ))}
                  </dl>
                </div>
              )}
            </div>

            {data.paketList.length > 0 && (
              <div className="bg-white rounded-3xl p-6 md:p-8 border border-slate-200 shadow-sm space-y-4">
                <h2 className="text-lg font-extrabold text-[#0b1c30]">
                  Pilihan Paket Tabungan Qurban
                </h2>
                <div className="space-y-3">
                  {data.paketList.map((paket, idx) => (
                    <div
                      key={`${paket.kode}-${idx}`}
                      className="rounded-2xl border border-emerald-200/80 bg-emerald-50/40 p-4 space-y-1.5"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-[11px] font-extrabold uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-emerald-600 text-white">
                          {paket.kode}
                        </span>
                        <span className="text-sm md:text-base font-black text-[#047857]">
                          {paket.nominal}
                        </span>
                      </div>
                      <h3 className="text-sm font-bold text-[#0b1c30] pt-1">
                        {paket.judul}
                      </h3>
                      <p className="text-xs text-slate-600 leading-relaxed">
                        {paket.keterangan}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="bg-white rounded-3xl p-6 md:p-8 border border-slate-200 shadow-sm space-y-4">
              <div>
                <h2 className="text-base md:text-lg font-extrabold text-[#0b1c30]">
                  {contactTitle}
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">{contactDescription}</p>
              </div>

              {mode === "infaq_syiar" && (
                <div className="flex flex-wrap items-center gap-2.5">
                  <Link
                    href="/#qris"
                    className="inline-flex items-center justify-center rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 px-4 py-2 text-xs font-bold transition"
                  >
                    Salurkan Infaq / QRIS →
                  </Link>
                  <Link
                    href="/#syiar-masjid-heading"
                    className="inline-flex items-center justify-center rounded-xl bg-slate-50 hover:bg-slate-100 text-slate-700 border border-slate-200 px-4 py-2 text-xs font-bold transition"
                  >
                    Galeri &amp; Syi&apos;ar Masjid →
                  </Link>
                </div>
              )}

              {data.kontakWa.length > 0 && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {data.kontakWa.map((kontak, idx) => (
                    <a
                      key={`${kontak.nomorTampil}-${idx}`}
                      href={kontak.waLink}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-center justify-between gap-3 p-4 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white transition shadow-xs"
                    >
                      <div>
                        <p className="text-[11px] font-medium text-emerald-100">
                          {kontak.nama}
                        </p>
                        <p className="text-sm font-extrabold tracking-wide mt-0.5">
                          {kontak.nomorTampil}
                        </p>
                      </div>
                      <span className="text-xs font-bold bg-white/15 px-3 py-1.5 rounded-xl whitespace-nowrap">
                        {waCtaLabel}
                      </span>
                    </a>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      <footer className="mt-12 border-t border-slate-200 bg-white py-6 text-center text-xs text-slate-500">
        <p>© 2026 Masjid Baitul Mu&apos;minin • Powered by Imaroh SaaS (Kalibu ID)</p>
      </footer>
    </main>
  );
}

export default function SyiarDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  return (
    <Suspense
      fallback={
        <main className="min-h-screen bg-[#f8f9ff] flex items-center justify-center px-4">
          <p className="text-xs font-semibold text-slate-500">
            Memuat informasi syi&apos;ar masjid...
          </p>
        </main>
      }
    >
      <SyiarDetailContent params={params} />
    </Suspense>
  );
}
