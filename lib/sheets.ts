import crypto from "crypto";
import {
  derivePeriodeFromDate as derivePeriodeFromDateShared,
  getJakartaDateIso,
  normalizeDateIso as normalizeDateIsoShared,
  normalizeJenisKas,
  normalizeKasStatusBuku,
  normalizePeriode as normalizePeriodeShared,
  parseNominal as parseNominalShared,
} from "@/lib/kas-parser";

export type BukuStatus = "OPEN" | "CLOSED" | "VOID";
export type JenisTransaksi = "Masuk" | "Keluar";
export type AkunKas = "Tunai / Brankas" | "Bank / QRIS" | string;

export interface KasTransaction {
  rowIndex: number;
  id_transaksi: string;
  tanggal: string;
  keterangan: string;
  jenis: JenisTransaksi | string;
  kategori: string;
  nominal: number;
  pencatat: string;
  bukti_url: string;
  periode: string;
  status_buku: BukuStatus;
  catatan_audit: string;
  akun: AkunKas;
}

export interface TutupBukuPeriode {
  rowIndex: number;
  periode: string;
  status: "OPEN" | "CLOSED";
  saldo_awal: number;
  total_masuk: number;
  total_keluar: number;
  saldo_akhir: number;
  ditutup_oleh: string;
  tgl_tutup: string;
  catatan_dkm: string;
}

export interface CreateKasInput {
  id_transaksi?: string;
  tanggal: string;
  keterangan: string;
  jenis: JenisTransaksi;
  kategori: string;
  nominal: number | string;
  pencatat: string;
  bukti_url?: string;
  periode?: string;
  catatan_audit?: string;
  akun?: AkunKas;
  allowRollForwardIfClosed?: boolean;
}

export interface TutupBukuActionInput {
  action: "CLOSE_PERIOD" | "REOPEN_PERIOD";
  periode: string;
  actor: string;
  catatan_dkm?: string;
}

const SHEETS_API_BASE = "https://sheets.googleapis.com/v4/spreadsheets";
const TOKEN_ENDPOINT = "https://oauth2.googleapis.com/token";
const SHEETS_SCOPE = "https://www.googleapis.com/auth/spreadsheets";

function getSpreadsheetId(): string {
  const id = (process.env.GOOGLE_SHEETS_SPREADSHEET_ID || "").trim();
  if (!id) {
    throw new Error("GOOGLE_SHEETS_SPREADSHEET_ID belum dikonfigurasi.");
  }
  return id;
}

function getServiceAccountCredentials(): {
  clientEmail: string;
  privateKey: string;
} {
  const clientEmail = (process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL || "").trim();
  const rawKey = process.env.GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY || "";
  const privateKey = rawKey.replace(/\\n/g, "\n").trim();

  if (!clientEmail || !privateKey) {
    throw new Error(
      "GOOGLE_SERVICE_ACCOUNT_EMAIL atau GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY belum dikonfigurasi."
    );
  }

  return { clientEmail, privateKey };
}

function base64UrlEncode(input: Buffer | string): string {
  return Buffer.from(input)
    .toString("base64")
    .replace(/=/g, "")
    .replace(/\+/g, "-")
    .replace(/\//g, "_");
}

async function getGoogleAccessToken(): Promise<string> {
  const { clientEmail, privateKey } = getServiceAccountCredentials();
  const now = Math.floor(Date.now() / 1000);

  const header = { alg: "RS256", typ: "JWT" };
  const claimSet = {
    iss: clientEmail,
    scope: SHEETS_SCOPE,
    aud: TOKEN_ENDPOINT,
    exp: now + 3600,
    iat: now,
  };

  const unsignedJwt = `${base64UrlEncode(JSON.stringify(header))}.${base64UrlEncode(
    JSON.stringify(claimSet)
  )}`;

  const signer = crypto.createSign("RSA-SHA256");
  signer.update(unsignedJwt);
  signer.end();
  const signature = signer.sign(privateKey);
  const assertion = `${unsignedJwt}.${base64UrlEncode(signature)}`;

  const params = new URLSearchParams({
    grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
    assertion,
  });

  const res = await fetch(TOKEN_ENDPOINT, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: params.toString(),
    cache: "no-store",
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Gagal memperoleh Google OAuth token: ${errText}`);
  }

  const data = (await res.json()) as { access_token?: string };
  if (!data.access_token) {
    throw new Error("Response Google OAuth tidak menyertakan access_token.");
  }

  return data.access_token;
}

async function sheetsRequest<T>(
  path: string,
  init?: RequestInit
): Promise<T> {
  const token = await getGoogleAccessToken();
  const spreadsheetId = getSpreadsheetId();
  const url = `${SHEETS_API_BASE}/${encodeURIComponent(spreadsheetId)}${path}`;

  const res = await fetch(url, {
    ...init,
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
      ...(init?.headers || {}),
    },
    cache: "no-store",
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Google Sheets API error (${res.status}): ${errText}`);
  }

  return (await res.json()) as T;
}

export function parseNominal(value: unknown): number {
  return parseNominalShared(value);
}

export function normalizeDateIso(rawDate: unknown, periodeHint?: string): string {
  return normalizeDateIsoShared(rawDate, { fallbackToday: true, periodeHint });
}

export function normalizePeriode(rawPeriode: unknown, fallbackDate?: unknown): string {
  return normalizePeriodeShared(rawPeriode, fallbackDate, { fallbackToday: false });
}

export function derivePeriodeFromDate(dateIso: string): string {
  return derivePeriodeFromDateShared(dateIso);
}

export function getNextPeriode(periode: string): string {
  const normalized = normalizePeriodeShared(periode, undefined, { fallbackToday: false });
  const match = normalized.match(/^(\d{4})-(\d{2})$/);
  if (!match) {
    const now = new Date();
    const nextMonth = new Date(now.getFullYear(), now.getMonth() + 1, 1);
    return `${nextMonth.getFullYear()}-${String(nextMonth.getMonth() + 1).padStart(2, "0")}`;
  }

  const year = Number(match[1]);
  const month = Number(match[2]);
  const next = new Date(year, month, 1);
  return `${next.getFullYear()}-${String(next.getMonth() + 1).padStart(2, "0")}`;
}

function normalizeBukuStatus(raw: unknown): "OPEN" | "CLOSED" {
  const status = normalizeKasStatusBuku(raw);
  return status === "CLOSED" ? "CLOSED" : "OPEN";
}

function normalizeJenis(raw: unknown): JenisTransaksi {
  return normalizeJenisKas(raw);
}

export function normalizeAkunKas(raw: unknown, keteranganHint = ""): AkunKas {
  const val = String(raw ?? "").trim().toLowerCase();
  if (val.includes("bank") || val.includes("qris") || val.includes("transfer") || val.includes("rekening")) {
    return "Bank / QRIS";
  }
  if (val.includes("tunai") || val.includes("brankas") || val.includes("cash")) {
    return "Tunai / Brankas";
  }

  const hint = String(keteranganHint || "").trim().toLowerCase();
  if (hint.includes("[qris]") || /\bqris\b/.test(hint)) {
    return "Bank / QRIS";
  }
  return "Tunai / Brankas";
}

export function isVoidedSheetTx(tx: { status_buku?: unknown; keterangan?: unknown }): boolean {
  const status = String(tx.status_buku ?? "").trim().toUpperCase();
  const ket = String(tx.keterangan ?? "").trim().toUpperCase();
  return status === "VOID" || ket.startsWith("[VOID]");
}

export async function getKasTransactions(): Promise<KasTransaction[]> {
  const res = await sheetsRequest<{ values?: Array<Array<string | number | boolean | null>> }>(
    `/values/${encodeURIComponent("Kas!A2:L")}?valueRenderOption=UNFORMATTED_VALUE`
  );
  const rows = res.values || [];
  const items: KasTransaction[] = [];

  rows.forEach((row, idx) => {
    const rowIndex = idx + 2;
    const id_transaksi = String(row[0] ?? "").trim();
    const rawPeriode = row[8];
    const preNormalizedPeriode = normalizePeriodeShared(rawPeriode, undefined, {
      fallbackToday: false,
    });
    const rawTanggal = row[1] ?? "";
    const hasRawTanggal = String(rawTanggal).trim() !== "";
    const tanggal = hasRawTanggal
      ? normalizeDateIsoShared(rawTanggal, {
          fallbackToday: false,
          periodeHint: preNormalizedPeriode || id_transaksi,
        })
      : "";
    const keterangan = String(row[2] ?? "").trim();
    const rawJenis = String(row[3] ?? "").trim();
    const jenis = rawJenis ? normalizeJenisKas(rawJenis) : "Masuk";
    const kategori = String(row[4] ?? "").trim() || "Operasional & Infak Umum";
    const nominal = Math.abs(parseNominal(row[5]));
    const pencatat = String(row[6] ?? "").trim();
    const bukti_url = String(row[7] ?? "").trim();
    const periode =
      preNormalizedPeriode || (tanggal ? derivePeriodeFromDateShared(tanggal) : "");
    const status_buku = normalizeKasStatusBuku(row[9]);
    const catatan_audit = String(row[10] ?? "").trim();
    const akun = normalizeAkunKas(row[11], keterangan);

    if (!id_transaksi && !tanggal && !keterangan && nominal === 0) return;

    items.push({
      rowIndex,
      id_transaksi: id_transaksi || `KAS-${rowIndex}`,
      tanggal: tanggal || getJakartaDateIso(),
      keterangan,
      jenis,
      kategori,
      nominal,
      pencatat,
      bukti_url,
      periode: periode || getJakartaDateIso().slice(0, 7),
      status_buku,
      catatan_audit,
      akun,
    });
  });

  return items;
}

export async function getTutupBukuPeriodes(): Promise<TutupBukuPeriode[]> {
  const res = await sheetsRequest<{ values?: Array<Array<string | number | boolean | null>> }>(
    `/values/${encodeURIComponent("Tutup_Buku!A2:I")}?valueRenderOption=UNFORMATTED_VALUE`
  );
  const rows = res.values || [];
  const periodes: TutupBukuPeriode[] = [];

  rows.forEach((row, idx) => {
    const rowIndex = idx + 2;
    const rawPeriode = String(row[0] ?? "").trim();
    if (!rawPeriode) return;
    const periode =
      normalizePeriodeShared(row[0], undefined, { fallbackToday: false }) || rawPeriode;
    const rawTglTutup = row[7];
    const tgl_tutup =
      rawTglTutup !== undefined && rawTglTutup !== null && String(rawTglTutup).trim() !== ""
        ? normalizeDateIsoShared(rawTglTutup, { fallbackToday: false })
        : "";

    periodes.push({
      rowIndex,
      periode,
      status: normalizeBukuStatus(row[1]),
      saldo_awal: parseNominal(row[2]),
      total_masuk: parseNominal(row[3]),
      total_keluar: parseNominal(row[4]),
      saldo_akhir: parseNominal(row[5]),
      ditutup_oleh: String(row[6] ?? "").trim(),
      tgl_tutup,
      catatan_dkm: String(row[8] ?? "").trim(),
    });
  });

  return periodes;
}

export async function ensurePeriodeRow(
  periode: string,
  defaultSaldoAwal = 0
): Promise<TutupBukuPeriode> {
  const normalizedPeriode = normalizePeriodeShared(periode, undefined, { fallbackToday: true });
  const list = await getTutupBukuPeriodes();
  const existing = list.find((p) => p.periode === normalizedPeriode);
  if (existing) return existing;

  const sorted = [...list].sort((a, b) => a.periode.localeCompare(b.periode));
  const prev = sorted
    .slice()
    .reverse()
    .find((p) => p.periode < normalizedPeriode);

  const saldoAwal = prev ? prev.saldo_akhir : defaultSaldoAwal;
  const newRow = [
    normalizedPeriode,
    "OPEN",
    saldoAwal,
    0,
    0,
    saldoAwal,
    "",
    "",
    "Dibuat otomatis oleh sistem Imaroh",
  ];

  await sheetsRequest(
    `/values/${encodeURIComponent("Tutup_Buku!A:I")}:append?valueInputOption=RAW`,
    {
      method: "POST",
      body: JSON.stringify({ values: [newRow] }),
    }
  );

  const updated = await getTutupBukuPeriodes();
  const created = updated.find((p) => p.periode === normalizedPeriode);
  if (!created) {
    throw new Error(`Gagal membuat baris periode Tutup_Buku untuk ${normalizedPeriode}.`);
  }
  return created;
}

export async function recalculatePeriodeSummary(periode: string): Promise<TutupBukuPeriode> {
  const normalizedPeriode = normalizePeriodeShared(periode, undefined, { fallbackToday: true });
  const [transactions, periodRow] = await Promise.all([
    getKasTransactions(),
    ensurePeriodeRow(normalizedPeriode),
  ]);

  const matchingTx = transactions.filter((tx) => tx.periode === normalizedPeriode);
  let totalMasuk = 0;
  let totalKeluar = 0;

  for (const tx of matchingTx) {
    if (isVoidedSheetTx(tx)) continue;
    const jenisNorm = normalizeJenis(tx.jenis);
    const absNominal = Math.abs(parseNominal(tx.nominal));
    if (jenisNorm === "Masuk") {
      totalMasuk += absNominal;
    } else {
      totalKeluar += absNominal;
    }
  }

  const saldoAkhir = periodRow.saldo_awal + totalMasuk - totalKeluar;
  const targetRange = `Tutup_Buku!C${periodRow.rowIndex}:F${periodRow.rowIndex}`;

  await sheetsRequest(
    `/values/${encodeURIComponent(targetRange)}?valueInputOption=RAW`,
    {
      method: "PUT",
      body: JSON.stringify({
        values: [[periodRow.saldo_awal, totalMasuk, totalKeluar, saldoAkhir]],
      }),
    }
  );

  return {
    ...periodRow,
    total_masuk: totalMasuk,
    total_keluar: totalKeluar,
    saldo_akhir: saldoAkhir,
  };
}

export async function createKasTransaction(input: CreateKasInput): Promise<{
  transaction: KasTransaction;
  rolledForward: boolean;
  targetPeriode: string;
}> {
  const tanggalIso = normalizeDateIso(input.tanggal);
  const normalizedInputPeriode = input.periode
    ? normalizePeriodeShared(input.periode, tanggalIso, { fallbackToday: false })
    : "";
  const requestedPeriode = /^\d{4}-\d{2}$/.test(normalizedInputPeriode)
    ? normalizedInputPeriode
    : derivePeriodeFromDate(tanggalIso);
  const jenis = normalizeJenis(input.jenis);
  const nominal = Math.abs(parseNominal(input.nominal));
  const akun = normalizeAkunKas(input.akun, input.keterangan);

  if (!input.keterangan || !input.keterangan.trim()) {
    throw new Error("Keterangan transaksi wajib diisi.");
  }
  if (nominal <= 0) {
    throw new Error("Nominal transaksi harus lebih dari 0.");
  }

  const targetPeriodeRecord = await ensurePeriodeRow(requestedPeriode);
  let targetPeriode = requestedPeriode;
  let rolledForward = false;
  let catatanAudit = String(input.catatan_audit || "").trim();

  if (targetPeriodeRecord.status === "CLOSED") {
    if (!input.allowRollForwardIfClosed) {
      const err = new Error(
        `Periode buku ${requestedPeriode} sudah berstatus CLOSED (Tutup Buku). Transaksi tidak dapat dimasukkan langsung ke periode yang sudah ditutup.`
      ) as Error & { code?: string; periode?: string };
      err.code = "PERIOD_CLOSED";
      err.periode = requestedPeriode;
      throw err;
    }

    const allPeriodes = await getTutupBukuPeriodes();
    const openPeriode =
      allPeriodes.find((p) => p.status === "OPEN" && p.periode > requestedPeriode) ||
      allPeriodes.find((p) => p.status === "OPEN");

    targetPeriode = openPeriode
      ? openPeriode.periode
      : getNextPeriode(requestedPeriode);
    await ensurePeriodeRow(targetPeriode);
    rolledForward = true;

    const notePrefix = `Susulan transaksi tgl ${tanggalIso} (periode ${requestedPeriode} sudah CLOSED)`;
    catatanAudit = catatanAudit ? `${notePrefix} — ${catatanAudit}` : notePrefix;
  }

  const allTransactions = await getKasTransactions();
  const existingIds = new Set(
    allTransactions
      .map((tx) => String(tx.id_transaksi || "").trim().toUpperCase())
      .filter(Boolean)
  );
  const requestedId = String(input.id_transaksi || "").trim();
  if (requestedId && existingIds.has(requestedId.toUpperCase())) {
    throw new Error(`ID transaksi ${requestedId} sudah ada. Gunakan ID baru.`);
  }

  const prefix = jenis === "Keluar" ? "OUT-" : "IN-";
  const ym = targetPeriode.replace("-", "");
  const basePrefix = `${prefix}${ym}-`;
  let maxSeq = allTransactions.length;
  for (const tx of allTransactions) {
    const txId = String(tx.id_transaksi || "").trim().toUpperCase();
    if (txId.startsWith(basePrefix)) {
      const seqPart = Number(txId.slice(basePrefix.length));
      if (Number.isInteger(seqPart) && seqPart > maxSeq) {
        maxSeq = seqPart;
      }
    }
  }

  let nextNumber = maxSeq + 1;
  let id_transaksi = requestedId || `${basePrefix}${String(nextNumber).padStart(3, "0")}`;
  while (!requestedId && existingIds.has(id_transaksi.toUpperCase())) {
    nextNumber += 1;
    id_transaksi = `${basePrefix}${String(nextNumber).padStart(3, "0")}`;
  }

  const rowValues = [
    id_transaksi,
    tanggalIso,
    input.keterangan.trim(),
    jenis,
    String(input.kategori || "Operasional & Infak Umum").trim(),
    nominal,
    String(input.pencatat || "Admin DKM").trim(),
    String(input.bukti_url || "").trim(),
    targetPeriode,
    "OPEN",
    catatanAudit,
    akun,
  ];

  const lastOccupiedRow = allTransactions.reduce(
    (max, tx) => Math.max(max, tx.rowIndex),
    1
  );
  const appendRange = `Kas!A${lastOccupiedRow}:L${lastOccupiedRow}`;

  await sheetsRequest(
    `/values/${encodeURIComponent(appendRange)}:append?valueInputOption=RAW&insertDataOption=INSERT_ROWS`,
    {
      method: "POST",
      body: JSON.stringify({ values: [rowValues] }),
    }
  );

  await recalculatePeriodeSummary(targetPeriode);

  const refreshed = await getKasTransactions();
  const created =
    refreshed.find((item) => item.id_transaksi === id_transaksi) ||
    refreshed[refreshed.length - 1];

  return {
    transaction: created,
    rolledForward,
    targetPeriode,
  };
}

export async function updateKasTransaction(input: {
  id_transaksi: string;
  tanggal: string;
  keterangan: string;
  jenis: JenisTransaksi | string;
  kategori: string;
  nominal: number | string;
  pencatat: string;
  bukti_url?: string;
  hapus_bukti?: boolean;
  periode?: string;
  akun?: AkunKas;
}): Promise<KasTransaction> {
  const idTarget = String(input.id_transaksi || "").trim();
  if (!idTarget) {
    throw new Error("ID transaksi wajib disertakan untuk mengubah data.");
  }

  const transactions = await getKasTransactions();
  const existing = transactions.find((tx) => tx.id_transaksi === idTarget);
  if (!existing) {
    throw new Error(`Transaksi dengan ID ${idTarget} tidak ditemukan.`);
  }
  if (existing.status_buku === "CLOSED") {
    throw new Error(`Transaksi ${idTarget} berada pada periode CLOSED dan terkunci.`);
  }
  if (isVoidedSheetTx(existing)) {
    throw new Error(`Transaksi ${idTarget} sudah berstatus VOID dan tidak dapat diubah.`);
  }

  const tanggalIso = normalizeDateIso(
    input.tanggal || existing.tanggal,
    existing.periode || existing.id_transaksi
  );
  const explicitPeriode = input.periode
    ? normalizePeriodeShared(input.periode, tanggalIso, { fallbackToday: false })
    : "";
  const newPeriode = /^\d{4}-\d{2}$/.test(explicitPeriode)
    ? explicitPeriode
    : tanggalIso !== existing.tanggal
    ? derivePeriodeFromDate(tanggalIso)
    : normalizePeriodeShared(existing.periode, tanggalIso, { fallbackToday: true });

  if (newPeriode !== existing.periode) {
    const targetPeriodeRecord = await ensurePeriodeRow(newPeriode);
    if (targetPeriodeRecord.status === "CLOSED") {
      const err = new Error(
        `Periode buku ${newPeriode} sudah berstatus CLOSED (Tutup Buku). Transaksi tidak dapat dipindahkan ke periode yang sudah ditutup.`
      ) as Error & { code?: string; periode?: string };
      err.code = "PERIOD_CLOSED";
      err.periode = newPeriode;
      throw err;
    }
  }

  const jenis = normalizeJenis(input.jenis);
  const nominal = Math.abs(parseNominal(input.nominal));
  const akun = normalizeAkunKas(input.akun || existing.akun, input.keterangan || existing.keterangan);

  if (!input.keterangan || !input.keterangan.trim()) {
    throw new Error("Keterangan transaksi wajib diisi.");
  }
  if (nominal <= 0) {
    throw new Error("Nominal transaksi harus lebih dari 0.");
  }

  const buktiFinal = input.hapus_bukti
    ? ""
    : input.bukti_url !== undefined
    ? String(input.bukti_url).trim()
    : existing.bukti_url;

  const updatedRow = [
    existing.id_transaksi,
    tanggalIso,
    input.keterangan.trim(),
    jenis,
    String(input.kategori || existing.kategori || "Operasional & Infak Umum").trim(),
    nominal,
    String(input.pencatat || existing.pencatat || "Admin DKM").trim(),
    buktiFinal,
    newPeriode,
    existing.status_buku,
    existing.catatan_audit,
    akun,
  ];

  await sheetsRequest(
    `/values/${encodeURIComponent(`Kas!A${existing.rowIndex}:L${existing.rowIndex}`)}?valueInputOption=RAW`,
    {
      method: "PUT",
      body: JSON.stringify({ values: [updatedRow] }),
    }
  );

  await recalculatePeriodeSummary(existing.periode);
  if (newPeriode !== existing.periode) {
    await recalculatePeriodeSummary(newPeriode);
  }

  const refreshed = await getKasTransactions();
  return refreshed.find((tx) => tx.id_transaksi === idTarget) || existing;
}

export async function executeTutupBukuAction(
  payload: TutupBukuActionInput
): Promise<{
  closedOrUpdatedPeriode: TutupBukuPeriode;
  nextPeriode?: TutupBukuPeriode;
}> {
  const periode =
    normalizePeriodeShared(payload.periode, undefined, { fallbackToday: false }) ||
    String(payload.periode || "").trim();
  const actor = String(payload.actor || "").trim();

  if (!/^\d{4}-\d{2}$/.test(periode)) {
    throw new Error("Format periode harus YYYY-MM, contoh: 2026-12.");
  }
  if (!actor) {
    throw new Error("Nama pengurus / penutup buku (actor) wajib diisi.");
  }

  const currentSummary = await recalculatePeriodeSummary(periode);

  if (payload.action === "CLOSE_PERIOD") {
    if (currentSummary.status === "CLOSED") {
      throw new Error(`Periode ${periode} sudah berstatus CLOSED.`);
    }

    const tglTutup = getJakartaDateIso();
    const catatan =
      String(payload.catatan_dkm || "").trim() ||
      `Tutup buku periode ${periode} disahkan oleh ${actor}`;

    await sheetsRequest(
      `/values/${encodeURIComponent(`Tutup_Buku!B${currentSummary.rowIndex}:I${currentSummary.rowIndex}`)}?valueInputOption=RAW`,
      {
        method: "PUT",
        body: JSON.stringify({
          values: [
            [
              "CLOSED",
              currentSummary.saldo_awal,
              currentSummary.total_masuk,
              currentSummary.total_keluar,
              currentSummary.saldo_akhir,
              actor,
              tglTutup,
              catatan,
            ],
          ],
        }),
      }
    );

    const transactions = await getKasTransactions();
    const updates: Array<{ range: string; values: string[][] }> = [];
    transactions.forEach((tx) => {
      if (tx.periode === periode && !isVoidedSheetTx(tx)) {
        updates.push({
          range: `Kas!J${tx.rowIndex}`,
          values: [["CLOSED"]],
        });
      }
    });

    if (updates.length > 0) {
      await sheetsRequest("/values:batchUpdate", {
        method: "POST",
        body: JSON.stringify({
          valueInputOption: "RAW",
          data: updates,
        }),
      });
    }

    const nextPeriodeCode = getNextPeriode(periode);
    const nextRow = await ensurePeriodeRow(nextPeriodeCode, currentSummary.saldo_akhir);
    await sheetsRequest(
      `/values/${encodeURIComponent(`Tutup_Buku!B${nextRow.rowIndex}:C${nextRow.rowIndex}`)}?valueInputOption=RAW`,
      {
        method: "PUT",
        body: JSON.stringify({
          values: [["OPEN", currentSummary.saldo_akhir]],
        }),
      }
    );

    const updatedNext = await recalculatePeriodeSummary(nextPeriodeCode);
    const refreshedPeriodes = await getTutupBukuPeriodes();
    const closedPeriode =
      refreshedPeriodes.find((p) => p.periode === periode) || {
        ...currentSummary,
        status: "CLOSED" as const,
        ditutup_oleh: actor,
        tgl_tutup: tglTutup,
        catatan_dkm: catatan,
      };

    return {
      closedOrUpdatedPeriode: closedPeriode,
      nextPeriode: updatedNext,
    };
  }

  if (currentSummary.status === "OPEN") {
    throw new Error(`Periode ${periode} sudah berstatus OPEN.`);
  }

  const catatanReopen =
    String(payload.catatan_dkm || "").trim() ||
    `Periode ${periode} dibuka kembali oleh ${actor}`;

  await sheetsRequest(
    `/values/${encodeURIComponent(`Tutup_Buku!B${currentSummary.rowIndex}:I${currentSummary.rowIndex}`)}?valueInputOption=RAW`,
    {
      method: "PUT",
      body: JSON.stringify({
        values: [
          [
            "OPEN",
            currentSummary.saldo_awal,
            currentSummary.total_masuk,
            currentSummary.total_keluar,
            currentSummary.saldo_akhir,
            actor,
            "",
            catatanReopen,
          ],
        ],
      }),
    }
  );

  const transactions = await getKasTransactions();
  const reopenUpdates: Array<{ range: string; values: string[][] }> = [];
  transactions.forEach((tx) => {
    if (tx.periode === periode && !isVoidedSheetTx(tx)) {
      reopenUpdates.push({
        range: `Kas!J${tx.rowIndex}`,
        values: [["OPEN"]],
      });
    }
  });

  if (reopenUpdates.length > 0) {
    await sheetsRequest("/values:batchUpdate", {
      method: "POST",
      body: JSON.stringify({
        valueInputOption: "RAW",
        data: reopenUpdates,
      }),
    });
  }

  const refreshedPeriodes = await getTutupBukuPeriodes();
  const reopenedPeriode =
    refreshedPeriodes.find((p) => p.periode === periode) || {
      ...currentSummary,
      status: "OPEN" as const,
      ditutup_oleh: actor,
      tgl_tutup: "",
      catatan_dkm: catatanReopen,
    };

  return {
    closedOrUpdatedPeriode: reopenedPeriode,
  };
}

export async function voidKasTransactionRow(
  rowIndex: number,
  rowValues: unknown[],
  periode?: string
): Promise<void> {
  const targetRange = `Kas!A${rowIndex}:L${rowIndex}`;
  await sheetsRequest(
    `/values/${encodeURIComponent(targetRange)}?valueInputOption=RAW`,
    {
      method: "PUT",
      body: JSON.stringify({ values: [rowValues] }),
    }
  );

  if (periode) {
    const normalizedPeriode = normalizePeriodeShared(periode, undefined, { fallbackToday: false });
    if (normalizedPeriode) {
      await recalculatePeriodeSummary(normalizedPeriode).catch(() => null);
    }
  }
}

async function getKasSheetId(): Promise<number> {
  const meta = await sheetsRequest<{
    sheets?: Array<{ properties?: { sheetId?: number; title?: string } }>;
  }>("/?fields=sheets(properties(sheetId,title))");

  const kasSheet = meta.sheets?.find((s) => s.properties?.title === "Kas");
  const sheetId = kasSheet?.properties?.sheetId;
  if (typeof sheetId !== "number" || !Number.isInteger(sheetId)) {
    throw new Error('Sheet "Kas" tidak ditemukan pada spreadsheet.');
  }
  return sheetId;
}

export async function deleteVoidKasTransactionRow(input: {
  rowIndex: number;
  idTransaksi: string;
  periode?: string;
}): Promise<void> {
  const { rowIndex, idTransaksi, periode } = input;
  if (!Number.isInteger(rowIndex) || rowIndex < 2) {
    throw new Error("Nomor baris transaksi tidak valid untuk penghapusan permanen.");
  }

  // Verifikasi ulang baris target tepat sebelum deleteDimension agar aman dari pergeseran baris
  const rowRes = await sheetsRequest<{
    values?: Array<Array<string | number | boolean | null>>;
  }>(`/values/${encodeURIComponent(`Kas!A${rowIndex}:J${rowIndex}`)}?valueRenderOption=UNFORMATTED_VALUE`);
  const row = rowRes.values?.[0];
  if (!row) {
    throw new Error(`Baris transaksi ${idTransaksi} pada baris ${rowIndex} tidak ditemukan.`);
  }

  const rowId = String(row[0] ?? "").trim();
  const rowKet = String(row[2] ?? "").trim();
  const rowStatus = normalizeKasStatusBuku(row[9]);
  if (rowId && rowId !== idTransaksi) {
    throw new Error(
      `Baris Google Sheets bergeser (ditemukan ${rowId}, diharapkan ${idTransaksi}). Silakan sinkronkan ulang data.`
    );
  }
  if (!isVoidedSheetTx({ status_buku: rowStatus, keterangan: rowKet })) {
    throw new Error(`Transaksi ${idTransaksi} belum berstatus VOID sehingga tidak dapat dihapus permanen.`);
  }
  if (rowStatus === "CLOSED") {
    throw new Error(`Transaksi ${idTransaksi} berstatus CLOSED dan terkunci.`);
  }

  const sheetId = await getKasSheetId();
  await sheetsRequest(":batchUpdate", {
    method: "POST",
    body: JSON.stringify({
      requests: [
        {
          deleteDimension: {
            range: {
              sheetId,
              dimension: "ROWS",
              startIndex: rowIndex - 1,
              endIndex: rowIndex,
            },
          },
        },
      ],
    }),
  });

  if (periode) {
    const normalizedPeriode = normalizePeriodeShared(periode, undefined, { fallbackToday: false });
    if (normalizedPeriode) {
      await recalculatePeriodeSummary(normalizedPeriode).catch(() => null);
    }
  }
}
