"use client";

import { useEffect, useState } from "react";

export type AdminModuleKey =
  | "kas"
  | "phbi"
  | "kegiatan"
  | "profil"
  | "kajian"
  | "imsakiyah"
  | "inventaris"
  | "syiar";

interface GuidePoint {
  label: string;
  text: string;
}

interface GuidePreset {
  title: string;
  subtitle: string;
  points: GuidePoint[];
}

const GUIDE_PRESETS: Record<AdminModuleKey, GuidePreset> = {
  kas: {
    title: "Panduan Pengisian Mutasi Kas (ISAK 35 & Sheets)",
    subtitle:
      "Pastikan Pos Dana ISAK 35, Akun Kas, dan nominal dicatat sesuai standar agar saldo dan laporan akurat.",
    points: [
      {
        label: "Pos Dana & Akun Kas",
        text: "Pilih salah satu dari 6 Pos Dana ISAK 35 dan Akun Kas (Tunai / Brankas atau Bank / QRIS). Gunakan Reklasifikasi Pos untuk alih dana resmi.",
      },
      {
        label: "Nominal & Bukti Nota",
        text: "Isi nominal angka bulat positif tanpa Rp, tanggal YYYY-MM-DD, uraian jelas, serta lampirkan foto nota bila tersedia.",
      },
      {
        label: "Audit VOID & Tutup Buku",
        text: "Batalkan transaksi keliru lewat tombol Hapus (VOID) dengan alasan wajib—jangan hapus baris Sheets manual. Tutup buku setiap akhir periode.",
      },
    ],
  },
  phbi: {
    title: "Panduan Pengisian Agenda PHBI",
    subtitle:
      "Atur informasi peringatan hari besar Islam agar jadwal dan rincian acara tampil rapi di portal.",
    points: [
      {
        label: "Nama & Tanggal",
        text: "Isi nama peringatan hari besar dan tanggal pelaksanaan dengan jelas serta format tanggal yang konsisten.",
      },
      {
        label: "Susunan Acara",
        text: "Tuliskan waktu, lokasi, dan rangkaian kegiatan secara ringkas agar mudah dipahami jamaah.",
      },
      {
        label: "Cek Publikasi",
        text: "Setelah simpan/update, pastikan data tersinkronisasi dan tidak ada baris kosong ganda.",
      },
    ],
  },
  kegiatan: {
    title: "Panduan Pengisian Kegiatan & Dokumentasi",
    subtitle:
      "Catat agenda kegiatan masjid beserta dokumentasi foto agar tampil jelas di halaman terkait.",
    points: [
      {
        label: "Judul & Waktu",
        text: "Gunakan judul singkat dan jelas, sertakan tanggal serta jam pelaksanaan.",
      },
      {
        label: "Foto Dokumentasi",
        text: "Unggah foto yang terang atau tempel tautan gambar valid (satu tautan per baris bila lebih dari satu).",
      },
      {
        label: "Keterangan Singkat",
        text: "Tulis ringkasan kegiatan seperlunya tanpa teks bertele-tele.",
      },
    ],
  },
  profil: {
    title: "Panduan Pengaturan Profil & Identitas Masjid",
    subtitle:
      "Perubahan di modul ini berdampak langsung pada identitas utama, running text, dan informasi donasi.",
    points: [
      {
        label: "Identitas & Alamat",
        text: "Pastikan nama masjid, alamat, dan kontak tertulis rapi dan tidak tertukar.",
      },
      {
        label: "Running Text",
        text: "Gunakan kalimat pengumuman singkat dan aktual agar nyaman dibaca jamaah.",
      },
      {
        label: "Logo & QRIS",
        text: "Gunakan tautan gambar HTTPS atau file terkompresi yang rapi agar tidak pecah atau terpotong.",
      },
    ],
  },
  kajian: {
    title: "Panduan Pengisian Jadwal & Materi Kajian",
    subtitle:
      "Kelola jadwal kajian rutin/tematik, pemateri, ringkasan isi, dan foto dokumentasi.",
    points: [
      {
        label: "Tema & Pemateri",
        text: "Isi judul tema kajian, nama pemateri, waktu, dan tempat dengan lengkap.",
      },
      {
        label: "Ringkasan Isi",
        text: "Tuliskan poin singkat isi kajian pada kolom deskripsi agar jamaah mendapat gambaran materi.",
      },
      {
        label: "Dokumentasi Foto",
        text: "Lampirkan tautan foto dokumentasi yang valid agar tampil pada detail agenda kajian.",
      },
    ],
  },
  imsakiyah: {
    title: "Panduan Pengisian Jadwal Imsakiyah & Ramadhan",
    subtitle:
      "Atur status aktif modal, jadwal 30 hari Sidoarjo, tanggal acuan, dan kartu program Ramadhan.",
    points: [
      {
        label: "Saklar & Preset 30 Hari",
        text: "Gunakan saklar ON/OFF untuk mengontrol tampilan modal di publik, lalu sesuaikan jadwal 30 hari format HH:MM.",
      },
      {
        label: "Tanggal Jadwal Hari Ini",
        text: "Isi tanggal Masehi format YYYY-MM-DD agar tombol Jadwal Hari Ini otomatis mengarah ke hari berjalan.",
      },
      {
        label: "Kartu Program",
        text: "Pastikan judul, ringkasan, dan tautan/tujuan kartu program Ramadhan terisi rapi.",
      },
    ],
  },
  inventaris: {
    title: "Panduan Pengisian Inventaris & Aset Masjid",
    subtitle:
      "Data inventaris yang tercatat di sini juga menjadi sumber laporan transparansi aset di halaman publik.",
    points: [
      {
        label: "Kode & Nama Barang",
        text: "Gunakan prefix kategori yang sesuai (MBM-EL-, MBM-IB-, MBM-FN-, MBM-OP-, MBM-LN-) dan nama jelas.",
      },
      {
        label: "Jumlah & Kondisi",
        text: "Isi jumlah unit angka bulat dan pilih kondisi (Baik, Kurang Baik, Perbaikan, Rusak) agar filter & badge publik sinkron.",
      },
      {
        label: "Lokasi Penempatan",
        text: "Samakan penamaan lokasi ruangan dan gunakan fitur kelola lokasi bila ada salah ketik.",
      },
    ],
  },
  syiar: {
    title: "Panduan Pengisian Program Syiar Masjid",
    subtitle:
      "Kelola program syiar beserta poster, ringkasan kartu, galeri foto, dan konten halaman detail.",
    points: [
      {
        label: "Badge & Ringkasan",
        text: "Isi badge singkat dan ringkasan padat agar kartu di beranda tetap seimbang dan mudah dibaca.",
      },
      {
        label: "Poster & Galeri",
        text: "Pastikan URL poster dan galeri foto valid serta memiliki proporsi yang sesuai.",
      },
      {
        label: "Konten Detail",
        text: "Susun penjelasan program dengan paragraf yang rapi untuk halaman detail syiar.",
      },
    ],
  },
};

function ModuleSvgIcon({ module }: { module: AdminModuleKey }) {
  switch (module) {
    case "kas":
      return (
        <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
          <rect x="2" y="5" width="20" height="14" rx="2.5" />
          <circle cx="12" cy="12" r="2.5" />
          <path d="M6 9h.01M18 15h.01" />
        </svg>
      );
    case "phbi":
      return (
        <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
          <rect x="3" y="4" width="18" height="17" rx="2" />
          <path d="M16 2v4M8 2v4M3 10h18" />
          <path d="M12 13v4M10 15h4" />
        </svg>
      );
    case "kegiatan":
      return (
        <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
          <rect x="3" y="3" width="18" height="18" rx="2" />
          <circle cx="9" cy="9" r="1.5" />
          <path d="m21 15-4.5-4.5L5 21" />
        </svg>
      );
    case "profil":
      return (
        <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
          <path d="M3 21h18M5 21V8l7-5 7 5v13" />
          <path d="M9 21v-5h6v5" />
        </svg>
      );
    case "kajian":
      return (
        <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
          <path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20" />
          <path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2Z" />
        </svg>
      );
    case "imsakiyah":
      return (
        <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
          <path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z" />
        </svg>
      );
    case "inventaris":
      return (
        <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
          <path d="M21 8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z" />
          <path d="m3.3 7 8.7 5 8.7-5M12 22V12" />
        </svg>
      );
    case "syiar":
      return (
        <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
          <path d="m3 11 18-5v12L3 13v-2Z" />
          <path d="M11.6 16.8a3 3 0 1 1-5.8-1.6" />
        </svg>
      );
  }
}

export default function AdminGuideBanner({
  module,
  defaultOpen = false,
  className = "",
}: {
  module: AdminModuleKey;
  defaultOpen?: boolean;
  className?: string;
}) {
  const storageKey = `imaroh_admin_guide_open_${module}`;
  const [isOpen, setIsOpen] = useState<boolean>(defaultOpen);
  const [copied, setCopied] = useState<boolean>(false);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(storageKey);
      if (saved === "1") {
        setIsOpen(true);
      } else if (saved === "0") {
        setIsOpen(false);
      }
    } catch {
      // Abaikan error akses localStorage
    }
  }, [storageKey]);

  const handleToggle = () => {
    const next = !isOpen;
    setIsOpen(next);
    try {
      window.localStorage.setItem(storageKey, next ? "1" : "0");
    } catch {
      // Abaikan error akses localStorage
    }
  };

  const preset = GUIDE_PRESETS[module];

  const handleCopyGuide = async () => {
    const text = [
      preset.title,
      preset.subtitle,
      ...preset.points.map((pt) => `- ${pt.label}: ${pt.text}`),
    ].join("\n");
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Abaikan error clipboard
    }
  };

  return (
    <section
      className={`rounded-2xl bg-amber-50 border border-amber-300 border-l-4 border-l-amber-500 text-amber-950 shadow-2xs overflow-hidden ${className}`}
    >
      <div className="px-4 py-3 flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={handleToggle}
          aria-expanded={isOpen}
          className="flex items-center gap-2.5 text-left min-w-0 flex-1 group"
        >
          <span className="w-8 h-8 rounded-xl bg-amber-200/80 text-amber-900 border border-amber-300 flex items-center justify-center shrink-0 group-hover:bg-amber-300/80 transition">
            <ModuleSvgIcon module={module} />
          </span>
          <div className="min-w-0">
            <span className="block text-xs sm:text-sm font-extrabold text-amber-950 truncate">
              {preset.title}
            </span>
            <span className="block text-[11px] text-amber-900/80 truncate">
              {isOpen ? preset.subtitle : "Klik untuk membuka panduan pengisian modul ini"}
            </span>
          </div>
        </button>

        <button
          type="button"
          onClick={handleToggle}
          aria-expanded={isOpen}
          className="shrink-0 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-200/80 hover:bg-amber-300/80 text-amber-950 border border-amber-300 text-[11px] font-bold transition"
        >
          <span>{isOpen ? "Tutup Panduan" : "Panduan Pengisian"}</span>
          <svg
            className={`w-3.5 h-3.5 transition-transform duration-200 ${isOpen ? "rotate-180" : ""}`}
            viewBox="0 0 20 20"
            fill="currentColor"
          >
            <path
              fillRule="evenodd"
              d="M5.23 7.21a.75.75 0 011.06.02L10 11.168l3.71-3.938a.75.75 0 111.08 1.04l-4.25 4.5a.75.75 0 01-1.08 0l-4.25-4.5a.75.75 0 01.02-1.06z"
              clipRule="evenodd"
            />
          </svg>
        </button>
      </div>

      {isOpen && (
        <div className="px-4 pb-4 pt-3 border-t border-amber-200/90 bg-amber-50/70 space-y-2.5">
          <div className="flex justify-end">
            <button
              type="button"
              onClick={handleCopyGuide}
              className="text-[11px] font-bold text-amber-950 bg-white hover:bg-amber-100/70 px-2.5 py-1 rounded-lg border border-amber-300/90 transition"
            >
              {copied ? "✓ Panduan Tersalin" : "📋 Salin Panduan"}
            </button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
            {preset.points.map((pt) => (
              <div
                key={pt.label}
                className="rounded-xl bg-white/90 border border-amber-200/90 p-3 text-xs leading-relaxed"
              >
                <span className="block font-extrabold text-amber-950 mb-0.5">{pt.label}</span>
                <span className="text-[11px] text-amber-900/90">{pt.text}</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
