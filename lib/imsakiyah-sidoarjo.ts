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
          ? "Santunan & Buka Puasa Bersama Jamaah"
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

export function isImsakiyahAktif(profil?: Record<string, any> | null): boolean {
  const raw = profil?.imsakiyah_aktif ?? profil?.ramadhan_aktif;
  if (raw !== undefined && raw !== null && String(raw).trim() !== "") {
    const val = String(raw).trim().toLowerCase();
    return val === "true" || val === "1" || val === "ya" || val === "aktif" || val === "on";
  }
  const envVal = String(process.env.NEXT_PUBLIC_IMSAKIKAH_AKTIF || "").trim().toLowerCase();
  return envVal === "true" || envVal === "1" || envVal === "aktif" || envVal === "on";
}

export function normalizeImsakiyahRows(rows: unknown): JadwalImsakiyahHari[] {
  if (!Array.isArray(rows) || rows.length === 0) {
    return DEFAULT_JADWAL_IMSAKIYAH_SIDOARJO;
  }

  const byHari = new Map<number, JadwalImsakiyahHari>();
  DEFAULT_JADWAL_IMSAKIYAH_SIDOARJO.forEach((item) => {
    byHari.set(item.hari, { ...item });
  });

  rows.forEach((r: any) => {
    const hari = Number(r?.hari);
    if (!Number.isFinite(hari) || hari < 1 || hari > 30) return;
    const prev = byHari.get(hari);
    byHari.set(hari, {
      hari,
      tanggalMasehi: String(r?.tanggal_masehi || prev?.tanggalMasehi || `Hari ke-${hari} Ramadhan`).trim(),
      tanggalHijriah: String(r?.tanggal_hijriah || prev?.tanggalHijriah || `${hari} Ramadhan`).trim(),
      imsak: String(r?.imsak || prev?.imsak || "04:10").trim(),
      subuh: String(r?.subuh || prev?.subuh || "04:20").trim(),
      dzuhur: String(r?.dzuhur || prev?.dzuhur || "11:44").trim(),
      ashar: String(r?.ashar || prev?.ashar || "15:05").trim(),
      maghrib: String(r?.maghrib || prev?.maghrib || "17:50").trim(),
      isya: String(r?.isya || prev?.isya || "19:08").trim(),
      catatanProgram: String(r?.catatan_program ?? prev?.catatanProgram ?? "").trim(),
    });
  });

  return Array.from(byHari.values()).sort((a, b) => a.hari - b.hari);
}
