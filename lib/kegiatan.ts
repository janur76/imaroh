import { buildPhotoCandidates, normalizeDriveImageUrl } from "@/lib/syiar";

export type BeritaItem = {
  id: string;
  judul: string;
  status: string;
  ringkasan: string;
  foto_url: string | null;
  petugas: string | null;
  tampil_publik: boolean;
  tanggal_update: string;
};

export const KEGIATAN_STATUS_OPTIONS = [
  "Sedang Berjalan",
  "Tahap Penyelesaian",
  "Selesai",
] as const;

export type KegiatanStatus = (typeof KEGIATAN_STATUS_OPTIONS)[number];

const KEGIATAN_STATUS_SET = new Set<string>(KEGIATAN_STATUS_OPTIONS);

export const KEGIATAN_LIMITS = {
  judulMin: 3,
  judulMax: 160,
  ringkasanMin: 5,
  ringkasanMax: 2000,
  petugasMax: 80,
  maxFotos: 10,
  maxUploadBatch: 5,
  maxRawUploadBytes: 15 * 1024 * 1024, // 15 MB sebelum kompresi browser
  maxServerUploadBytes: 5 * 1024 * 1024, // 5 MB saat diterima endpoint upload
  uploadTimeoutMs: 20_000,
} as const;

export function isAllowedUploadImageMime(mimeType: string): boolean {
  const normalized = String(mimeType || "").trim().toLowerCase();
  return normalized.startsWith("image/") && normalized !== "image/svg+xml";
}

export function isValidHttpUrl(rawUrl: string): boolean {
  const trimmed = String(rawUrl || "").trim();
  if (!trimmed) return false;
  try {
    const parsed = new URL(trimmed);
    return (
      (parsed.protocol === "http:" || parsed.protocol === "https:") &&
      Boolean(parsed.hostname)
    );
  } catch {
    return false;
  }
}

export function isValidIsoDate(rawDate: string): boolean {
  const trimmed = String(rawDate || "").trim();
  const match = trimmed.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return false;

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (year < 2000 || year > 2100 || month < 1 || month > 12 || day < 1 || day > 31) {
    return false;
  }

  const parsed = new Date(Date.UTC(year, month - 1, day));
  return (
    parsed.getUTCFullYear() === year &&
    parsed.getUTCMonth() + 1 === month &&
    parsed.getUTCDate() === day
  );
}

export function isAllowedKegiatanStatus(rawStatus: unknown): rawStatus is KegiatanStatus {
  const trimmed = String(rawStatus || "").trim();
  return KEGIATAN_STATUS_SET.has(trimmed);
}

export function normalizeMultiFotoInput(rawInput: string): string {
  const parts = String(rawInput || "")
    .split(/[\n,]+/)
    .map((item) => item.trim())
    .filter(Boolean)
    .map(normalizeDriveImageUrl);

  return Array.from(new Set(parts)).join("\n");
}

export function parseAndValidateFotoUrls(
  rawInput: unknown
): { ok: true; urls: string[]; formatted: string | null } | { ok: false; error: string } {
  if (rawInput === null || rawInput === undefined) {
    return { ok: true, urls: [], formatted: null };
  }

  const normalizedList = String(rawInput)
    .split(/[\n,]+/)
    .map((item) => item.trim())
    .filter(Boolean)
    .map(normalizeDriveImageUrl);

  const uniqueUrls = Array.from(new Set(normalizedList));
  if (uniqueUrls.length > KEGIATAN_LIMITS.maxFotos) {
    return {
      ok: false,
      error: `Maksimal ${KEGIATAN_LIMITS.maxFotos} foto per kabar kegiatan.`,
    };
  }

  const invalidUrl = uniqueUrls.find((url) => !isValidHttpUrl(url));
  if (invalidUrl) {
    return {
      ok: false,
      error: `URL foto tidak valid (wajib diawali http:// atau https://): ${invalidUrl}`,
    };
  }

  return {
    ok: true,
    urls: uniqueUrls,
    formatted: uniqueUrls.length > 0 ? uniqueUrls.join("\n") : null,
  };
}

export function parsePhotoGroups(fotoUrl: string | null): string[][] {
  if (!fotoUrl) return [];
  return fotoUrl
    .split(/[\n,]+/)
    .map((entry) => buildPhotoCandidates(entry))
    .filter((candidates) => candidates.length > 0);
}

export interface ValidatedKegiatanPayload {
  judul: string;
  status: KegiatanStatus;
  tanggal_update: string;
  petugas: string;
  foto_url: string | null;
  ringkasan: string;
  tampil_publik: boolean;
}

export function validateKegiatanPayload(
  input: Record<string, unknown>
): { ok: true; data: ValidatedKegiatanPayload } | { ok: false; error: string } {
  const judul = String(input.judul ?? "").trim();
  if (!judul) {
    return { ok: false, error: "Judul kegiatan wajib diisi." };
  }
  if (judul.length < KEGIATAN_LIMITS.judulMin) {
    return {
      ok: false,
      error: `Judul kegiatan minimal ${KEGIATAN_LIMITS.judulMin} karakter.`,
    };
  }
  if (judul.length > KEGIATAN_LIMITS.judulMax) {
    return {
      ok: false,
      error: `Judul kegiatan maksimal ${KEGIATAN_LIMITS.judulMax} karakter.`,
    };
  }

  const rawStatus = String(input.status ?? "").trim();
  if (!isAllowedKegiatanStatus(rawStatus)) {
    return {
      ok: false,
      error: `Status kegiatan tidak valid. Pilih salah satu: ${KEGIATAN_STATUS_OPTIONS.join(", ")}.`,
    };
  }

  const tanggalUpdate = String(input.tanggal_update ?? "").trim();
  if (!isValidIsoDate(tanggalUpdate)) {
    return {
      ok: false,
      error: "Tanggal update wajib diisi dengan format valid YYYY-MM-DD.",
    };
  }

  const petugas = String(input.petugas ?? "").trim() || "Takmir Masjid";
  if (petugas.length > KEGIATAN_LIMITS.petugasMax) {
    return {
      ok: false,
      error: `Nama petugas maksimal ${KEGIATAN_LIMITS.petugasMax} karakter.`,
    };
  }

  const fotoResult = parseAndValidateFotoUrls(input.foto_url);
  if (!fotoResult.ok) {
    return { ok: false, error: fotoResult.error };
  }

  const ringkasan = String(input.ringkasan ?? "").trim();
  if (!ringkasan) {
    return { ok: false, error: "Ringkasan kegiatan wajib diisi." };
  }
  if (ringkasan.length < KEGIATAN_LIMITS.ringkasanMin) {
    return {
      ok: false,
      error: `Ringkasan kegiatan minimal ${KEGIATAN_LIMITS.ringkasanMin} karakter.`,
    };
  }
  if (ringkasan.length > KEGIATAN_LIMITS.ringkasanMax) {
    return {
      ok: false,
      error: `Ringkasan kegiatan maksimal ${KEGIATAN_LIMITS.ringkasanMax} karakter.`,
    };
  }

  const tampilPublik =
    typeof input.tampil_publik === "boolean" ? input.tampil_publik : true;

  return {
    ok: true,
    data: {
      judul,
      status: rawStatus,
      tanggal_update: tanggalUpdate,
      petugas,
      foto_url: fotoResult.formatted,
      ringkasan,
      tampil_publik: tampilPublik,
    },
  };
}
