import { NextResponse } from "next/server";
import {
  createKasTransaction,
  executeTutupBukuAction,
  getKasTransactions,
  getTutupBukuPeriodes,
  recalculatePeriodeSummary,
  updateKasTransaction,
} from "@/lib/sheets";

export const POS_DANA_LIST = [
  "Operasional & Infak Umum",
  "Pembangunan & Renovasi",
  "Sosial, Yatim & Dhuafa",
  "Program Khusus — Qurban",
  "Program Khusus — PHBI",
  "Program Khusus — Kajian & Syiar",
] as const;

const VALID_POS_DANA = new Set<string>(POS_DANA_LIST);
const VALID_AKUN_KAS = new Set(["Tunai / Brankas", "Bank / QRIS"]);

const SHEETS_API_BASE = "https://sheets.googleapis.com/v4/spreadsheets";
const TOKEN_ENDPOINT = "https://oauth2.googleapis.com/token";
const SHEETS_SCOPE = "https://www.googleapis.com/auth/spreadsheets";

function base64UrlEncode(input: Buffer | string): string {
  return Buffer.from(input)
    .toString("base64")
    .replace(/=/g, "")
    .replace(/\+/g, "-")
    .replace(/\//g, "_");
}

async function getGoogleAccessTokenForVoid(): Promise<string> {
  const crypto = await import("crypto");
  const clientEmail = (process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL || "").trim();
  const rawKey = process.env.GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY || "";
  const privateKey = rawKey.replace(/\\n/g, "\n").trim();

  if (!clientEmail || !privateKey) {
    throw new Error(
      "GOOGLE_SERVICE_ACCOUNT_EMAIL atau GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY belum dikonfigurasi."
    );
  }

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

async function writeVoidRowToSheet(rowIndex: number, rowValues: unknown[]): Promise<void> {
  const spreadsheetId = (process.env.GOOGLE_SHEETS_SPREADSHEET_ID || "").trim();
  if (!spreadsheetId) {
    throw new Error("GOOGLE_SHEETS_SPREADSHEET_ID belum dikonfigurasi.");
  }

  const token = await getGoogleAccessTokenForVoid();
  const range = `Kas!A${rowIndex}:L${rowIndex}`;
  const url = `${SHEETS_API_BASE}/${encodeURIComponent(
    spreadsheetId
  )}/values/${encodeURIComponent(range)}?valueInputOption=USER_ENTERED`;

  const res = await fetch(url, {
    method: "PUT",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ values: [rowValues] }),
    cache: "no-store",
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Google Sheets API error (${res.status}): ${errText}`);
  }
}

function parseNominalNumber(raw: unknown): number {
  if (typeof raw === "number") return Number.isFinite(raw) ? Math.round(raw) : 0;
  const cleaned = String(raw ?? "")
    .replace(/[^0-9.-]/g, "")
    .trim();
  const parsed = Number(cleaned);
  return Number.isFinite(parsed) ? Math.round(parsed) : 0;
}

function normalizePosDana(raw: unknown, keteranganHint = ""): string {
  const clean = String(raw || "").trim();
  if (VALID_POS_DANA.has(clean)) return clean;

  const combined = `${clean} ${keteranganHint}`.toLowerCase();
  if (combined.includes("pembangunan") || combined.includes("renovasi")) {
    return "Pembangunan & Renovasi";
  }
  if (combined.includes("sosial") || combined.includes("yatim") || combined.includes("dhuafa")) {
    return "Sosial, Yatim & Dhuafa";
  }
  if (combined.includes("qurban") || combined.includes("kurban")) {
    return "Program Khusus — Qurban";
  }
  if (combined.includes("phbi") || combined.includes("isra") || combined.includes("maulid")) {
    return "Program Khusus — PHBI";
  }
  if (
    combined.includes("program") ||
    combined.includes("kajian") ||
    combined.includes("syiar")
  ) {
    return "Program Khusus — Kajian & Syiar";
  }
  return "Operasional & Infak Umum";
}

function normalizeAkunKas(raw: unknown): "Tunai / Brankas" | "Bank / QRIS" {
  const lower = String(raw || "").trim().toLowerCase();
  if (lower.includes("bank") || lower.includes("qris") || lower.includes("transfer")) {
    return "Bank / QRIS";
  }
  return "Tunai / Brankas";
}

function isVoidedTransaction(tx: Record<string, unknown>): boolean {
  const status = String(tx.status_buku || "").trim().toUpperCase();
  const ket = String(tx.keterangan || "").trim().toUpperCase();
  return status === "VOID" || ket.startsWith("[VOID]");
}

function computeBalances(
  transactions: Array<Record<string, unknown>>,
  excludeId?: string
) {
  let totalSaldo = 0;
  let saldoTunai = 0;
  let saldoBank = 0;
  const perPos: Record<string, number> = {
    "Operasional & Infak Umum": 0,
    "Pembangunan & Renovasi": 0,
    "Sosial, Yatim & Dhuafa": 0,
    "Program Khusus — Qurban": 0,
    "Program Khusus — PHBI": 0,
    "Program Khusus — Kajian & Syiar": 0,
  };

  for (const tx of transactions) {
    if (isVoidedTransaction(tx)) continue;

    const txId = String(tx.id_transaksi || tx.id || "").trim();
    if (excludeId && txId === excludeId) continue;

    const nom = parseNominalNumber(tx.nominal);
    if (nom <= 0) continue;

    const jenisLower = String(tx.jenis || "").trim().toLowerCase();
    const isKeluar = jenisLower.includes("keluar");
    const isMasuk = jenisLower.includes("masuk") || !isKeluar;
    const signed = isMasuk ? nom : -nom;

    totalSaldo += signed;

    const akun = normalizeAkunKas(tx.akun);
    if (akun === "Bank / QRIS") {
      saldoBank += signed;
    } else {
      saldoTunai += signed;
    }

    const pos = normalizePosDana(tx.kategori, String(tx.keterangan || ""));
    perPos[pos] = (perPos[pos] || 0) + signed;
  }

  return { totalSaldo, saldoTunai, saldoBank, perPos };
}

function resolveTransactionsForBalance(
  sheetTransactions: Array<Record<string, unknown>>,
  snapshotRaw: unknown
): Array<Record<string, unknown>> {
  const snapshot = Array.isArray(snapshotRaw)
    ? (snapshotRaw.filter((item) => item && typeof item === "object") as Array<
        Record<string, unknown>
      >)
    : [];

  if (snapshot.length > 0) {
    return snapshot;
  }

  return sheetTransactions;
}

function validateOutflowForCreate(params: {
  transactions: Array<Record<string, unknown>>;
  jenis: "Masuk" | "Keluar";
  nominal: number;
  kategori: string;
  akun: "Tunai / Brankas" | "Bank / QRIS";
}): string | null {
  if (params.jenis !== "Keluar") return null;

  const balances = computeBalances(params.transactions);
  const posSaldo = balances.perPos[params.kategori] ?? 0;
  const akunSaldo =
    params.akun === "Bank / QRIS" ? balances.saldoBank : balances.saldoTunai;

  if (params.nominal > posSaldo) {
    return `Ditolak (Kaidah ISAK 35): Saldo Pos "${params.kategori}" saat ini Rp ${posSaldo.toLocaleString(
      "id-ID"
    )}, tidak mencukupi untuk pengeluaran Rp ${params.nominal.toLocaleString(
      "id-ID"
    )}. Dana pos lain tidak boleh terpakai tanpa Reklasifikasi resmi.`;
  }

  if (params.nominal > akunSaldo) {
    return `Ditolak (Rekonsiliasi Akun): Saldo Akun "${params.akun}" saat ini Rp ${akunSaldo.toLocaleString(
      "id-ID"
    )}, tidak mencukupi untuk pengeluaran Rp ${params.nominal.toLocaleString("id-ID")}.`;
  }

  return null;
}

function validateOutflowForUpdate(params: {
  transactions: Array<Record<string, unknown>>;
  idTransaksi: string;
  jenis: "Masuk" | "Keluar";
  nominal: number;
  kategori: string;
  akun: "Tunai / Brankas" | "Bank / QRIS";
}): string | null {
  if (params.jenis !== "Keluar") return null;

  const existingTx = params.transactions.find(
    (tx) => String(tx.id_transaksi || tx.id || "").trim() === params.idTransaksi
  );

  if (existingTx) {
    const oldNominal = parseNominalNumber(existingTx.nominal);
    const oldJenisKeluar = String(existingTx.jenis || "")
      .trim()
      .toLowerCase()
      .includes("keluar");

    if (oldJenisKeluar && params.nominal <= oldNominal) {
      return null;
    }
  }

  const balancesWithoutOld = computeBalances(params.transactions, params.idTransaksi);
  const refundedPos =
    existingTx &&
    String(existingTx.jenis || "").trim().toLowerCase().includes("keluar") &&
    normalizePosDana(existingTx.kategori, String(existingTx.keterangan || "")) ===
      params.kategori
      ? parseNominalNumber(existingTx.nominal)
      : 0;

  const refundedAkun =
    existingTx &&
    String(existingTx.jenis || "").trim().toLowerCase().includes("keluar") &&
    normalizeAkunKas(existingTx.akun) === params.akun
      ? parseNominalNumber(existingTx.nominal)
      : 0;

  const availablePos = (balancesWithoutOld.perPos[params.kategori] ?? 0) + refundedPos;
  const availableAkun =
    (params.akun === "Bank / QRIS"
      ? balancesWithoutOld.saldoBank
      : balancesWithoutOld.saldoTunai) + refundedAkun;

  if (params.nominal > availablePos) {
    return `Ditolak (Kaidah ISAK 35): Pengeluaran Rp ${params.nominal.toLocaleString(
      "id-ID"
    )} melebihi sisa saldo Pos "${params.kategori}" saat ini (Rp ${availablePos.toLocaleString(
      "id-ID"
    )}).`;
  }

  if (params.nominal > availableAkun) {
    return `Ditolak (Rekonsiliasi Akun): Pengeluaran Rp ${params.nominal.toLocaleString(
      "id-ID"
    )} melebihi sisa saldo Akun "${params.akun}" saat ini (Rp ${availableAkun.toLocaleString(
      "id-ID"
    )}).`;
  }

  return null;
}

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const periodeFilter = (searchParams.get("periode") || "").trim();

    const [transactions, periodes] = await Promise.all([
      getKasTransactions(),
      getTutupBukuPeriodes(),
    ]);

    const filteredTransactions = periodeFilter
      ? transactions.filter((tx) => tx.periode === periodeFilter)
      : transactions;

    const activePeriode =
      periodes.find((p) => p.status === "OPEN") ||
      periodes[periodes.length - 1] ||
      null;

    return NextResponse.json({
      ok: true,
      activePeriode,
      periodes,
      transactions: filteredTransactions,
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Gagal memuat data kas dan tutup buku.";
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as Record<string, unknown>;
    const action = String(body.action || "CREATE_TRANSACTION").trim().toUpperCase();

    if (action === "CLOSE_PERIOD" || action === "REOPEN_PERIOD") {
      const result = await executeTutupBukuAction({
        action,
        periode: String(body.periode || ""),
        actor: String(body.actor || body.ditutup_oleh || ""),
        catatan_dkm: String(body.catatan_dkm || body.catatan || ""),
      });

      return NextResponse.json({
        ok: true,
        action,
        ...result,
      });
    }

    if (action === "RECLASSIFY_POS") {
      const tanggal = String(body.tanggal || "").trim();
      const posAsal = normalizePosDana(body.pos_asal);
      const posTujuan = normalizePosDana(body.pos_tujuan);
      const akun = VALID_AKUN_KAS.has(String(body.akun || "").trim())
        ? (String(body.akun).trim() as "Tunai / Brankas" | "Bank / QRIS")
        : normalizeAkunKas(body.akun);
      const nominalNum = parseNominalNumber(body.nominal);
      const alasan = String(body.alasan || "").trim();
      const pencatat = String(body.pencatat || "Admin DKM").trim();

      if (!tanggal) {
        return NextResponse.json(
          { ok: false, error: "Tanggal reklasifikasi wajib diisi." },
          { status: 400 }
        );
      }
      if (posAsal === posTujuan) {
        return NextResponse.json(
          { ok: false, error: "Pos Dana asal dan Pos Dana tujuan tidak boleh sama." },
          { status: 400 }
        );
      }
      if (nominalNum <= 0) {
        return NextResponse.json(
          { ok: false, error: "Nominal reklasifikasi harus lebih besar dari 0." },
          { status: 400 }
        );
      }
      if (alasan.length < 6) {
        return NextResponse.json(
          {
            ok: false,
            error: "Dasar / alasan keputusan musyawarah takmir wajib diisi minimal 6 karakter.",
          },
          { status: 400 }
        );
      }

      const sheetTransactions = (await getKasTransactions()) as unknown as Array<
        Record<string, unknown>
      >;
      const effectiveTx = resolveTransactionsForBalance(
        sheetTransactions,
        body.transactionsSnapshot
      );
      const balances = computeBalances(effectiveTx);
      const saldoPosAsal = balances.perPos[posAsal] ?? 0;

      if (nominalNum > saldoPosAsal) {
        return NextResponse.json(
          {
            ok: false,
            code: "INSUFFICIENT_BALANCE",
            error: `Saldo Pos asal "${posAsal}" hanya Rp ${saldoPosAsal.toLocaleString(
              "id-ID"
            )}, tidak cukup untuk direklasifikasi sebesar Rp ${nominalNum.toLocaleString("id-ID")}.`,
          },
          { status: 409 }
        );
      }

      const auditStamp = `REKLASIFIKASI ISAK 35 (${posAsal} -> ${posTujuan}) oleh ${pencatat}: ${alasan}`;
      const periodeParam = body.periode ? String(body.periode) : undefined;

      const outTx = await createKasTransaction({
        tanggal,
        keterangan: `[REKLASIFIKASI KELUAR -> ${posTujuan}] ${alasan}`,
        jenis: "Keluar",
        kategori: posAsal,
        nominal: nominalNum,
        pencatat,
        periode: periodeParam,
        catatan_audit: auditStamp,
        akun,
        allowRollForwardIfClosed: Boolean(body.allowRollForwardIfClosed),
      });

      const inTx = await createKasTransaction({
        tanggal,
        keterangan: `[REKLASIFIKASI MASUK <- ${posAsal}] ${alasan}`,
        jenis: "Masuk",
        kategori: posTujuan,
        nominal: nominalNum,
        pencatat,
        periode: periodeParam,
        catatan_audit: auditStamp,
        akun,
        allowRollForwardIfClosed: Boolean(body.allowRollForwardIfClosed),
      });

      return NextResponse.json(
        {
          ok: true,
          message: `Reklasifikasi Rp ${nominalNum.toLocaleString(
            "id-ID"
          )} dari "${posAsal}" ke "${posTujuan}" berhasil dicatat sesuai ISAK 35.`,
          outTransaction: outTx,
          inTransaction: inTx,
        },
        { status: 201 }
      );
    }

    if (action === "VOID_TRANSACTION") {
      const idTransaksi = String(body.id_transaksi || "").trim();
      const alasanVoid = String(body.alasan || "").trim();
      const pencatat = String(body.pencatat || "Admin DKM").trim();

      if (!idTransaksi) {
        return NextResponse.json(
          { ok: false, error: "ID transaksi wajib diisi." },
          { status: 400 }
        );
      }
      if (alasanVoid.length < 5) {
        return NextResponse.json(
          {
            ok: false,
            error: "Alasan pembatalan (VOID) wajib diisi minimal 5 karakter untuk jejak audit.",
          },
          { status: 400 }
        );
      }

      const existingTransactions = await getKasTransactions();
      const target = existingTransactions.find(
        (tx) => String(tx.id_transaksi || "").trim() === idTransaksi
      );

      if (!target) {
        return NextResponse.json(
          { ok: false, error: `Transaksi ${idTransaksi} tidak ditemukan.` },
          { status: 404 }
        );
      }

      if (target.status_buku === "CLOSED") {
        return NextResponse.json(
          { ok: false, error: `Transaksi ${idTransaksi} berada pada periode CLOSED dan terkunci.` },
          { status: 409 }
        );
      }

      const ketClean = String(target.keterangan || "").replace(/^\[VOID\]\s*/i, "");
      const ketVoid = `[VOID] ${ketClean} (Dibatalkan: ${alasanVoid})`;
      const auditVoid = `VOID oleh ${pencatat} (${new Date()
        .toISOString()
        .slice(0, 10)}): ${alasanVoid}`;
      const catatanGabungan = target.catatan_audit
        ? `${target.catatan_audit} | ${auditVoid}`
        : auditVoid;

      const voidRow = [
        target.id_transaksi,
        String(target.tanggal || "").split("T")[0],
        ketVoid,
        String(target.jenis || "Masuk"),
        normalizePosDana(target.kategori, ketClean),
        0,
        pencatat || target.pencatat || "Admin DKM",
        target.bukti_url || "",
        target.periode || "",
        "VOID",
        catatanGabungan,
        normalizeAkunKas(target.akun),
      ];

      await writeVoidRowToSheet(target.rowIndex, voidRow);
      if (target.periode) {
        await recalculatePeriodeSummary(target.periode).catch(() => null);
      }

      return NextResponse.json({
        ok: true,
        message: `Transaksi ${idTransaksi} dibatalkan (VOID) dengan jejak audit tercatat.`,
      });
    }

    if (action === "UPDATE_TRANSACTION") {
      const idTransaksi = String(body.id_transaksi || "").trim();
      if (!idTransaksi) {
        return NextResponse.json(
          { ok: false, error: "ID transaksi wajib diisi untuk memperbarui data." },
          { status: 400 }
        );
      }

      const jenisNormalized: "Masuk" | "Keluar" = String(body.jenis || "")
        .trim()
        .toLowerCase()
        .includes("keluar")
        ? "Keluar"
        : "Masuk";
      const keteranganClean = String(body.keterangan || "").trim();
      const kategoriNormalized = normalizePosDana(body.kategori, keteranganClean);
      const akunNormalized: "Tunai / Brankas" | "Bank / QRIS" = VALID_AKUN_KAS.has(
        String(body.akun || "").trim()
      )
        ? (String(body.akun).trim() as "Tunai / Brankas" | "Bank / QRIS")
        : normalizeAkunKas(body.akun);
      const nominalNum = parseNominalNumber(body.nominal);

      if (!keteranganClean) {
        return NextResponse.json(
          { ok: false, error: "Keterangan / uraian transaksi wajib diisi." },
          { status: 400 }
        );
      }

      if (nominalNum <= 0) {
        return NextResponse.json(
          { ok: false, error: "Nominal transaksi harus lebih besar dari 0." },
          { status: 400 }
        );
      }

      const sheetTransactions = (await getKasTransactions()) as unknown as Array<
        Record<string, unknown>
      >;
      const effectiveTx = resolveTransactionsForBalance(
        sheetTransactions,
        body.transactionsSnapshot
      );
      const balanceError = validateOutflowForUpdate({
        transactions: effectiveTx,
        idTransaksi,
        jenis: jenisNormalized,
        nominal: nominalNum,
        kategori: kategoriNormalized,
        akun: akunNormalized,
      });

      if (balanceError) {
        return NextResponse.json(
          {
            ok: false,
            code: "INSUFFICIENT_BALANCE",
            error: balanceError,
          },
          { status: 409 }
        );
      }

      const updated = await updateKasTransaction({
        id_transaksi: idTransaksi,
        tanggal: String(body.tanggal || ""),
        keterangan: keteranganClean,
        jenis: jenisNormalized,
        kategori: kategoriNormalized,
        nominal: nominalNum,
        pencatat: String(body.pencatat || "Admin DKM"),
        bukti_url: body.bukti_url !== undefined ? String(body.bukti_url) : undefined,
        hapus_bukti: Boolean(body.hapus_bukti),
        akun: akunNormalized,
      });

      return NextResponse.json({
        ok: true,
        transaction: updated,
      });
    }

    const jenisNormalized: "Masuk" | "Keluar" = String(body.jenis || "")
      .trim()
      .toLowerCase()
      .includes("keluar")
      ? "Keluar"
      : "Masuk";
    const keteranganClean = String(body.keterangan || "").trim();
    const kategoriNormalized = normalizePosDana(body.kategori, keteranganClean);
    const akunNormalized: "Tunai / Brankas" | "Bank / QRIS" = VALID_AKUN_KAS.has(
      String(body.akun || "").trim()
    )
      ? (String(body.akun).trim() as "Tunai / Brankas" | "Bank / QRIS")
      : normalizeAkunKas(body.akun);
    const nominalNum = parseNominalNumber(body.nominal);

    if (!keteranganClean) {
      return NextResponse.json(
        { ok: false, error: "Keterangan / uraian transaksi wajib diisi." },
        { status: 400 }
      );
    }

    if (nominalNum <= 0) {
      return NextResponse.json(
        { ok: false, error: "Nominal transaksi harus lebih besar dari 0." },
        { status: 400 }
      );
    }

    const sheetTransactions = (await getKasTransactions()) as unknown as Array<
      Record<string, unknown>
    >;
    const effectiveTx = resolveTransactionsForBalance(
      sheetTransactions,
      body.transactionsSnapshot
    );
    const balanceError = validateOutflowForCreate({
      transactions: effectiveTx,
      jenis: jenisNormalized,
      nominal: nominalNum,
      kategori: kategoriNormalized,
      akun: akunNormalized,
    });

    if (balanceError) {
      return NextResponse.json(
        {
          ok: false,
          code: "INSUFFICIENT_BALANCE",
          error: balanceError,
        },
        { status: 409 }
      );
    }

    const created = await createKasTransaction({
      id_transaksi: body.id_transaksi ? String(body.id_transaksi) : undefined,
      tanggal: String(body.tanggal || ""),
      keterangan: keteranganClean,
      jenis: jenisNormalized,
      kategori: kategoriNormalized,
      nominal: nominalNum,
      pencatat: String(body.pencatat || "Admin DKM"),
      bukti_url: body.bukti_url ? String(body.bukti_url) : "",
      periode: body.periode ? String(body.periode) : undefined,
      catatan_audit: body.catatan_audit ? String(body.catatan_audit) : "",
      akun: akunNormalized,
      allowRollForwardIfClosed: Boolean(body.allowRollForwardIfClosed),
    });

    return NextResponse.json(
      {
        ok: true,
        ...created,
      },
      { status: 201 }
    );
  } catch (error) {
    const errWithCode = error as Error & { code?: string; periode?: string };
    if (errWithCode?.code === "PERIOD_CLOSED") {
      return NextResponse.json(
        {
          ok: false,
          code: "PERIOD_CLOSED",
          periode: errWithCode.periode,
          error: errWithCode.message,
        },
        { status: 409 }
      );
    }

    const message =
      error instanceof Error ? error.message : "Gagal memproses permintaan kas.";
    return NextResponse.json({ ok: false, error: message }, { status: 400 });
  }
}
