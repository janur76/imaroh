// --- HELPER PARSING & NORMALISASI DATA KAS IMAROH ---

export type JenisTransaksi = "Masuk" | "Keluar";
export type BukuStatus = "OPEN" | "CLOSED" | "VOID";

const JAKARTA_DATE_FORMATTER = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Jakarta",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

const MONTH_NAME_MAP: Record<string, number> = {
  jan: 1,
  januari: 1,
  january: 1,
  feb: 2,
  februari: 2,
  february: 2,
  peb: 2,
  pebruari: 2,
  mar: 3,
  maret: 3,
  march: 3,
  apr: 4,
  april: 4,
  mei: 5,
  may: 5,
  jun: 6,
  juni: 6,
  june: 6,
  jul: 7,
  juli: 7,
  july: 7,
  agu: 8,
  ags: 8,
  agust: 8,
  agustus: 8,
  aug: 8,
  august: 8,
  sep: 9,
  sept: 9,
  september: 9,
  okt: 10,
  oktober: 10,
  oct: 10,
  october: 10,
  nov: 11,
  nop: 11,
  november: 11,
  nopember: 11,
  des: 12,
  desember: 12,
  dec: 12,
  december: 12,
};

export function getJakartaDateIso(): string {
  const parts = JAKARTA_DATE_FORMATTER.formatToParts(new Date());
  const getPart = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((part) => part.type === type)?.value ?? "";
  return `${getPart("year")}-${getPart("month")}-${getPart("day")}`;
}

function formatDateInJakarta(dateObj: Date): string {
  if (Number.isNaN(dateObj.getTime())) return "";
  const parts = JAKARTA_DATE_FORMATTER.formatToParts(dateObj);
  const getPart = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((part) => part.type === type)?.value ?? "";
  const y = getPart("year");
  const m = getPart("month");
  const d = getPart("day");
  return y && m && d ? `${y}-${m}-${d}` : "";
}

function isValidYmd(year: number, month: number, day: number): boolean {
  if (!Number.isInteger(year) || !Number.isInteger(month) || !Number.isInteger(day)) {
    return false;
  }
  if (year < 1900 || year > 2100 || month < 1 || month > 12 || day < 1 || day > 31) {
    return false;
  }
  const dt = new Date(Date.UTC(year, month - 1, day));
  return (
    dt.getUTCFullYear() === year &&
    dt.getUTCMonth() === month - 1 &&
    dt.getUTCDate() === day
  );
}

function formatYmd(year: number, month: number, day: number): string {
  return `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(day).padStart(
    2,
    "0"
  )}`;
}

function expandTwoDigitYear(yearNum: number): number {
  if (yearNum >= 100) return yearNum;
  return yearNum >= 70 ? 1900 + yearNum : 2000 + yearNum;
}

function extractHintYearMonth(hint?: unknown): { year?: number; month?: number } {
  const str = String(hint ?? "").trim();
  if (!str) return {};

  const ymDash = str.match(/\b(20\d{2}|19\d{2})[-/](\d{1,2})\b/);
  if (ymDash) {
    const year = Number(ymDash[1]);
    const month = Number(ymDash[2]);
    if (month >= 1 && month <= 12) return { year, month };
  }

  const ymCompact = str.match(/(?:^|[^0-9])(20\d{2}|19\d{2})(\d{2})(?:[^0-9]|$)/);
  if (ymCompact) {
    const year = Number(ymCompact[1]);
    const month = Number(ymCompact[2]);
    if (month >= 1 && month <= 12) return { year, month };
  }

  return {};
}

function serialToYmd(serial: number): string {
  if (!Number.isFinite(serial) || serial < 20000 || serial > 80000) return "";
  const wholeDays = Math.floor(serial);
  const utcMs = Math.round((wholeDays - 25569) * 86400 * 1000);
  const dt = new Date(utcMs);
  if (Number.isNaN(dt.getTime())) return "";
  return dt.toISOString().slice(0, 10);
}

/**
 * Parser nominal toleran terhadap format Google Sheets / Excel / input manual HP:
 * "Rp. 10.424.237", "Rp10.424.237", "Rp 10.424.237,-", "10.424.237,50",
 * "10,424,237.50", "10 424 237", "(Rp 500.000)", "-500.000", dsb.
 */
export function parseNominal(value: unknown): number {
  if (typeof value === "number") {
    return Number.isFinite(value) ? Math.round(value) : 0;
  }

  const rawStr = String(value ?? "")
    .replace(/[\u00A0\u200B-\u200D\u202F\uFEFF]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (!rawStr) return 0;

  // Hapus akhiran tanda rupiah Indonesia seperti ",-" atau ".-" atau "/-"
  const withoutTrailingDash = rawStr.replace(/[,./]\s*-\s*$/, "").trim();
  if (!withoutTrailingDash) return 0;

  const isParenthesesNegative = /^\(.*\)$/.test(withoutTrailingDash);
  const unwrapped = isParenthesesNegative
    ? withoutTrailingDash.slice(1, -1).trim()
    : withoutTrailingDash;

  const withoutCurrency = unwrapped.replace(/(?:rp\.?|idr|rupiah)/gi, "").trim();
  const isMinusNegative = /^[-−]/.test(withoutCurrency);
  const isNegative = isParenthesesNegative || isMinusNegative;

  const compactSci = withoutCurrency.replace(/\s+/g, "");
  if (/^[+-]?\d+(?:\.\d+)?e[+-]?\d+$/i.test(compactSci)) {
    const sci = Number(compactSci);
    if (Number.isFinite(sci)) {
      const rounded = Math.round(Math.abs(sci));
      if (rounded === 0) return 0;
      return isNegative ? -rounded : rounded;
    }
  }

  const digitsAndSeps = withoutCurrency
    .replace(/\s+/g, "")
    .replace(/[^0-9.,]/g, "")
    .replace(/^[.,]+|[.,]+$/g, "");

  if (!digitsAndSeps) return 0;

  let normalized = digitsAndSeps;
  const hasDot = digitsAndSeps.includes(".");
  const hasComma = digitsAndSeps.includes(",");

  if (hasDot && hasComma) {
    const lastDot = digitsAndSeps.lastIndexOf(".");
    const lastComma = digitsAndSeps.lastIndexOf(",");
    if (lastComma > lastDot) {
      // Format Indonesia/Eropa: 10.424.237,50
      normalized = digitsAndSeps.replace(/\./g, "").replace(",", ".");
    } else {
      // Format US/Excel: 10,424,237.50
      normalized = digitsAndSeps.replace(/,/g, "");
    }
  } else if (hasDot) {
    const dotCount = (digitsAndSeps.match(/\./g) || []).length;
    if (
      /^\d{1,3}(\.\d{3})+$/.test(digitsAndSeps) ||
      dotCount > 1 ||
      /^[1-9]\d*\.\d{3}$/.test(digitsAndSeps)
    ) {
      // Pemisah ribuan titik (mis. 10.424.237, 500.000, atau 1600.000)
      normalized = digitsAndSeps.replace(/\./g, "");
    } else {
      // Titik desimal tunggal non-ribuan (mis. 10000.00 atau 10000.5)
      normalized = digitsAndSeps;
    }
  } else if (hasComma) {
    const commaCount = (digitsAndSeps.match(/,/g) || []).length;
    if (
      /^\d{1,3}(,\d{3})+$/.test(digitsAndSeps) ||
      commaCount > 1 ||
      /^[1-9]\d*,\d{3}$/.test(digitsAndSeps)
    ) {
      // Pemisah ribuan koma (mis. 10,424,237)
      normalized = digitsAndSeps.replace(/,/g, "");
    } else {
      // Koma desimal tunggal (mis. 10000,50 atau 10000,00)
      normalized = digitsAndSeps.replace(",", ".");
    }
  }

  const parsed = Number(normalized);
  if (!Number.isFinite(parsed)) return 0;

  const rounded = Math.round(Math.abs(parsed));
  if (rounded === 0) return 0;
  return isNegative ? -rounded : rounded;
}

export interface NormalizeDateOptions {
  fallbackToday?: boolean;
  periodeHint?: unknown;
}

/**
 * Normalisasi tanggal bervariasi dari Google Sheets / Apps Script / HP / Excel ke YYYY-MM-DD.
 */
export function normalizeDateIso(
  rawDate: unknown,
  options: NormalizeDateOptions = {}
): string {
  const { fallbackToday = true, periodeHint } = options;

  if (typeof rawDate === "number" && Number.isFinite(rawDate)) {
    // Google Sheets / Excel serial date number (epoch 1899-12-30)
    const formatted = serialToYmd(rawDate);
    if (formatted) return formatted;
  }

  const trimmed = String(rawDate ?? "")
    .replace(/[\u00A0\u200B-\u200D\u202F\uFEFF]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (!trimmed || trimmed === "-") {
    return fallbackToday ? getJakartaDateIso() : "";
  }

  // Serial date dalam bentuk string angka
  if (/^\d{5}(?:\.\d+)?$/.test(trimmed)) {
    const formatted = serialToYmd(Number(trimmed));
    if (formatted) return formatted;
  }

  // ISO dengan timezone (mis. "2026-12-05T17:00:00.000Z" dari Apps Script)
  if (/^\d{4}-\d{2}-\d{2}T.*(?:Z|[+-]\d{2}:?\d{2})$/i.test(trimmed)) {
    const formatted = formatDateInJakarta(new Date(trimmed));
    if (formatted) return formatted;
  }

  // ISO YYYY-MM-DD (dengan atau tanpa jam lokal)
  const isoPrefix = trimmed.match(/^(\d{4})-(\d{1,2})-(\d{1,2})(?:[T\s,].*)?$/);
  if (isoPrefix) {
    const y = Number(isoPrefix[1]);
    const m = Number(isoPrefix[2]);
    const d = Number(isoPrefix[3]);
    if (isValidYmd(y, m, d)) return formatYmd(y, m, d);
  }

  // YYYY/MM/DD atau YYYY.MM.DD (opsional jam & AM/PM)
  const ymdSlash = trimmed.match(
    /^(\d{4})[/.](\d{1,2})[/.](\d{1,2})(?:(?:\s*,\s*|\s+)\d{1,2}:\d{2}(?::\d{2})?(?:\s*[AP]M)?)?$/i
  );
  if (ymdSlash) {
    const y = Number(ymdSlash[1]);
    const m = Number(ymdSlash[2]);
    const d = Number(ymdSlash[3]);
    if (isValidYmd(y, m, d)) return formatYmd(y, m, d);
  }

  // DD/MM/YYYY, MM/DD/YYYY, DD-MM-YYYY, DD.MM.YYYY (opsional spasi sekitar pemisah, jam & AM/PM, tahun 2 digit)
  const dmyMatch = trimmed.match(
    /^(\d{1,2})\s*([/.-])\s*(\d{1,2})\s*\2\s*(\d{2,4})(?:(?:\s*,\s*|\s+)\d{1,2}:\d{2}(?::\d{2})?(?:\s*[AP]M)?)?$/i
  );
  if (dmyMatch) {
    const first = Number(dmyMatch[1]);
    const sep = dmyMatch[2];
    const second = Number(dmyMatch[3]);
    const year = expandTwoDigitYear(Number(dmyMatch[4]));
    const hint = extractHintYearMonth(periodeHint);

    let day = first;
    let month = second;

    if (first > 12 && second <= 12) {
      day = first;
      month = second;
    } else if (second > 12 && first <= 12) {
      month = first;
      day = second;
    } else if (hint.month && hint.month !== first && hint.month === second) {
      day = first;
      month = second;
    } else if (hint.month && hint.month === first && hint.month !== second) {
      month = first;
      day = second;
    } else if (sep === "-" || sep === "." || sep === "/") {
      // Standar input manual Indonesia di HP / Excel: DD/MM/YYYY atau DD-MM-YYYY
      day = first;
      month = second;
    }

    if (isValidYmd(year, month, day)) {
      return formatYmd(year, month, day);
    }
  }

  // Format nama bulan Indonesia / Inggris: "5 Des 2026", "05 Desember 2026", "5-Des-2026"
  const namedDmy = trimmed.match(
    /^(\d{1,2})[\s/.-]+([a-zA-Z]+)[\s/,.-]+(\d{2,4})(?:(?:\s*,\s*|\s+)\d{1,2}:\d{2}(?::\d{2})?(?:\s*[AP]M)?)?$/i
  );
  if (namedDmy) {
    const day = Number(namedDmy[1]);
    const month = MONTH_NAME_MAP[namedDmy[2].toLowerCase()];
    const year = expandTwoDigitYear(Number(namedDmy[3]));
    if (month && isValidYmd(year, month, day)) {
      return formatYmd(year, month, day);
    }
  }

  // Format "Des 5, 2026" / "December 05 2026"
  const namedMdy = trimmed.match(
    /^([a-zA-Z]+)[\s/.-]+(\d{1,2})[\s,.-]+(\d{2,4})(?:(?:\s*,\s*|\s+)\d{1,2}:\d{2}(?::\d{2})?(?:\s*[AP]M)?)?$/i
  );
  if (namedMdy) {
    const month = MONTH_NAME_MAP[namedMdy[1].toLowerCase()];
    const day = Number(namedMdy[2]);
    const year = expandTwoDigitYear(Number(namedMdy[3]));
    if (month && isValidYmd(year, month, day)) {
      return formatYmd(year, month, day);
    }
  }

  if (!/^\d+(?:[.,]\d+)?$/.test(trimmed)) {
    const parsed = new Date(trimmed);
    if (!Number.isNaN(parsed.getTime())) {
      const formatted = formatDateInJakarta(parsed);
      if (formatted) return formatted;
    }
  }

  return fallbackToday ? getJakartaDateIso() : "";
}

export interface NormalizePeriodeOptions {
  fallbackToday?: boolean;
}

/**
 * Normalisasi periode ke format YYYY-MM dari string periode, nama bulan,
 * tanggal lengkap, maupun angka serial Google Sheets / Excel.
 */
export function normalizePeriode(
  rawPeriode: unknown,
  fallbackDate?: unknown,
  options: NormalizePeriodeOptions = {}
): string {
  const { fallbackToday = false } = options;

  if (typeof rawPeriode === "number" && Number.isFinite(rawPeriode)) {
    const fromSerial = serialToYmd(rawPeriode);
    if (fromSerial) return fromSerial.slice(0, 7);
  }

  const str = String(rawPeriode ?? "")
    .replace(/[\u00A0\u200B-\u200D\u202F\uFEFF]/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  if (str && str !== "-") {
    const ymMatch = str.match(/^(\d{4})[-/.](\d{1,2})$/);
    if (ymMatch) {
      const y = Number(ymMatch[1]);
      const m = Number(ymMatch[2]);
      if (y >= 1900 && y <= 2100 && m >= 1 && m <= 12) {
        return `${String(y).padStart(4, "0")}-${String(m).padStart(2, "0")}`;
      }
    }

    const myMatch = str.match(/^(\d{1,2})[-/.](\d{4})$/);
    if (myMatch) {
      const m = Number(myMatch[1]);
      const y = Number(myMatch[2]);
      if (y >= 1900 && y <= 2100 && m >= 1 && m <= 12) {
        return `${String(y).padStart(4, "0")}-${String(m).padStart(2, "0")}`;
      }
    }

    const compactMatch = str.match(/^(19\d{2}|20\d{2})(\d{2})$/);
    if (compactMatch) {
      const y = Number(compactMatch[1]);
      const m = Number(compactMatch[2]);
      if (m >= 1 && m <= 12) {
        return `${y}-${String(m).padStart(2, "0")}`;
      }
    }

    const namedMy = str.match(/^([a-zA-Z]+)[\s/.-]+(\d{2,4})$/);
    if (namedMy) {
      const m = MONTH_NAME_MAP[namedMy[1].toLowerCase()];
      const y = expandTwoDigitYear(Number(namedMy[2]));
      if (m && y >= 1900 && y <= 2100) {
        return `${String(y).padStart(4, "0")}-${String(m).padStart(2, "0")}`;
      }
    }

    const namedYm = str.match(/^(\d{4})[\s/.-]+([a-zA-Z]+)$/);
    if (namedYm) {
      const y = Number(namedYm[1]);
      const m = MONTH_NAME_MAP[namedYm[2].toLowerCase()];
      if (m && y >= 1900 && y <= 2100) {
        return `${String(y).padStart(4, "0")}-${String(m).padStart(2, "0")}`;
      }
    }

    const asDate = normalizeDateIso(str, { fallbackToday: false });
    if (/^\d{4}-\d{2}-\d{2}$/.test(asDate)) {
      return asDate.slice(0, 7);
    }
  }

  if (fallbackDate !== undefined && fallbackDate !== null && String(fallbackDate).trim() !== "") {
    const fromDate = normalizeDateIso(fallbackDate, { fallbackToday: false });
    if (/^\d{4}-\d{2}-\d{2}$/.test(fromDate)) {
      return fromDate.slice(0, 7);
    }
  }

  return fallbackToday ? getJakartaDateIso().slice(0, 7) : "";
}

export function derivePeriodeFromDate(rawDate: unknown, fallbackPeriode?: unknown): string {
  return normalizePeriode(fallbackPeriode, rawDate, { fallbackToday: true });
}

export function normalizeJenisKas(raw: unknown): JenisTransaksi {
  const val = String(raw ?? "").trim().toLowerCase();
  if (
    val.includes("keluar") ||
    val.includes("pengeluaran") ||
    val.includes("expense") ||
    val.includes("kredit") ||
    val.includes("credit") ||
    val === "out" ||
    val === "-"
  ) {
    return "Keluar";
  }
  return "Masuk";
}

export function normalizeKasStatusBuku(raw: unknown): BukuStatus {
  const val = String(raw ?? "").trim().toUpperCase();
  if (val === "CLOSED") return "CLOSED";
  if (val === "VOID") return "VOID";
  return "OPEN";
}

function pickField(raw: Record<string, unknown>, keys: string[]): unknown {
  for (const key of keys) {
    if (raw[key] !== undefined && raw[key] !== null && String(raw[key]).trim() !== "") {
      return raw[key];
    }
  }
  const lowerEntries = new Map<string, unknown>();
  for (const [k, v] of Object.entries(raw)) {
    const normKey = k.trim().toLowerCase().replace(/[\s-]+/g, "_");
    if (!lowerEntries.has(normKey)) {
      lowerEntries.set(normKey, v);
    }
  }
  for (const key of keys) {
    const val = lowerEntries.get(key.toLowerCase());
    if (val !== undefined && val !== null && String(val).trim() !== "") {
      return val;
    }
  }
  return undefined;
}

export function normalizeKasRecord<T extends Record<string, unknown>>(
  raw: T,
  rowIndexFallback?: number
): T & {
  id_transaksi: string;
  tanggal: string;
  keterangan: string;
  jenis: JenisTransaksi;
  kategori: string;
  nominal: number;
  pencatat: string;
  bukti_url: string;
  periode: string;
  status_buku: BukuStatus;
  catatan_audit: string;
  akun: string;
} {
  const rawId = String(pickField(raw, ["id_transaksi", "id", "id_kas"]) ?? "").trim();
  const id_transaksi = rawId || (rowIndexFallback ? `KAS-${rowIndexFallback}` : "");
  const rawPeriode = pickField(raw, ["periode", "bulan"]);
  const explicitPeriodeStr = String(rawPeriode ?? "").trim();
  const rawTanggal = pickField(raw, ["tanggal", "tgl", "date"]) ?? "";
  const tanggal = normalizeDateIso(rawTanggal, {
    fallbackToday: false,
    periodeHint: explicitPeriodeStr || id_transaksi,
  });
  const periode = normalizePeriode(rawPeriode, tanggal, { fallbackToday: false });
  const keterangan = String(
    pickField(raw, ["keterangan", "uraian", "deskripsi", "keterangan_uraian"]) ?? ""
  ).trim();
  const jenis = normalizeJenisKas(pickField(raw, ["jenis", "tipe", "type"]) ?? "");
  const kategori =
    String(pickField(raw, ["kategori", "pos_dana", "pos"]) ?? "").trim() ||
    "Operasional & Infak Umum";
  const nominal = Math.abs(
    parseNominal(pickField(raw, ["nominal", "jumlah", "amount", "nilai", "nominal_rp"]) ?? 0)
  );
  const pencatat = String(pickField(raw, ["pencatat", "petugas", "admin"]) ?? "").trim();
  const bukti_url = String(
    pickField(raw, ["bukti_url", "nota_url", "bukti", "nota"]) ?? ""
  ).trim();
  const status_buku = normalizeKasStatusBuku(
    pickField(raw, ["status_buku", "status"]) ?? "OPEN"
  );
  const catatan_audit = String(pickField(raw, ["catatan_audit", "audit"]) ?? "").trim();
  const akun = String(pickField(raw, ["akun", "akun_kas", "simpanan"]) ?? "").trim();

  return {
    ...raw,
    id_transaksi,
    tanggal,
    keterangan,
    jenis,
    kategori,
    nominal,
    pencatat,
    bukti_url,
    periode,
    status_buku,
    catatan_audit,
    akun,
  };
}
