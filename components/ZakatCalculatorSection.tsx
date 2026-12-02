"use client";

import { useState, useMemo } from "react";
import {
  ZAKAT_DEFAULTS,
  PeriodePenghasilan,
  SatuanFitrah,
  hitungZakatPenghasilan,
  hitungZakatSimpanan,
  hitungZakatFitrah,
} from "@/lib/zakat";

type KalkulatorTab = "penghasilan" | "simpanan" | "fitrah";

const ZAKAT_BLOCK_URL = "https://imaroh.kalibu.id/?zakat=1#kalkulator-zakat";
const POSTER_ZAKAT_PATH = "/poster-zakat.jpg";
const POSTER_ZAKAT_URL = "https://imaroh.kalibu.id/poster-zakat.jpg";

function formatRupiah(val: number): string {
  return `Rp ${Math.round(val || 0).toLocaleString("id-ID")}`;
}

const INPUT_CLASS =
  "w-full px-3.5 py-2.5 rounded-xl bg-white border border-emerald-200/90 text-sm font-semibold text-slate-900 shadow-[inset_0_1px_2px_rgba(6,78,59,0.08),0_3px_8px_-2px_rgba(6,78,59,0.08)] focus:outline-none focus:ring-2 focus:ring-amber-400/50 focus:border-emerald-600 transition";

function WhatsAppIcon({ className = "w-4 h-4" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="currentColor"
      className={className}
      aria-hidden="true"
    >
      <path d="M12.04 2C6.58 2 2.13 6.45 2.13 11.91c0 1.75.46 3.45 1.32 4.95L2.05 22l5.25-1.38c1.45.79 3.08 1.21 4.74 1.21 5.46 0 9.91-4.45 9.91-9.91 0-2.65-1.03-5.14-2.9-7.01A9.816 9.816 0 0 0 12.04 2zm5.82 14.01c-.24.68-1.41 1.3-1.96 1.38-.51.08-1.16.11-1.87-.12-.43-.14-.99-.32-1.7-.63-2.99-1.29-4.94-4.31-5.09-4.51-.15-.2-1.22-1.62-1.22-3.09 0-1.47.77-2.19 1.04-2.49.27-.3.6-.37.8-.37.2 0 .4 0 .57.01.18.01.43-.07.67.51.24.58.83 2.02.9 2.17.07.15.12.32.02.52-.1.2-.15.32-.3.5-.15.17-.31.39-.45.52-.15.15-.3.31-.13.61.17.3.77 1.27 1.65 2.06 1.14 1.01 2.09 1.33 2.39 1.48.3.15.47.12.65-.07.17-.2.75-.87.95-1.17.2-.3.4-.25.67-.15.27.1 1.74.82 2.04.97.3.15.5.22.57.35.08.12.08.72-.16 1.4z" />
    </svg>
  );
}

function FacebookIcon({ className = "w-4 h-4" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="currentColor"
      className={className}
      aria-hidden="true"
    >
      <path d="M13.5 22v-8.2h2.76l.41-3.2H13.5V8.55c0-.93.26-1.56 1.59-1.56h1.7V4.13c-.29-.04-1.3-.13-2.48-.13-2.45 0-4.13 1.5-4.13 4.25v2.35H7.4v3.2h2.78V22h3.32z" />
    </svg>
  );
}

function InstagramIcon({ className = "w-4 h-4" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <rect x="2.5" y="2.5" width="19" height="19" rx="5" />
      <circle cx="12" cy="12" r="4.2" />
      <circle cx="17.5" cy="6.5" r="1" fill="currentColor" stroke="none" />
    </svg>
  );
}

function IslamicSparkleOverlay() {
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
      <svg
        className="w-full h-full opacity-85"
        viewBox="0 0 1200 520"
        preserveAspectRatio="xMidYMid slice"
        fill="none"
      >
        <defs>
          <linearGradient id="sparkleGold" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#fef9c3" />
            <stop offset="55%" stopColor="#fbbf24" />
            <stop offset="100%" stopColor="#f59e0b" />
          </linearGradient>
          <linearGradient id="sparkleMint" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#ecfdf5" />
            <stop offset="100%" stopColor="#6ee7b7" />
          </linearGradient>
        </defs>

        <g transform="translate(265, 68)" opacity="0.28" stroke="#fde68a" strokeWidth="1.5">
          <rect x="-14" y="-14" width="28" height="28" rx="3" />
          <rect x="-14" y="-14" width="28" height="28" rx="3" transform="rotate(45)" />
          <circle cx="0" cy="0" r="5" fill="#fde68a" stroke="none" />
        </g>

        <g transform="translate(645, 92)" opacity="0.22" stroke="#a7f3d0" strokeWidth="1.5">
          <rect x="-16" y="-16" width="32" height="32" rx="3" />
          <rect x="-16" y="-16" width="32" height="32" rx="3" transform="rotate(45)" />
        </g>

        <path
          d="M520 56 A16 16 0 1 0 538 78 A12.5 12.5 0 1 1 520 56 Z"
          fill="url(#sparkleGold)"
          opacity="0.55"
        />

        <path
          d="M355 128 C357 136, 361 140, 369 142 C361 144, 357 148, 355 156 C353 148, 349 144, 341 142 C349 140, 353 136, 355 128 Z"
          fill="url(#sparkleGold)"
        />
        <path
          d="M445 38 C446.5 44, 449.5 47, 455.5 48.5 C449.5 50, 446.5 53, 445 59 C443.5 53, 440.5 50, 434.5 48.5 C440.5 47, 443.5 44, 445 38 Z"
          fill="#fef08a"
        />
        <path
          d="M742 152 C744 160, 748 164, 756 166 C748 168, 744 172, 742 180 C740 172, 736 168, 728 166 C736 164, 740 160, 742 152 Z"
          fill="url(#sparkleGold)"
        />
        <path
          d="M92 385 C93.5 391, 96.5 394, 102.5 395.5 C96.5 397, 93.5 400, 92 406 C90.5 400, 87.5 397, 81.5 395.5 C87.5 394, 90.5 391, 92 385 Z"
          fill="url(#sparkleMint)"
        />
        <path
          d="M585 352 C586.5 357, 589 359.5, 594 361 C589 362.5, 586.5 365, 585 370 C583.5 365, 581 362.5, 576 361 C581 359.5, 583.5 357, 585 352 Z"
          fill="#fde047"
        />
        <path
          d="M845 54 C846.5 60, 849.5 63, 855.5 64.5 C849.5 66, 846.5 69, 845 75 C843.5 69, 840.5 66, 834.5 64.5 C840.5 63, 843.5 60, 845 54 Z"
          fill="url(#sparkleMint)"
        />

        <circle cx="195" cy="52" r="4" fill="#fde047" opacity="0.85" />
        <circle cx="310" cy="42" r="3" fill="#a7f3d0" opacity="0.75" />
        <circle cx="395" cy="96" r="3.5" fill="#fbbf24" opacity="0.85" />
        <circle cx="485" cy="128" r="3" fill="#d1fae5" opacity="0.7" />
        <circle cx="695" cy="56" r="4" fill="#fde047" opacity="0.8" />
        <circle cx="785" cy="98" r="3" fill="#6ee7b7" opacity="0.75" />
        <circle cx="660" cy="235" r="3.5" fill="#fbbf24" opacity="0.85" />
        <circle cx="718" cy="312" r="4" fill="#fde047" opacity="0.85" />
        <circle cx="535" cy="285" r="3" fill="#a7f3d0" opacity="0.7" />
        <circle cx="425" cy="396" r="3.5" fill="#fbbf24" opacity="0.8" />
        <circle cx="655" cy="408" r="3" fill="#6ee7b7" opacity="0.75" />
        <circle cx="235" cy="422" r="3" fill="#fde047" opacity="0.75" />
      </svg>
    </div>
  );
}

export default function ZakatCalculatorSection() {
  const [activeTab, setActiveTab] = useState<KalkulatorTab>("penghasilan");
  const [copied, setCopied] = useState<boolean>(false);
  const [copiedRek, setCopiedRek] = useState<boolean>(false);
  const [copiedBlockLink, setCopiedBlockLink] = useState<boolean>(false);
  const [copiedIg, setCopiedIg] = useState<boolean>(false);
  const [modelImgError, setModelImgError] = useState<boolean>(false);
  const [emasImgError, setEmasImgError] = useState<boolean>(false);

  const [hargaEmas, setHargaEmas] = useState<number>(
    ZAKAT_DEFAULTS.DEFAULT_HARGA_EMAS_PER_GRAM
  );

  const [periode, setPeriode] = useState<PeriodePenghasilan>("bulanan");
  const [penghasilanUtama, setPenghasilanUtama] = useState<number>(0);
  const [pendapatanLain, setPendapatanLain] = useState<number>(0);
  const [pengurangKewajiban, setPengurangKewajiban] = useState<number>(0);

  const [saldoTabungan, setSaldoTabungan] = useState<number>(0);
  const [nilaiEmasDanAset, setNilaiEmasDanAset] = useState<number>(0);
  const [utangJatuhTempo, setUtangJatuhTempo] = useState<number>(0);
  const [memenuhiHaul, setMemenuhiHaul] = useState<boolean>(true);

  const [jumlahJiwa, setJumlahJiwa] = useState<number>(1);
  const [satuanFitrah, setSatuanFitrah] = useState<SatuanFitrah>("kg");
  const [hargaBerasKg, setHargaBerasKg] = useState<number>(
    ZAKAT_DEFAULTS.DEFAULT_HARGA_BERAS_PER_KG
  );
  const [hargaBerasLiter, setHargaBerasLiter] = useState<number>(
    ZAKAT_DEFAULTS.DEFAULT_HARGA_BERAS_PER_LITER
  );

  const hasilPenghasilan = useMemo(
    () =>
      hitungZakatPenghasilan({
        periode,
        penghasilanUtama,
        pendapatanLain,
        pengurangKewajiban,
        hargaEmasPerGram: hargaEmas,
      }),
    [periode, penghasilanUtama, pendapatanLain, pengurangKewajiban, hargaEmas]
  );

  const hasilSimpanan = useMemo(
    () =>
      hitungZakatSimpanan({
        saldoTabungan,
        nilaiEmasDanAset,
        utangJatuhTempo,
        hargaEmasPerGram: hargaEmas,
        memenuhiHaul,
      }),
    [saldoTabungan, nilaiEmasDanAset, utangJatuhTempo, hargaEmas, memenuhiHaul]
  );

  const hasilFitrah = useMemo(
    () =>
      hitungZakatFitrah({
        jumlahJiwa,
        satuan: satuanFitrah,
        hargaPerSatuan: satuanFitrah === "kg" ? hargaBerasKg : hargaBerasLiter,
      }),
    [jumlahJiwa, satuanFitrah, hargaBerasKg, hargaBerasLiter]
  );

  const buildBlockShareText = () =>
    [
      `*Kalkulator & Layanan Zakat — Masjid Baitul Mu'minin*`,
      `Hitung mandiri Zakat Penghasilan, Tabungan / Emas, maupun Zakat Fitrah sesuai pedoman BAZNAS & MUI:`,
      ZAKAT_BLOCK_URL,
      `Poster Zakat: ${POSTER_ZAKAT_URL}`,
      `Transfer Zakat: BSI 7309779368 (A.N. MASJID BAITUL MUMININ)`,
    ].join("\n");

  const buildRingkasanText = () => {
    if (activeTab === "penghasilan") {
      return [
        `*Simulasi Zakat Penghasilan (${periode === "bulanan" ? "Bulanan" : "Tahunan"})*`,
        `Penghasilan Bersih: ${formatRupiah(hasilPenghasilan.penghasilanBersih)}`,
        `Nishab (${periode === "bulanan" ? "85 gr emas / 12" : "85 gr emas"}): ${formatRupiah(hasilPenghasilan.nishabBerlaku)}`,
        `Status: ${hasilPenghasilan.wajibZakat ? "Wajib Zakat (2,5%)" : "Belum Mencapai Nishab"}`,
        `Kewajiban Zakat: ${formatRupiah(hasilPenghasilan.nominalZakat)}`,
        `Hitung mandiri di: ${ZAKAT_BLOCK_URL}`,
        `Poster Zakat: ${POSTER_ZAKAT_URL}`,
      ].join("\n");
    }
    if (activeTab === "simpanan") {
      return [
        `*Simulasi Zakat Maal (Tabungan / Emas)*`,
        `Harta Bersih: ${formatRupiah(hasilSimpanan.hartaBersih)}`,
        `Nishab (85 gr emas): ${formatRupiah(hasilSimpanan.nishabTahunan)}`,
        `Status: ${hasilSimpanan.wajibZakat ? "Wajib Zakat (2,5%)" : "Belum Wajib Zakat"}`,
        `Kewajiban Zakat: ${formatRupiah(hasilSimpanan.nominalZakat)}`,
        `Hitung mandiri di: ${ZAKAT_BLOCK_URL}`,
        `Poster Zakat: ${POSTER_ZAKAT_URL}`,
      ].join("\n");
    }
    return [
      `*Simulasi Zakat Fitrah*`,
      `Jumlah Jiwa: ${hasilFitrah.jumlahJiwa} jiwa`,
      `Takaran Beras: ${hasilFitrah.totalBeras.toLocaleString("id-ID")} ${hasilFitrah.satuan}`,
      `Estimasi Nominal Uang: ${formatRupiah(hasilFitrah.nominalUang)}`,
      `Hitung mandiri di: ${ZAKAT_BLOCK_URL}`,
      `Poster Zakat: ${POSTER_ZAKAT_URL}`,
    ].join("\n");
  };

  const triggerPosterDownload = () => {
    const link = document.createElement("a");
    link.href = POSTER_ZAKAT_PATH;
    link.download = "poster-zakat.jpg";
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleShareIgWithPoster = async (captionText: string) => {
    try {
      await navigator.clipboard.writeText(captionText);
    } catch {
      // Abaikan jika browser membatasi clipboard
    }

    if (typeof navigator !== "undefined" && typeof navigator.share === "function") {
      try {
        const res = await fetch(POSTER_ZAKAT_PATH);
        if (res.ok) {
          const blob = await res.blob();
          const file = new File([blob], "poster-zakat.jpg", {
            type: blob.type || "image/jpeg",
          });
          const sharePayload: ShareData = {
            title: "Saatnya Berzakat — Masjid Baitul Mu'minin",
            text: captionText,
            files: [file],
          };
          if (navigator.canShare?.(sharePayload)) {
            await navigator.share(sharePayload);
            setCopiedIg(true);
            setTimeout(() => setCopiedIg(false), 2500);
            return;
          }
        }
      } catch {
        // Fallback ke unduh poster bila share file dibatalkan atau tidak didukung
      }
    }

    triggerPosterDownload();
    setCopiedIg(true);
    setTimeout(() => setCopiedIg(false), 2500);
  };

  const handleSalinRekening = async () => {
    try {
      await navigator.clipboard.writeText("7309779368");
      setCopiedRek(true);
      setTimeout(() => setCopiedRek(false), 2000);
    } catch {
      // Abaikan jika browser membatasi clipboard
    }
  };

  const handleSalinLinkBlok = async () => {
    try {
      await navigator.clipboard.writeText(ZAKAT_BLOCK_URL);
      setCopiedBlockLink(true);
      setTimeout(() => setCopiedBlockLink(false), 2000);
    } catch {
      // Abaikan jika browser membatasi clipboard
    }
  };

  const handleSalinRingkasan = async () => {
    try {
      await navigator.clipboard.writeText(buildRingkasanText());
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Abaikan jika browser membatasi clipboard
    }
  };

  const scrollToQris = () => {
    const el = document.getElementById("qris");
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "center" });
    }
  };

  const waBlockShareUrl = `https://wa.me/?text=${encodeURIComponent(buildBlockShareText())}`;
  const fbBlockShareUrl = `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(
    ZAKAT_BLOCK_URL
  )}`;

  const waResultShareUrl = `https://wa.me/?text=${encodeURIComponent(buildRingkasanText())}`;
  const fbResultShareUrl = `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(
    ZAKAT_BLOCK_URL
  )}`;

  return (
    <section
      id="kalkulator-zakat"
      className="relative bg-gradient-to-b from-[#ecfdf5] via-white to-[#f0fdf4] rounded-3xl shadow-[0_24px_55px_-14px_rgba(6,78,59,0.26),0_6px_16px_-4px_rgba(180,83,9,0.12)] border-2 border-emerald-300/90"
    >
      {/* HERO BANNER: SAATNYA BERZAKAT */}
      <div className="relative overflow-hidden rounded-t-[22px] bg-gradient-to-br from-[#16a34a] via-[#047857] to-[#064e3b] text-white px-5 pt-6 pb-10 sm:px-8 sm:pt-8 sm:pb-12 lg:px-10 lg:pt-9 lg:pb-14">
        <IslamicSparkleOverlay />

        {/* Dekorasi Pita Emas */}
        <svg
          className="pointer-events-none absolute -top-4 -left-4 w-36 h-36 sm:w-48 sm:h-48 opacity-80"
          viewBox="0 0 200 200"
          fill="none"
          aria-hidden="true"
        >
          <defs>
            <linearGradient id="ribbonGoldL" x1="0" y1="0" x2="200" y2="200">
              <stop offset="0%" stopColor="#fef08a" />
              <stop offset="50%" stopColor="#f59e0b" />
              <stop offset="100%" stopColor="#b45309" />
            </linearGradient>
          </defs>
          <path
            d="M-10 35 C35 10, 45 75, 18 115 C-5 148, 35 175, 58 145"
            stroke="url(#ribbonGoldL)"
            strokeWidth="12"
            strokeLinecap="round"
          />
          <circle cx="95" cy="28" r="3" fill="#fde047" />
          <circle cx="130" cy="48" r="2.5" fill="#a7f3d0" />
        </svg>

        <svg
          className="pointer-events-none absolute -top-3 -right-3 w-36 h-36 sm:w-52 sm:h-52 opacity-80"
          viewBox="0 0 200 200"
          fill="none"
          aria-hidden="true"
        >
          <defs>
            <linearGradient id="ribbonGoldR" x1="200" y1="0" x2="0" y2="200">
              <stop offset="0%" stopColor="#fef08a" />
              <stop offset="55%" stopColor="#eab308" />
              <stop offset="100%" stopColor="#92400e" />
            </linearGradient>
          </defs>
          <path
            d="M210 25 C160 15, 155 70, 185 95 C210 115, 165 150, 145 125"
            stroke="url(#ribbonGoldR)"
            strokeWidth="13"
            strokeLinecap="round"
          />
          <circle cx="110" cy="34" r="3" fill="#fde047" />
        </svg>

        <div className="relative z-10 grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
          {/* Kolom Kiri Banner */}
          <div className="lg:col-span-7 space-y-4">
            <div className="inline-flex flex-wrap items-center gap-1.5">
              <span className="text-[10px] sm:text-[11px] font-extrabold uppercase tracking-wider text-amber-950 bg-gradient-to-r from-amber-200 via-amber-300 to-yellow-200 px-3 py-1 rounded-full shadow-sm">
                Pedoman BAZNAS &amp; MUI • Nishab 85gr Emas
              </span>
              <span className="text-[10px] sm:text-[11px] font-bold text-emerald-50 bg-white/15 px-3 py-1 rounded-full border border-white/20">
                Masjid Baitul Mu&apos;minin
              </span>
            </div>

            <div className="leading-none">
              <h2 className="text-3xl sm:text-4xl md:text-5xl font-black tracking-tight text-amber-300 drop-shadow-[0_3px_0_rgba(6,78,59,0.85)]">
                Saatnya
              </h2>
              <p className="text-3xl sm:text-4xl md:text-5xl font-black italic tracking-tight text-white -mt-1 drop-shadow-[0_3px_10px_rgba(2,44,34,0.45)]">
                Berzakat
              </p>
            </div>

            <p className="text-xs sm:text-sm leading-relaxed text-emerald-50/95 max-w-xl">
              Jangan tunda lagi! Saatnya kita berzakat untuk menebar manfaat dan keberkahan bagi
              semua. Setiap rupiah zakat Anda sangat berarti bagi mustahik yang membutuhkan.
            </p>

            {/* Info Rekening BSI + Tombol Salin */}
            <div className="inline-flex flex-wrap items-center gap-2.5 rounded-2xl bg-[#022c22]/45 backdrop-blur-xs border border-emerald-200/25 px-3.5 py-2.5">
              <div className="text-left">
                <span className="block text-[10px] font-semibold text-emerald-200">
                  Bisa via transfer ke (A.N. MASJID BAITUL MUMININ):
                </span>
                <span className="font-mono text-sm sm:text-base font-black tracking-wider text-amber-300 tabular-nums">
                  7309779368 (BSI)
                </span>
              </div>
              <button
                type="button"
                onClick={handleSalinRekening}
                className="px-3 py-1.5 rounded-xl bg-white hover:bg-amber-50 text-[#064e3b] text-[11px] font-extrabold transition shadow-xs"
              >
                {copiedRek ? "✓ Tersalin" : "📋 Salin Rek"}
              </button>
            </div>

            {/* Tombol Konsultasi WA, Jemput Zakat & Bagikan Blok Zakat */}
            <div className="flex flex-col sm:flex-row flex-wrap items-stretch sm:items-center gap-2.5 pt-1">
              <a
                href="https://wa.me/6285645618290?text=Assalamu%27alaikum%2C%20saya%20ingin%20konsultasi%20zakat%20Masjid%20Baitul%20Mu%27minin."
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-full bg-white hover:bg-emerald-50 text-[#047857] text-xs font-extrabold shadow-[0_8px_20px_-4px_rgba(2,44,34,0.4)] transition"
              >
                <WhatsAppIcon className="w-4 h-4 text-[#16a34a] shrink-0" />
                <span>Konsultasi Zakat: 0856-4561-8290</span>
              </a>
              <a
                href="https://wa.me/6285645618290?text=Assalamu%27alaikum%2C%20saya%20ingin%20layanan%20jemput%20zakat%20Masjid%20Baitul%20Mu%27minin."
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-full bg-gradient-to-r from-amber-300 via-amber-400 to-yellow-300 hover:brightness-105 text-[#022c22] text-xs font-extrabold shadow-[0_8px_20px_-4px_rgba(245,158,11,0.45)] transition"
              >
                <span>🤝</span>
                <span>Layanan Jemput Zakat!</span>
              </a>

              {/* Bagikan Blok Zakat */}
              <div className="inline-flex flex-wrap items-center gap-1.5 rounded-full bg-[#022c22]/45 border border-white/20 px-2.5 py-1.5 self-start sm:self-auto">
                <span className="text-[10px] font-bold text-emerald-100 pl-1">Bagikan:</span>
                <a
                  href={waBlockShareUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  title="Bagikan Kalkulator & Poster Zakat ke WhatsApp"
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white/95 hover:bg-white text-[#047857] text-[11px] font-extrabold transition"
                >
                  <WhatsAppIcon className="w-3.5 h-3.5 text-[#16a34a]" />
                  <span>WA</span>
                </a>
                <a
                  href={fbBlockShareUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  title="Bagikan Kalkulator & Poster Zakat ke Facebook"
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white/95 hover:bg-white text-[#0369a1] text-[11px] font-extrabold transition"
                >
                  <FacebookIcon className="w-3.5 h-3.5 text-[#0284c7]" />
                  <span>FB</span>
                </a>
                <button
                  type="button"
                  onClick={() => handleShareIgWithPoster(buildBlockShareText())}
                  title="Bagikan poster zakat & salin caption untuk Instagram"
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white/95 hover:bg-white text-[#be185d] text-[11px] font-extrabold transition"
                >
                  <InstagramIcon className="w-3.5 h-3.5 text-[#db2777]" />
                  <span>{copiedIg ? "✓ IG" : "IG"}</span>
                </button>
                <button
                  type="button"
                  onClick={handleSalinLinkBlok}
                  title="Salin tautan langsung blok zakat"
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-amber-300/95 hover:bg-amber-300 text-[#022c22] text-[11px] font-extrabold transition"
                >
                  <span>{copiedBlockLink ? "✓ Link" : "🔗 Link"}</span>
                </button>
              </div>
            </div>
          </div>

          {/* Kolom Kanan Banner: Foto Model */}
          <div className="lg:col-span-5 flex justify-center lg:justify-end self-end">
            {!modelImgError ? (
              <img
                src="/zakat-model.png"
                alt="Ilustrasi Ajakan Berzakat Masjid Baitul Mu'minin"
                onError={() => setModelImgError(true)}
                className="w-52 sm:w-64 lg:w-72 xl:w-80 h-auto object-contain drop-shadow-[0_16px_28px_rgba(2,44,34,0.45)] select-none -mb-10 sm:-mb-12 lg:-mb-14"
              />
            ) : (
              <div className="w-full max-w-xs rounded-3xl bg-white/10 backdrop-blur-md border border-amber-200/30 p-5 text-center space-y-2">
                <div className="text-4xl">🤲✨</div>
                <p className="text-xs font-extrabold text-amber-200 uppercase tracking-wider">
                  Zakat Membersihkan Harta &amp; Jiwa
                </p>
                <p className="text-[11px] text-emerald-100/90">
                  Kadar Zakat Maal 2,5% • Zakat Fitrah 2,5 kg / 3,5 liter beras per jiwa
                </p>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* STRIP TRANSISI PUTIH + EMAS BATANGAN + PILL AJAKAN HITUNG */}
      <div className="relative z-20 bg-white border-b border-emerald-200/80 px-5 sm:px-8 lg:px-10 py-4 sm:py-5 flex flex-col md:flex-row items-center justify-between gap-4 sm:gap-5">
        <div className="flex items-center gap-4 sm:gap-5 text-xs text-slate-600">
          {!emasImgError ? (
            <img
              src="/zakat-emas.png"
              alt="Acuan Nishab Emas 85 Gram"
              onError={() => setEmasImgError(true)}
              className="w-36 sm:w-48 h-auto object-contain -mt-14 sm:-mt-20 drop-shadow-[0_10px_18px_rgba(2,44,34,0.28)] shrink-0"
            />
          ) : (
            <span className="text-3xl shrink-0">🪙</span>
          )}
          <div className="space-y-0.5">
            <span className="font-extrabold text-sm text-[#064e3b] block">
              Simulasi Mandiri &amp; 100% Privasi Terjaga
            </span>
            <span className="text-[11px] sm:text-xs text-slate-500 block">
              Perhitungan berlangsung langsung di perangkat Anda tanpa menyimpan data pribadi ke server.
            </span>
          </div>
        </div>

        <div className="w-full md:w-auto text-center px-5 py-3 rounded-2xl bg-gradient-to-r from-[#16a34a] to-[#047857] text-white text-xs sm:text-sm font-extrabold shadow-[0_8px_18px_-4px_rgba(4,120,87,0.4)]">
          Hitung Estimasi Zakat Bapak/Ibu di Bawah Ini — Cepat, Jelas &amp; Sesuai Nishab
        </div>
      </div>

      {/* AREA KALKULATOR INTERAKTIF */}
      <div className="rounded-b-[22px] p-5 sm:p-6 md:p-8 space-y-6 bg-gradient-to-br from-[#ecfdf5]/85 via-[#d1fae5]/55 to-[#fef3c7]/35">
        {/* Tab Switcher Jenis Zakat */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <span className="text-xs font-extrabold uppercase tracking-wider text-[#064e3b]">
            Pilih Jenis Perhitungan Zakat:
          </span>
          <div className="flex flex-wrap items-center gap-1.5 bg-white p-1.5 rounded-2xl border border-emerald-200/90 shadow-[0_8px_20px_-6px_rgba(6,78,59,0.16)] max-w-full">
            {(
              [
                { id: "penghasilan", label: "💼 Penghasilan" },
                { id: "simpanan", label: "🪙 Tabungan / Emas" },
                { id: "fitrah", label: "🌾 Zakat Fitrah" },
              ] as { id: KalkulatorTab; label: string }[]
            ).map((tab) => {
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`min-w-0 whitespace-nowrap leading-none px-3 sm:px-3.5 py-2.5 rounded-xl text-xs font-extrabold transition-all text-center ${
                    active
                      ? "bg-[#047857] text-white shadow-[0_6px_14px_-3px_rgba(4,120,87,0.45)]"
                      : "text-[#064e3b]/80 hover:text-[#022c22] hover:bg-emerald-50"
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Grid Form Kiri & Hasil Kanan */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Kolom Input (7 Kolom) */}
          <div className="lg:col-span-7 space-y-4">
            {activeTab === "penghasilan" && (
              <>
                <div className="flex flex-wrap items-center justify-between gap-2 bg-white p-3.5 rounded-2xl border border-emerald-200/90 shadow-[0_8px_20px_-6px_rgba(6,78,59,0.14)]">
                  <span className="text-xs font-extrabold text-[#064e3b]">
                    Periode Perhitungan:
                  </span>
                  <div className="inline-flex gap-1 bg-emerald-50 p-1 rounded-xl border border-emerald-200/80 shadow-inner">
                    {(["bulanan", "tahunan"] as PeriodePenghasilan[]).map((p) => (
                      <button
                        key={p}
                        type="button"
                        onClick={() => setPeriode(p)}
                        className={`px-3 py-1 rounded-lg text-xs font-bold capitalize transition-all ${
                          periode === p
                            ? "bg-[#047857] text-white shadow-xs"
                            : "text-[#064e3b]/80 hover:bg-white"
                        }`}
                      >
                        {p}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div className="space-y-1">
                    <label className="block text-xs font-bold text-[#064e3b]">
                      Gaji / Penghasilan Utama ({periode === "bulanan" ? "per Bulan" : "per Tahun"})
                    </label>
                    <input
                      type="number"
                      min={0}
                      inputMode="numeric"
                      value={penghasilanUtama || ""}
                      onChange={(e) => setPenghasilanUtama(Number(e.target.value) || 0)}
                      placeholder="Contoh: 10000000"
                      className={INPUT_CLASS}
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="block text-xs font-bold text-[#064e3b]">
                      Bonus / Pendapatan Lainnya (Rp)
                    </label>
                    <input
                      type="number"
                      min={0}
                      inputMode="numeric"
                      value={pendapatanLain || ""}
                      onChange={(e) => setPendapatanLain(Number(e.target.value) || 0)}
                      placeholder="Opsional, misal: 2000000"
                      className={INPUT_CLASS}
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="block text-xs font-bold text-[#064e3b]">
                      Kebutuhan Pokok / Utang Jatuh Tempo (Rp)
                    </label>
                    <input
                      type="number"
                      min={0}
                      inputMode="numeric"
                      value={pengurangKewajiban || ""}
                      onChange={(e) => setPengurangKewajiban(Number(e.target.value) || 0)}
                      placeholder="Opsional (0 jika hitung bruto)"
                      className={INPUT_CLASS}
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="block text-xs font-bold text-[#064e3b]">
                      Acuan Harga Emas Murni / gram (Rp)
                    </label>
                    <input
                      type="number"
                      min={0}
                      inputMode="numeric"
                      value={hargaEmas || ""}
                      onChange={(e) => setHargaEmas(Number(e.target.value) || 0)}
                      className={INPUT_CLASS}
                    />
                  </div>
                </div>
              </>
            )}

            {activeTab === "simpanan" && (
              <>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div className="space-y-1">
                    <label className="block text-xs font-bold text-[#064e3b]">
                      Saldo Tabungan / Giro / Deposito (Rp)
                    </label>
                    <input
                      type="number"
                      min={0}
                      inputMode="numeric"
                      value={saldoTabungan || ""}
                      onChange={(e) => setSaldoTabungan(Number(e.target.value) || 0)}
                      placeholder="Contoh: 100000000"
                      className={INPUT_CLASS}
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="block text-xs font-bold text-[#064e3b]">
                      Nilai Emas / Perak / Aset Simpanan (Rp)
                    </label>
                    <input
                      type="number"
                      min={0}
                      inputMode="numeric"
                      value={nilaiEmasDanAset || ""}
                      onChange={(e) => setNilaiEmasDanAset(Number(e.target.value) || 0)}
                      placeholder="Di luar perhiasan wajar"
                      className={INPUT_CLASS}
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="block text-xs font-bold text-[#064e3b]">
                      Utang Jatuh Tempo Mendesak (Rp)
                    </label>
                    <input
                      type="number"
                      min={0}
                      inputMode="numeric"
                      value={utangJatuhTempo || ""}
                      onChange={(e) => setUtangJatuhTempo(Number(e.target.value) || 0)}
                      placeholder="Opsional"
                      className={INPUT_CLASS}
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="block text-xs font-bold text-[#064e3b]">
                      Acuan Harga Emas Murni / gram (Rp)
                    </label>
                    <input
                      type="number"
                      min={0}
                      inputMode="numeric"
                      value={hargaEmas || ""}
                      onChange={(e) => setHargaEmas(Number(e.target.value) || 0)}
                      className={INPUT_CLASS}
                    />
                  </div>
                </div>

                <label className="flex items-center gap-2.5 p-3.5 rounded-2xl bg-white border border-emerald-200/90 shadow-[0_8px_20px_-6px_rgba(6,78,59,0.14)] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={memenuhiHaul}
                    onChange={(e) => setMemenuhiHaul(e.target.checked)}
                    className="w-4 h-4 accent-[#047857] rounded"
                  />
                  <span className="text-xs font-semibold text-[#064e3b]">
                    Harta simpanan ini sudah tersimpan genap 1 tahun Hijriah/Masehi (memenuhi syarat{" "}
                    <strong>Haul</strong>)
                  </span>
                </label>
              </>
            )}

            {activeTab === "fitrah" && (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                <div className="space-y-1">
                  <label className="block text-xs font-bold text-[#064e3b]">
                    Jumlah Jiwa (Tanggungan)
                  </label>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      aria-label="Kurangi jumlah jiwa"
                      onClick={() => setJumlahJiwa((prev) => Math.max(1, prev - 1))}
                      className="w-10 h-10 shrink-0 rounded-xl bg-white hover:bg-emerald-50 active:scale-95 text-[#047857] border border-emerald-200/90 font-black text-base flex items-center justify-center shadow-2xs transition"
                    >
                      −
                    </button>
                    <input
                      type="number"
                      min={1}
                      step={1}
                      inputMode="numeric"
                      value={jumlahJiwa}
                      onChange={(e) =>
                        setJumlahJiwa(Math.max(1, Math.floor(Number(e.target.value) || 1)))
                      }
                      className={`${INPUT_CLASS} text-center px-2`}
                    />
                    <button
                      type="button"
                      aria-label="Tambah jumlah jiwa"
                      onClick={() => setJumlahJiwa((prev) => prev + 1)}
                      className="w-10 h-10 shrink-0 rounded-xl bg-[#047857] hover:bg-emerald-800 active:scale-95 text-white border border-emerald-700 font-black text-base flex items-center justify-center shadow-xs transition"
                    >
                      +
                    </button>
                  </div>
                </div>

                <div className="space-y-1">
                  <label className="block text-xs font-bold text-[#064e3b]">
                    Satuan Takaran Beras
                  </label>
                  <select
                    value={satuanFitrah}
                    onChange={(e) => setSatuanFitrah(e.target.value as SatuanFitrah)}
                    className={INPUT_CLASS}
                  >
                    <option value="kg">Kilogram (2,5 kg / jiwa)</option>
                    <option value="liter">Liter (3,5 liter / jiwa)</option>
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="block text-xs font-bold text-[#064e3b]">
                    Harga Beras per {satuanFitrah === "kg" ? "Kg" : "Liter"} (Rp)
                  </label>
                  <input
                    type="number"
                    min={0}
                    inputMode="numeric"
                    value={satuanFitrah === "kg" ? hargaBerasKg || "" : hargaBerasLiter || ""}
                    onChange={(e) => {
                      const val = Number(e.target.value) || 0;
                      if (satuanFitrah === "kg") setHargaBerasKg(val);
                      else setHargaBerasLiter(val);
                    }}
                    className={INPUT_CLASS}
                  />
                </div>
              </div>
            )}

            {/* Catatan Dasar Ketentuan */}
            <div className="rounded-2xl bg-white border border-amber-200/80 shadow-[0_8px_20px_-6px_rgba(6,78,59,0.12)] p-3.5 text-[11px] leading-relaxed text-[#064e3b]/90">
              <strong className="text-[#022c22]">Dasar Perhitungan:</strong> Mengacu ketentuan umum{" "}
              <strong>BAZNAS &amp; MUI</strong> (kadar zakat maal/penghasilan <strong>2,5%</strong>{" "}
              dengan nishab setara <strong>85 gram emas murni</strong>; zakat fitrah{" "}
              <strong>2,5 kg</strong> atau <strong>3,5 liter</strong> beras per jiwa). Sesuaikan
              nilai harga emas/beras di atas mengikuti harga pasar atau ketetapan SK setempat.
            </div>
          </div>

          {/* Kolom Hasil (5 Kolom) */}
          <div className="lg:col-span-5 rounded-3xl bg-gradient-to-b from-white via-white to-amber-50/50 border-2 border-amber-300/80 shadow-[0_20px_42px_-10px_rgba(6,78,59,0.26),0_8px_18px_-4px_rgba(217,119,6,0.16)] p-5 md:p-6 space-y-4">
            {activeTab === "penghasilan" && (
              <>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-extrabold uppercase tracking-wider text-[#065f46]">
                    Hasil Zakat Penghasilan
                  </span>
                  <span
                    className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold shadow-2xs ${
                      hasilPenghasilan.wajibZakat
                        ? "bg-[#047857] text-white"
                        : "bg-amber-50 text-amber-900 border border-amber-300/80"
                    }`}
                  >
                    {hasilPenghasilan.wajibZakat ? "Wajib Zakat" : "Belum Mencapai Nishab"}
                  </span>
                </div>

                <div className="rounded-2xl bg-gradient-to-r from-emerald-50/90 to-amber-50/80 border border-emerald-200/80 p-3.5">
                  <span className="text-xs font-semibold text-[#065f46]">
                    Kewajiban Zakat (2,5%)
                  </span>
                  <div className="text-2xl md:text-3xl font-black text-[#022c22] tabular-nums mt-0.5">
                    {formatRupiah(hasilPenghasilan.nominalZakat)}
                  </div>
                </div>

                <div className="space-y-1.5 pt-2 border-t border-emerald-200/80 text-xs">
                  <div className="flex justify-between text-slate-700">
                    <span>Penghasilan Terhitung:</span>
                    <strong className="tabular-nums">
                      {formatRupiah(hasilPenghasilan.penghasilanBersih)}
                    </strong>
                  </div>
                  <div className="flex justify-between text-slate-700">
                    <span>
                      Nishab ({periode === "bulanan" ? "85 gr emas / 12" : "85 gr emas"}):
                    </span>
                    <strong className="tabular-nums">
                      {formatRupiah(hasilPenghasilan.nishabBerlaku)}
                    </strong>
                  </div>
                </div>
              </>
            )}

            {activeTab === "simpanan" && (
              <>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-extrabold uppercase tracking-wider text-[#065f46]">
                    Hasil Zakat Tabungan / Emas
                  </span>
                  <span
                    className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold shadow-2xs ${
                      hasilSimpanan.wajibZakat
                        ? "bg-[#047857] text-white"
                        : "bg-amber-50 text-amber-900 border border-amber-300/80"
                    }`}
                  >
                    {hasilSimpanan.wajibZakat ? "Wajib Zakat" : "Belum Wajib Zakat"}
                  </span>
                </div>

                <div className="rounded-2xl bg-gradient-to-r from-emerald-50/90 to-amber-50/80 border border-emerald-200/80 p-3.5">
                  <span className="text-xs font-semibold text-[#065f46]">
                    Kewajiban Zakat Maal (2,5%)
                  </span>
                  <div className="text-2xl md:text-3xl font-black text-[#022c22] tabular-nums mt-0.5">
                    {formatRupiah(hasilSimpanan.nominalZakat)}
                  </div>
                </div>

                <div className="space-y-1.5 pt-2 border-t border-emerald-200/80 text-xs">
                  <div className="flex justify-between text-slate-700">
                    <span>Harta Bersih Wajib Zakat:</span>
                    <strong className="tabular-nums">
                      {formatRupiah(hasilSimpanan.hartaBersih)}
                    </strong>
                  </div>
                  <div className="flex justify-between text-slate-700">
                    <span>Nishab Tahunan (85 gr emas):</span>
                    <strong className="tabular-nums">
                      {formatRupiah(hasilSimpanan.nishabTahunan)}
                    </strong>
                  </div>
                  {hasilSimpanan.alasanBelumWajib && (
                    <p className="text-[11px] text-amber-950 bg-amber-100/80 border border-amber-300/80 rounded-xl p-2 mt-2">
                      {hasilSimpanan.alasanBelumWajib}
                    </p>
                  )}
                </div>
              </>
            )}

            {activeTab === "fitrah" && (
              <>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-extrabold uppercase tracking-wider text-[#065f46]">
                    Hasil Zakat Fitrah
                  </span>
                  <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-[#047857] text-white shadow-2xs">
                    {hasilFitrah.jumlahJiwa} Jiwa
                  </span>
                </div>

                <div className="rounded-2xl bg-gradient-to-r from-emerald-50/90 to-amber-50/80 border border-emerald-200/80 p-3.5">
                  <span className="text-xs font-semibold text-[#065f46]">
                    Estimasi Nominal Uang
                  </span>
                  <div className="text-2xl md:text-3xl font-black text-[#022c22] tabular-nums mt-0.5">
                    {formatRupiah(hasilFitrah.nominalUang)}
                  </div>
                </div>

                <div className="space-y-1.5 pt-2 border-t border-emerald-200/80 text-xs">
                  <div className="flex justify-between text-slate-700">
                    <span>
                      Takaran Beras ({hasilFitrah.takaranPerJiwa} {hasilFitrah.satuan}/jiwa):
                    </span>
                    <strong className="tabular-nums">
                      {hasilFitrah.totalBeras.toLocaleString("id-ID")} {hasilFitrah.satuan}
                    </strong>
                  </div>
                  <div className="flex justify-between text-slate-700">
                    <span>Harga Acuan Beras:</span>
                    <strong className="tabular-nums">
                      {formatRupiah(satuanFitrah === "kg" ? hargaBerasKg : hargaBerasLiter)} /{" "}
                      {satuanFitrah}
                    </strong>
                  </div>
                </div>
              </>
            )}

            {/* Tombol Aksi Utama */}
            <div className="pt-2 flex flex-col sm:flex-row gap-2.5">
              <button
                type="button"
                onClick={handleSalinRingkasan}
                className="flex-1 px-3.5 py-2.5 rounded-xl bg-white hover:bg-amber-50/70 text-[#047857] border border-emerald-200 text-xs font-bold transition shadow-[0_4px_10px_-2px_rgba(6,78,59,0.12)]"
              >
                {copied ? "✓ Hasil Tersalin" : "📋 Salin Rincian"}
              </button>
              <button
                type="button"
                onClick={scrollToQris}
                className="flex-1 px-3.5 py-2.5 rounded-xl bg-gradient-to-r from-[#047857] to-[#065f46] hover:from-emerald-800 hover:to-[#064e3b] text-white text-xs font-bold transition shadow-[0_8px_18px_-4px_rgba(4,120,87,0.45)]"
              >
                💳 Tunaikan via BSI / QRIS
              </button>
            </div>

            {/* Tombol Share Hasil Simulasi */}
            <div className="pt-2 border-t border-emerald-200/70 space-y-1.5">
              <span className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 text-center">
                Bagikan Hasil Simulasi:
              </span>
              <div className="grid grid-cols-3 gap-2">
                <a
                  href={waResultShareUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-xl bg-white hover:bg-emerald-50 border border-emerald-200 text-[11px] font-bold text-[#065f46] transition shadow-2xs"
                >
                  <WhatsAppIcon className="w-3.5 h-3.5 text-[#16a34a] shrink-0" />
                  <span>WA</span>
                </a>

                <a
                  href={fbResultShareUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-xl bg-white hover:bg-sky-50 border border-sky-200 text-[11px] font-bold text-[#0369a1] transition shadow-2xs"
                >
                  <FacebookIcon className="w-3.5 h-3.5 text-[#0284c7] shrink-0" />
                  <span>FB</span>
                </a>

                <button
                  type="button"
                  onClick={() => handleShareIgWithPoster(buildRingkasanText())}
                  className="inline-flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-xl bg-white hover:bg-pink-50 border border-pink-200 text-[11px] font-bold text-[#be185d] transition shadow-2xs"
                >
                  <InstagramIcon className="w-3.5 h-3.5 text-[#db2777] shrink-0" />
                  <span>{copiedIg ? "✓ Tersalin" : "IG"}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
