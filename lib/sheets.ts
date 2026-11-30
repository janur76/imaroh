import crypto from "crypto";

export type BukuStatus = "OPEN" | "CLOSED";
export type JenisTransaksi = "Masuk" | "Keluar";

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
}

export interface TutupBukuPeriode {
  rowIndex: number;
  periode: string;
  status: BukuStatus;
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
  if (typeof value === "number") {
    return Number.isFinite(value) ? Math.round(value) : 0;
  }
  const str = String(value ?? "").trim();
  if (!str) return 0;

  // Tangani format Indonesia/umum seperti "Rp. 15.000.000" atau "-500000"
  const isNegative = str.startsWith("-") || (str.startsWith("(") && str.endsWith(")"));
  const cleaned = str.replace(/[^0-9,.-]/g, "");

  // Jika ada titik ribuan (misal 15.000.000) dan tidak ada koma desimal, hapus titik ribuan
  let normalized = cleaned;
  if (/^-?\d{1,3}(\.\d{3})+$/.test(cleaned)) {
    normalized = cleaned.replace(/\./g, "");
  } else if (cleaned.includes(",") && cleaned.includes(".")) {
    normalized = cleaned.replace(/\./g, "").replace(",", ".");
  } else if (cleaned.includes(",")) {
    normalized = cleaned.replace(",", ".");
  }

  const parsed = Number(normalized);
  if (!Number.isFinite(parsed)) return 0;
  const rounded = Math.round(Math.abs(parsed));
  return isNegative ? -rounded : rounded;
}

export function normalizeDateIso(rawDate: string): string {
  const trimmed = String(rawDate || "").trim();
  if (!trimmed) {
    return new Date().toISOString().slice(0, 10);
  }

  // Sudah YYYY-MM-DD
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    return trimmed;
  }

  // Format MM/DD/YYYY atau DD/MM/YYYY
  const slashMatch = trimmed.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (slashMatch) {
    const first = Number(slashMatch[1]);
    const second = Number(slashMatch[2]);
    const year = slashMatch[3];
    // Jika angka pertama > 12, berarti DD/MM/YYYY
    const month = first > 12 ? second : first;
    const day = first > 12 ? first : second;
    return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
  }

  const dateObj = new Date(trimmed);
  if (!Number.isNaN(dateObj.getTime())) {
    return dateObj.toISOString().slice(0, 10);
  }

  return trimmed;
}

export function derivePeriodeFromDate(dateIso: string): string {
  const normalized = normalizeDateIso(dateIso);
  const match = normalized.match(/^(\d{4}-\d{2})/);
  return match ? match[1] : new Date().toISOString().slice(0, 7);
}

export function getNextPeriode(periode: string): string {
  const match = String(periode || "").match(/^(\d{4})-(\d{2})$/);
  if (!match) {
    const now = new Date();
    const nextMonth = new Date(now.getFullYear(), now.getMonth() + 1, 1);
    return `${nextMonth.getFullYear()}-${String(nextMonth.getMonth() + 1).padStart(2, "0")}`;
  }

  const year = Number(match[1]);
  const month = Number(match[2]); // 1..12
  const next = new Date(year, month, 1); // month sudah 1-based sehingga index ke-month = bulan berikutnya
  return `${next.getFullYear()}-${String(next.getMonth() + 1).padStart(2, "0")}`;
}

function normalizeBukuStatus(raw: unknown): BukuStatus {
  const val = String(raw ?? "").trim().toUpperCase();
  return val === "CLOSED" ? "CLOSED" : "OPEN";
}

function normalizeJenis(raw: unknown): JenisTransaksi {
  const val = String(raw ?? "").trim().toLowerCase();
  if (val === "keluar" || val === "pengeluaran" || val === "expense" || val === "out") {
    return "Keluar";
  }
  return "Masuk";
}

export async function getKasTransactions(): Promise<KasTransaction[]> {
  const res = await sheetsRequest<{ values?: string[][] }>(
    `/values/${encodeURIComponent("Kas!A2:K")}`
  );
  const rows = res.values || [];
  const items: KasTransaction[] = [];

  rows.forEach((row, idx) => {
    const rowIndex = idx + 2;
    const id_transaksi = String(row[0] ?? "").trim();
    const tanggal = normalizeDateIso(String(row[1] ?? ""));
    const keterangan = String(row[2] ?? "").trim();
    const jenis = String(row[3] ?? "").trim();
    const kategori = String(row[4] ?? "").trim();
    const nominal = parseNominal(row[5]);
    const pencatat = String(row[6] ?? "").trim();
    const bukti_url = String(row[7] ?? "").trim();
    const periode = String(row[8] ?? "").trim() || derivePeriodeFromDate(tanggal);
    const status_buku = normalizeBukuStatus(row[9]);
    const catatan_audit = String(row[10] ?? "").trim();

    if (!id_transaksi && !keterangan && nominal === 0) return;

    items.push({
      rowIndex,
      id_transaksi: id_transaksi || `KAS-${rowIndex}`,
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
    });
  });

  return items;
}

export async function getTutupBukuPeriodes(): Promise<TutupBukuPeriode[]> {
  const res = await sheetsRequest<{ values?: string[][] }>(
    `/values/${encodeURIComponent("Tutup_Buku!A2:I")}`
  );
  const rows = res.values || [];
  const periodes: TutupBukuPeriode[] = [];

  rows.forEach((row, idx) => {
    const rowIndex = idx + 2;
    const periode = String(row[0] ?? "").trim();
    if (!periode) return;

    periodes.push({
      rowIndex,
      periode,
      status: normalizeBukuStatus(row[1]),
      saldo_awal: parseNominal(row[2]),
      total_masuk: parseNominal(row[3]),
      total_keluar: parseNominal(row[4]),
      saldo_akhir: parseNominal(row[5]),
      ditutup_oleh: String(row[6] ?? "").trim(),
      tgl_tutup: String(row[7] ?? "").trim(),
      catatan_dkm: String(row[8] ?? "").trim(),
    });
  });

  return periodes;
}

export async function ensurePeriodeRow(
  periode: string,
  defaultSaldoAwal = 0
): Promise<TutupBukuPeriode> {
  const list = await getTutupBukuPeriodes();
  const existing = list.find((p) => p.periode === periode);
  if (existing) return existing;

  const sorted = [...list].sort((a, b) => a.periode.localeCompare(b.periode));
  const prev = sorted
    .slice()
    .reverse()
    .find((p) => p.periode < periode);

  const saldoAwal = prev ? prev.saldo_akhir : defaultSaldoAwal;
  const newRow = [
    periode,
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
    `/values/${encodeURIComponent("Tutup_Buku!A:I")}:append?valueInputOption=USER_ENTERED`,
    {
      method: "POST",
      body: JSON.stringify({ values: [newRow] }),
    }
  );

  const updated = await getTutupBukuPeriodes();
  const created = updated.find((p) => p.periode === periode);
  if (!created) {
    throw new Error(`Gagal membuat baris periode Tutup_Buku untuk ${periode}.`);
  }
  return created;
}

export async function recalculatePeriodeSummary(periode: string): Promise<TutupBukuPeriode> {
  const [transactions, periodRow] = await Promise.all([
    getKasTransactions(),
    ensurePeriodeRow(periode),
  ]);

  const matchingTx = transactions.filter((tx) => tx.periode === periode);
  let totalMasuk = 0;
  let totalKeluar = 0;

  for (const tx of matchingTx) {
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
    `/values/${encodeURIComponent(targetRange)}?valueInputOption=USER_ENTERED`,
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
  const requestedPeriode = (input.periode || derivePeriodeFromDate(tanggalIso)).trim();
  const jenis = normalizeJenis(input.jenis);
  const nominal = Math.abs(parseNominal(input.nominal));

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
  const nextNumber = allTransactions.length + 1;
  const id_transaksi =
    (input.id_transaksi || "").trim() ||
    `KAS-${targetPeriode.replace("-", "")}-${String(nextNumber).padStart(3, "0")}`;

  const rowValues = [
    id_transaksi,
    tanggalIso,
    input.keterangan.trim(),
    jenis,
    String(input.kategori || "Umum").trim(),
    nominal,
    String(input.pencatat || "Admin").trim(),
    String(input.bukti_url || "").trim(),
    targetPeriode,
    "OPEN",
    catatanAudit,
  ];

  await sheetsRequest(
    `/values/${encodeURIComponent("Kas!A:K")}:append?valueInputOption=USER_ENTERED`,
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

export async function executeTutupBukuAction(
  payload: TutupBukuActionInput
): Promise<{
  closedOrUpdatedPeriode: TutupBukuPeriode;
  nextPeriode?: TutupBukuPeriode;
}> {
  const periode = String(payload.periode || "").trim();
  const actor = String(payload.actor || "").trim();

  if (!/^\d{4}-\d{2}$/.test(periode)) {
    throw new Error("Format periode harus YYYY-MM, contoh: 2026-12.");
  }
  if (!actor) {
    throw new Error("Nama pengurus / penutup buku (actor) wajib diisi.");
  }

  const currentSummary = await recalculatePeriodeSummary(periode);

  if (payload.action === "CLOSE_PERIOD") {
    const tglTutup = new Date().toISOString().slice(0, 10);
    const catatan =
      String(payload.catatan_dkm || "").trim() ||
      `Tutup buku periode ${periode} disahkan oleh ${actor}`;

    // 1. Update baris Tutup_Buku periode ini menjadi CLOSED
    await sheetsRequest(
      `/values/${encodeURIComponent(`Tutup_Buku!B${currentSummary.rowIndex}:I${currentSummary.rowIndex}`)}?valueInputOption=USER_ENTERED`,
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

    // 2. Tandai seluruh transaksi pada periode ini di tab Kas menjadi CLOSED
    const transactions = await getKasTransactions();
    const updates: Array<{ range: string; values: string[][] }> = [];
    transactions.forEach((tx) => {
      if (tx.periode === periode) {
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
          valueInputOption: "USER_ENTERED",
          data: updates,
        }),
      });
    }

    // 3. Siapkan periode bulan berikutnya dengan saldo_awal = saldo_akhir periode yang ditutup
    const nextPeriodeCode = getNextPeriode(periode);
    const nextRow = await ensurePeriodeRow(nextPeriodeCode, currentSummary.saldo_akhir);
    await sheetsRequest(
      `/values/${encodeURIComponent(`Tutup_Buku!B${nextRow.rowIndex}:C${nextRow.rowIndex}`)}?valueInputOption=USER_ENTERED`,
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

  // REOPEN_PERIOD
  const catatanReopen =
    String(payload.catatan_dkm || "").trim() ||
    `Periode ${periode} dibuka kembali oleh ${actor}`;

  await sheetsRequest(
    `/values/${encodeURIComponent(`Tutup_Buku!B${currentSummary.rowIndex}:I${currentSummary.rowIndex}`)}?valueInputOption=USER_ENTERED`,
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
    if (tx.periode === periode) {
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
        valueInputOption: "USER_ENTERED",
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
