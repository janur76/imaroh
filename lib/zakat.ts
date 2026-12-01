export const ZAKAT_DEFAULTS = {
  /** Kadar zakat maal & penghasilan (2,5%) */
  KADAR_ZAKAT: 0.025,
  /** Nishab emas murni setara 85 gram (pedoman BAZNAS / MUI) */
  NISHAB_EMAS_GRAM: 85,
  /** Acuan default harga emas murni per gram (dapat diedit pengguna) */
  DEFAULT_HARGA_EMAS_PER_GRAM: 1500000,
  /** Takaran standar zakat fitrah per jiwa dalam kilogram */
  TAKARAN_FITRAH_KG: 2.5,
  /** Takaran standar zakat fitrah per jiwa dalam liter */
  TAKARAN_FITRAH_LITER: 3.5,
  /** Acuan default harga beras per kg (dapat diedit pengguna) */
  DEFAULT_HARGA_BERAS_PER_KG: 15000,
  /** Acuan default harga beras per liter (dapat diedit pengguna) */
  DEFAULT_HARGA_BERAS_PER_LITER: 12000,
} as const;

export type PeriodePenghasilan = "bulanan" | "tahunan";
export type SatuanFitrah = "kg" | "liter";

export interface ZakatPenghasilanInput {
  periode: PeriodePenghasilan;
  penghasilanUtama: number;
  pendapatanLain: number;
  pengurangKewajiban: number;
  hargaEmasPerGram: number;
}

export interface ZakatPenghasilanResult {
  penghasilanBruto: number;
  penghasilanBersih: number;
  nishabTahunan: number;
  nishabBerlaku: number;
  wajibZakat: boolean;
  nominalZakat: number;
}

export interface ZakatSimpananInput {
  saldoTabungan: number;
  nilaiEmasDanAset: number;
  utangJatuhTempo: number;
  hargaEmasPerGram: number;
  memenuhiHaul: boolean;
}

export interface ZakatSimpananResult {
  totalHarta: number;
  hartaBersih: number;
  nishabTahunan: number;
  wajibZakat: boolean;
  alasanBelumWajib: string | null;
  nominalZakat: number;
}

export interface ZakatFitrahInput {
  jumlahJiwa: number;
  satuan: SatuanFitrah;
  hargaPerSatuan: number;
}

export interface ZakatFitrahResult {
  jumlahJiwa: number;
  satuan: SatuanFitrah;
  takaranPerJiwa: number;
  totalBeras: number;
  nominalUang: number;
}

function sanitizeNonNegative(val: number): number {
  if (!Number.isFinite(val) || val < 0) return 0;
  return val;
}

export function hitungZakatPenghasilan(
  input: ZakatPenghasilanInput
): ZakatPenghasilanResult {
  const utama = sanitizeNonNegative(input.penghasilanUtama);
  const lain = sanitizeNonNegative(input.pendapatanLain);
  const pengurang = sanitizeNonNegative(input.pengurangKewajiban);
  const hargaEmas = sanitizeNonNegative(input.hargaEmasPerGram);

  const penghasilanBruto = utama + lain;
  const penghasilanBersih = Math.max(0, penghasilanBruto - pengurang);

  const nishabTahunan = Math.round(ZAKAT_DEFAULTS.NISHAB_EMAS_GRAM * hargaEmas);
  const nishabBerlaku =
    input.periode === "bulanan"
      ? Math.round(nishabTahunan / 12)
      : nishabTahunan;

  const wajibZakat =
    nishabBerlaku > 0 && penghasilanBersih >= nishabBerlaku;
  const nominalZakat = wajibZakat
    ? Math.round(penghasilanBersih * ZAKAT_DEFAULTS.KADAR_ZAKAT)
    : 0;

  return {
    penghasilanBruto,
    penghasilanBersih,
    nishabTahunan,
    nishabBerlaku,
    wajibZakat,
    nominalZakat,
  };
}

export function hitungZakatSimpanan(
  input: ZakatSimpananInput
): ZakatSimpananResult {
  const tabungan = sanitizeNonNegative(input.saldoTabungan);
  const emasAset = sanitizeNonNegative(input.nilaiEmasDanAset);
  const utang = sanitizeNonNegative(input.utangJatuhTempo);
  const hargaEmas = sanitizeNonNegative(input.hargaEmasPerGram);

  const totalHarta = tabungan + emasAset;
  const hartaBersih = Math.max(0, totalHarta - utang);
  const nishabTahunan = Math.round(ZAKAT_DEFAULTS.NISHAB_EMAS_GRAM * hargaEmas);

  const mencapaiNishab = nishabTahunan > 0 && hartaBersih >= nishabTahunan;
  const wajibZakat = Boolean(input.memenuhiHaul) && mencapaiNishab;

  let alasanBelumWajib: string | null = null;
  if (!mencapaiNishab && !input.memenuhiHaul) {
    alasanBelumWajib = "Harta bersih belum mencapai nishab dan belum genap haul 1 tahun.";
  } else if (!mencapaiNishab) {
    alasanBelumWajib = "Harta bersih belum mencapai batas nishab (setara 85 gram emas).";
  } else if (!input.memenuhiHaul) {
    alasanBelumWajib = "Sudah mencapai nishab, namun kepemilikan harta belum genap 1 tahun (haul).";
  }

  const nominalZakat = wajibZakat
    ? Math.round(hartaBersih * ZAKAT_DEFAULTS.KADAR_ZAKAT)
    : 0;

  return {
    totalHarta,
    hartaBersih,
    nishabTahunan,
    wajibZakat,
    alasanBelumWajib,
    nominalZakat,
  };
}

export function hitungZakatFitrah(
  input: ZakatFitrahInput
): ZakatFitrahResult {
  const jiwa = Math.max(1, Math.floor(sanitizeNonNegative(input.jumlahJiwa) || 1));
  const harga = sanitizeNonNegative(input.hargaPerSatuan);
  const takaranPerJiwa =
    input.satuan === "kg"
      ? ZAKAT_DEFAULTS.TAKARAN_FITRAH_KG
      : ZAKAT_DEFAULTS.TAKARAN_FITRAH_LITER;

  const totalBeras = Number((jiwa * takaranPerJiwa).toFixed(2));
  const nominalUang = Math.round(totalBeras * harga);

  return {
    jumlahJiwa: jiwa,
    satuan: input.satuan,
    takaranPerJiwa,
    totalBeras,
    nominalUang,
  };
}
