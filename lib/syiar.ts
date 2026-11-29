export interface InfoUtamaItem {
  label: string;
  nilai: string;
}

export interface PaketQurbanItem {
  kode: string;
  judul: string;
  nominal: string;
  keterangan: string;
}

export interface KontakWaItem {
  nama: string;
  nomorTampil: string;
  waLink: string;
}

export interface SyiarProgramRecord {
  id?: string;
  slug: string;
  badge: string;
  judul: string;
  subjudul: string;
  ringkasan: string;
  deskripsi: string;
  poster_url: string;
  galeri_foto?: string[];
  dalil_teks: string;
  dalil_sumber: string;
  info_utama: InfoUtamaItem[];
  paket_list: PaketQurbanItem[];
  kontak_wa: KontakWaItem[];
  urutan: number;
  tampil_publik: boolean;
}

export const SYIAR_SITE_URL = "https://imaroh.kalibu.id";
export const JUMAT_PERDANA_POSTER_PATH = "/sholat-jumat-perdana-januari-2027.jpg";

export function extractDriveFileId(rawUrl: string): string | null {
  const trimmed = String(rawUrl || "").trim();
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

export function normalizeDriveImageUrl(rawUrl: string): string {
  const trimmed = String(rawUrl || "").trim();
  if (!trimmed) return "";

  const fileId = extractDriveFileId(trimmed);
  if (fileId) {
    return `https://lh3.googleusercontent.com/d/${fileId}`;
  }

  return trimmed;
}

export function buildPhotoCandidates(rawUrl: string): string[] {
  const trimmed = String(rawUrl || "").trim();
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

export function resolveOgPosterUrl(
  posterUrl: string,
  slug = "",
  judul = ""
): string {
  const trimmed = String(posterUrl || "").trim();
  const combinedText = `${slug} ${judul}`.toLowerCase();

  if (trimmed.startsWith("/")) {
    return `${SYIAR_SITE_URL}${trimmed}`;
  }

  const isDriveOrLh3 =
    Boolean(extractDriveFileId(trimmed)) ||
    trimmed.includes("drive.google.com") ||
    trimmed.includes("googleusercontent.com");

  if (trimmed && /^https?:\/\//i.test(trimmed) && !isDriveOrLh3) {
    return trimmed;
  }

  if (
    combinedText.includes("jumat") ||
    combinedText.includes("jum-at") ||
    combinedText.includes("perdana")
  ) {
    return `${SYIAR_SITE_URL}${JUMAT_PERDANA_POSTER_PATH}`;
  }

  if (combinedText.includes("qurban")) {
    return `${SYIAR_SITE_URL}/tabungan-qurban.jpg`;
  }

  return `${SYIAR_SITE_URL}/kajian-rutin.jpg`;
}

export function buildWhatsAppLink(
  nomorTampil: string,
  namaKontak: string,
  judulProgram: string
): string {
  const digits = String(nomorTampil || "").replace(/\D/g, "");
  if (!digits) return "";
  const international = digits.startsWith("0")
    ? `62${digits.slice(1)}`
    : digits.startsWith("62")
    ? digits
    : `62${digits}`;
  const sapaan = namaKontak ? ` ${namaKontak.trim()}` : "";
  const teks = `Assalamu'alaikum${sapaan}, saya ingin bertanya / mendaftar informasi program "${judulProgram}" di Masjid Baitul Mu'minin.`;
  return `https://wa.me/${international}?text=${encodeURIComponent(teks)}`;
}

export function slugifySyiar(input: string): string {
  return String(input || "")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, "")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");
}

export const DEFAULT_SYIAR_PROGRAMS: SyiarProgramRecord[] = [
  {
    slug: "kajian-rutin",
    badge: "Kajian Rutin",
    judul: "Kajian Rutin Kitab Nashoihud Diniyah",
    subjudul: "Masjid Baitul Mu'minin • Perumahan Citra Mandiri Regency",
    ringkasan:
      "Setiap hari Sabtu ba'da Subuh (04.30 – Syuruq) bersama Ust. Habib Al Amin, S.Th.I.M.Sy di Masjid Baitul Mu'minin.",
    deskripsi:
      "Kajian rutin pekanan pembahasan Kitab Nashoihud Diniyah yang terbuka untuk seluruh jamaah Masjid Baitul Mu'minin dan warga sekitar Citra Mandiri Regency.",
    poster_url: "/kajian-rutin.jpg",
    galeri_foto: [],
    dalil_teks:
      "“Siapa yang menempuh jalan untuk mencari ilmu, maka Allah akan mudahkan baginya jalan menuju surga.”",
    dalil_sumber: "HR. Muslim, no. 2699",
    info_utama: [
      { label: "Kitab Kajian", nilai: "Nashoihud Diniyah" },
      { label: "Pemateri", nilai: "Ust. Habib Al Amin, S.Th.I.M.Sy" },
      { label: "Hari / Waktu", nilai: "Setiap hari Sabtu, ba'da Subuh" },
      { label: "Pukul", nilai: "04.30 WIB – Syuruq" },
      { label: "Lokasi", nilai: "Masjid Baitul Mu'minin, Citra Mandiri Regency" },
    ],
    paket_list: [],
    kontak_wa: [
      {
        nama: "Takmir / Informasi Kajian",
        nomorTampil: "0856-4561-8290",
        waLink:
          "https://wa.me/6285645618290?text=Assalamu'alaikum%2C%20saya%20ingin%20bertanya%20informasi%20Kajian%20Rutin%20Kitab%20Nashoihud%20Diniyah%20di%20Masjid%20Baitul%20Mu'minin.",
      },
    ],
    urutan: 1,
    tampil_publik: true,
  },
  {
    slug: "tabungan-qurban",
    badge: "Syiar Qurban",
    judul: "Ayoo Menabung Qurban Baitul Mu'minin",
    subjudul: "Persiapkan Ibadah Qurban Anda Lebih Awal & Mudah",
    ringkasan:
      "Program tabungan & angsuran Qurban Paket Sapi dan Kambing untuk persiapan ibadah Qurban lebih awal dan terencana.",
    deskripsi:
      "Program tabungan dan angsuran Qurban yang dikelola Takmir Masjid Baitul Mu'minin untuk memudahkan jamaah merencanakan ibadah Qurban secara ringan dan terstruktur. Seluruh paket sudah termasuk biaya operasional.",
    poster_url: "/tabungan-qurban.jpg",
    galeri_foto: [],
    dalil_teks: "“Maka laksanakanlah shalat karena Tuhanmu, dan berkurbanlah.”",
    dalil_sumber: "Q.S. Al-Kautsar: 2",
    info_utama: [
      { label: "Penyelenggara", nilai: "Takmir Masjid Baitul Mu'minin" },
      { label: "Biaya Operasional", nilai: "Sudah termasuk dalam seluruh paket" },
      { label: "Instagram Resmi", nilai: "@baitulmuminin" },
    ],
    paket_list: [
      {
        kode: "PAKET A (SAPI)",
        judul: "Sapi Kolektif 7 Orang (Program 10 Bulan)",
        nominal: "Rp 350.000 / bulan",
        keterangan:
          "Angsuran per orang selama 10 bulan (1 Sapi untuk 7 orang). Biaya operasional sudah termasuk.",
      },
      {
        kode: "PAKET B (SAPI • 2 TAHUN)",
        judul: "Sapi Kelompok 14 Orang (Program 22 Bulan)",
        nominal: "Rp 150.000 / bulan",
        keterangan:
          "Angsuran per orang selama 22 bulan (1 Sapi untuk 7 orang per tahun pelaksanaan). Biaya operasional sudah termasuk.",
      },
      {
        kode: "PAKET C (KAMBING)",
        judul: "Domba / Kambing Mandiri (Program 10 Bulan)",
        nominal: "Rp 350.000 / bulan",
        keterangan:
          "Angsuran per orang selama 10 bulan (1 Domba/Kambing untuk 1 orang). Biaya operasional sudah termasuk.",
      },
    ],
    kontak_wa: [
      {
        nama: "Panitia Qurban (Huda)",
        nomorTampil: "0856 4561 8290",
        waLink:
          "https://wa.me/6285645618290?text=Assalamu'alaikum%20Mas%20Huda%2C%20saya%20ingin%20mendaftar%20/%20tanya%20program%20Tabungan%20Qurban%20Masjid%20Baitul%20Mu'minin.",
      },
      {
        nama: "Panitia Qurban (Sarwanto)",
        nomorTampil: "0878 6694 4929",
        waLink:
          "https://wa.me/6287866944929?text=Assalamu'alaikum%20Mas%20Sarwanto%2C%20saya%20ingin%20mendaftar%20/%20tanya%20program%20Tabungan%20Qurban%20Masjid%20Baitul%20Mu'minin.",
      },
    ],
    urutan: 2,
    tampil_publik: true,
  },
];
