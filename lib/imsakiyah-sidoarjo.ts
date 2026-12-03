export interface JadwalImsakiyahHari {
  hari: number;
  tanggalMasehi: string;
  tanggalHijriah: string;
  imsak: string;
  subuh: string;
  dzuhur: string;
  ashar: string;
  maghrib: string;
  isya: string;
  catatanProgram?: string;
}

export interface ProgramRamadhanLink {
  id: string;
  judul: string;
  ringkasan: string;
  targetHref: string;
  badge?: string;
}

export const PROGRAM_RAMADHAN_TARGET_OPTIONS = [
  { label: "📅 Bagian Jadwal Kajian (#kajian)", value: "#kajian" },
  { label: "🕌 Bagian Syiar & Program Masjid (#syiar-masjid)", value: "#syiar-masjid" },
  { label: "💳 Bagian QRIS & Rekening BSI (#qris)", value: "#qris" },
  { label: "📊 Bagian Mutasi Kas Masjid (#mutasi)", value: "#mutasi" },
  { label: "🧮 Bagian Kalkulator Zakat (#kalkulator-zakat)", value: "#kalkulator-zakat" },
  { label: "🔗 Link Bebas (URL / Halaman / WA)", value: "__custom__" },
] as const;

export const DEFAULT_JADWAL_IMSAKIYAH_SIDOARJO: JadwalImsakiyahHari[] = Array.from(
  { length: 30 },
  (_, idx) => {
    const hari = idx + 1;
    const imsakMenit = Math.max(0, 12 - Math.floor(idx / 3));
    const subuhMenit = imsakMenit + 10;
    const maghribMenit = Math.min(59, 54 - Math.floor(idx / 4));
    const pad = (n: number) => String(n).padStart(2, "0");

    return {
      hari,
      tanggalMasehi: `Hari ke-${hari} Ramadhan`,
      tanggalHijriah: `${hari} Ramadhan`,
      imsak: `04:${pad(imsakMenit)}`,
      subuh: `04:${pad(subuhMenit)}`,
      dzuhur: "11:44",
      ashar: "15:05",
      maghrib: `17:${pad(maghribMenit)}`,
      isya: "19:08",
      catatanProgram:
        hari % 7 === 0
          ? "Santunan & Buka Puasa Bersama Jamaah & Warga Sekitar"
          : "Shalat Tarawih berjamaah, tadarus Al-Qur'an, dan kultum ba'da Isya",
    };
  }
);

export const DEFAULT_PROGRAM_RAMADHAN: ProgramRamadhanLink[] = [
  {
    id: "kajian-tarawih",
    badge: "Ibadah & Kajian",
    judul: "Jadwal Tarawih, Tadarus & Kultum",
    ringkasan: "Pantau agenda imam, kultum, dan kajian tematik Ramadhan di masjid.",
    targetHref: "#kajian",
  },
  {
    id: "takjil-syiar",
    badge: "Syiar Ramadhan",
    judul: "Program Takjil, Buka Bersama & Syiar",
    ringkasan: "Lihat program syiar, buka puasa bersama, dan kegiatan sosial Ramadhan.",
    targetHref: "#syiar-masjid",
  },
  {
    id: "infak-zakat",
    badge: "Dana & Transparansi",
    judul: "Infak Buka Puasa, Zakat & Mutasi Kas",
    ringkasan: "Salurkan amanah lewat BSI/QRIS atau cek rekap mutasi kas secara terbuka.",
    targetHref: "#qris",
  },
];

const PROFIL_FAST_CACHE_KEY = "imaroh_profil_fast_v1";

export function isImsakiyahAktif(profil: any): boolean {
  if (!profil || typeof profil !== "object") return false;
  const raw =
    profil.imsakiyah_aktif ??
    profil.imsakiyahAktif ??
    profil.aktif_imsakiyah ??
    profil.tampilkan_imsakiyah;

  if (typeof raw === "boolean") return raw;
  if (typeof raw === "number") return raw === 1;

  const str = String(raw ?? "").trim().toLowerCase();
  return ["true", "1", "ya", "yes", "aktif", "on", "tampil"].includes(str);
}

export function saveProfilFastCache(profil: any): void {
  if (typeof window === "undefined" || !profil || typeof profil !== "object") return;
  try {
    window.localStorage.setItem(
      PROFIL_FAST_CACHE_KEY,
      JSON.stringify({
        savedAt: Date.now(),
        profil,
      })
    );
  } catch {
    // Abaikan jika storage penuh atau diblokir
  }
}

export function readProfilFastCache(): any | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(PROFIL_FAST_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { profil?: any };
    return parsed?.profil && typeof parsed.profil === "object" ? parsed.profil : null;
  } catch {
    return null;
  }
}

export function normalizeProgramRamadhanList(rawInput: unknown): ProgramRamadhanLink[] {
  let parsedArray: any[] = [];

  if (Array.isArray(rawInput)) {
    parsedArray = rawInput;
  } else if (typeof rawInput === "string" && rawInput.trim()) {
    try {
      const json = JSON.parse(rawInput);
      if (Array.isArray(json)) {
        parsedArray = json;
      } else if (Array.isArray(json?.items)) {
        parsedArray = json.items;
      }
    } catch {
      parsedArray = [];
    }
  }

  return [0, 1, 2].map((idx) => {
    const fallback = DEFAULT_PROGRAM_RAMADHAN[idx];
    const item = parsedArray[idx];
    if (!item || typeof item !== "object") {
      return { ...fallback };
    }

    const judul = String(item.judul ?? item.title ?? "").trim();
    const ringkasan = String(item.ringkasan ?? item.deskripsi ?? item.desc ?? "").trim();
    const targetHref = String(item.targetHref ?? item.href ?? item.url ?? "").trim();
    const badge = String(item.badge ?? item.tag ?? "").trim();

    return {
      id: String(item.id || fallback.id || `slot-${idx + 1}`),
      badge: badge || fallback.badge,
      judul: judul || fallback.judul,
      ringkasan: ringkasan || fallback.ringkasan,
      targetHref: targetHref || fallback.targetHref,
    };
  });
}

function normalizeTime(val: unknown, fallback: string): string {
  const str = String(val ?? "").trim();
  if (!str) return fallback;
  const match = str.match(/(\d{1,2}):(\d{2})/);
  if (match) {
    return `${String(match[1]).padStart(2, "0")}:${match[2]}`;
  }
  return str;
}

export function normalizeImsakiyahRows(rawRows: unknown): JadwalImsakiyahHari[] {
  if (!Array.isArray(rawRows) || rawRows.length === 0) {
    return DEFAULT_JADWAL_IMSAKIYAH_SIDOARJO;
  }

  const byHari = new Map<number, JadwalImsakiyahHari>();

  rawRows.forEach((row: any, idx: number) => {
    if (!row || typeof row !== "object") return;
    const rawHari = Number(row.hari ?? row.hari_ke ?? row.day ?? idx + 1);
    const hari = Number.isFinite(rawHari) && rawHari >= 1 ? Math.round(rawHari) : idx + 1;
    const preset =
      DEFAULT_JADWAL_IMSAKIYAH_SIDOARJO.find((d) => d.hari === hari) ||
      DEFAULT_JADWAL_IMSAKIYAH_SIDOARJO[0];

    byHari.set(hari, {
      hari,
      tanggalHijriah: String(
        row.tanggal_hijriah ?? row.tanggalHijriah ?? preset.tanggalHijriah
      ).trim(),
      tanggalMasehi: String(
        row.tanggal_masehi ?? row.tanggalMasehi ?? preset.tanggalMasehi
      ).trim(),
      imsak: normalizeTime(row.imsak, preset.imsak),
      subuh: normalizeTime(row.subuh, preset.subuh),
      dzuhur: normalizeTime(row.dzuhur, preset.dzuhur),
      ashar: normalizeTime(row.ashar, preset.ashar),
      maghrib: normalizeTime(row.maghrib, preset.maghrib),
      isya: normalizeTime(row.isya, preset.isya),
      catatanProgram: String(
        row.catatan_program ?? row.catatanProgram ?? row.agenda ?? preset.catatanProgram ?? ""
      ).trim(),
    });
  });

  if (byHari.size === 0) {
    return DEFAULT_JADWAL_IMSAKIYAH_SIDOARJO;
  }

  return Array.from(byHari.values()).sort((a, b) => a.hari - b.hari);
}
