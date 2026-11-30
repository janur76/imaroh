import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { DEFAULT_PHBI_AGENDAS, PhbiAgendaRecord } from "@/lib/phbi";

const SITE_URL = "https://imaroh.kalibu.id";
const PHBI_OG_IMAGE = `${SITE_URL}/agenda_phbi.jpg`;

function findPhbiAgenda(slugParam: string): PhbiAgendaRecord {
  const clean = decodeURIComponent(slugParam || "").trim().toLowerCase();
  const found = DEFAULT_PHBI_AGENDAS.find(
    (item) =>
      String(item.slug || "").toLowerCase() === clean ||
      String(item.id || "").toLowerCase() === clean
  );
  return found || DEFAULT_PHBI_AGENDAS[0];
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const agenda = findPhbiAgenda(slug);

  const title = `${agenda.judul} — Agenda PHBI Masjid Baitul Mu'minin`;
  const description = agenda.deskripsi
    ? String(agenda.deskripsi).slice(0, 180)
    : "Agenda Peringatan Hari Besar Islam (PHBI) Masjid Baitul Mu'minin Citra Mandiri Regency.";
  const pageUrl = `${SITE_URL}/phbi/${encodeURIComponent(slug)}`;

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
          url: PHBI_OG_IMAGE,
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
      images: [PHBI_OG_IMAGE],
    },
  };
}

async function PhbiDetailContent({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const agenda = findPhbiAgenda(slug);

  return (
    <div className="max-w-xl w-full bg-white rounded-3xl shadow-md border border-slate-200 p-6 md:p-8 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="inline-block text-[11px] font-bold uppercase tracking-wider text-emerald-700 bg-emerald-50 border border-emerald-200 px-3 py-1 rounded-full">
          {agenda.label_atas || "Syiar Masjid Baitul Mu'minin"}
        </span>
        {agenda.badge_tanggal && (
          <span className="text-xs font-semibold text-emerald-800">
            {agenda.badge_tanggal}
          </span>
        )}
      </div>

      <h1 className="text-xl md:text-2xl font-extrabold text-[#0b1c30] leading-snug">
        {agenda.judul}
      </h1>

      <p className="text-sm text-slate-600 leading-relaxed">
        {agenda.deskripsi}
      </p>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
        <div className="rounded-2xl bg-slate-50 border border-slate-100 p-3.5">
          <span className="text-[10px] font-bold uppercase text-slate-400 block">
            Perkiraan Waktu
          </span>
          <strong className="text-slate-800 mt-0.5 block">
            {agenda.waktu_utama || "Mengikuti penetapan takmir"}
          </strong>
        </div>
        <div className="rounded-2xl bg-slate-50 border border-slate-100 p-3.5">
          <span className="text-[10px] font-bold uppercase text-slate-400 block">
            Lokasi
          </span>
          <strong className="text-slate-800 mt-0.5 block">
            {agenda.lokasi_utama || "Masjid Baitul Mu'minin"}
          </strong>
        </div>
      </div>

      <div className="pt-4 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
        <Link
          href="/#phbi"
          className="inline-flex items-center justify-center rounded-xl bg-[#047857] hover:bg-[#064e3b] text-white text-xs font-bold px-5 py-2.5 transition"
        >
          Lihat Poster &amp; Detail PHBI →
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

export default function PhbiSharePage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  return (
    <main className="min-h-screen bg-gradient-to-b from-[#f0fdf4] via-[#f8f9ff] to-[#f0fdf4] text-[#0b1c30] flex items-center justify-center p-4 md:p-8">
      <Suspense
        fallback={
          <div className="max-w-xl w-full bg-white rounded-3xl shadow-md border border-slate-200 p-6 md:p-8 text-xs text-slate-500">
            Memuat agenda PHBI masjid...
          </div>
        }
      >
        <PhbiDetailContent params={params} />
      </Suspense>
    </main>
  );
}
