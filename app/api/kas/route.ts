import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { ADMIN_COOKIE_NAME, verifySessionToken } from "@/lib/auth";
import { clearImarohServerCache } from "@/lib/imaroh-server-cache";
import {
  derivePeriodeFromDate,
  getJakartaDateIso,
  normalizeDateIso,
  normalizeJenisKas,
  normalizePeriode,
  parseNominal,
} from "@/lib/kas-parser";
import {
  createKasTransaction,
  deleteVoidKasTransactionRow,
  executeTutupBukuAction,
  getKasTransactions,
  getTutupBukuPeriodes,
  updateKasTransaction,
  voidKasTransactionRow,
} from "@/lib/sheets";

const POS_DANA_LIST = [
  "Operasional & Infak Umum",
  "Pembangunan & Renovasi",
  "Sosial, Yatim & Dhuafa",
  "Program Khusus — Qurban",
  "Program Khusus — PHBI",
  "Program Khusus — Kajian & Syiar",
] as const;

const VALID_POS_DANA = new Set<string>(POS_DANA_LIST);
const VALID_AKUN_KAS = new Set(["Tunai / Brankas", "Bank / QRIS"]);

function parseNominalNumber(raw: unknown): number {
  return parseNominal(raw);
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

function normalizeAkunKas(
  raw: unknown,
  keteranganHint = ""
): "Tunai / Brankas" | "Bank / QRIS" {
  const lower = String(raw || "").trim().toLowerCase();
  if (
    lower.includes("bank") ||
    lower.includes("qris") ||
    lower.includes("transfer") ||
    lower.includes("rekening")
  ) {
    return "Bank / QRIS";
  }
  if (lower.includes("tunai") || lower.includes("brankas") || lower.includes("cash")) {
    return "Tunai / Brankas";
  }

  const hint = String(keteranganHint || "").trim().toLowerCase();
  if (hint.includes("[qris]") || /\bqris\b/.test(hint)) {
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

    const jenisNorm = normalizeJenisKas(tx.jenis);
    const isKeluar = jenisNorm === "Keluar";
    const isMasuk = !isKeluar;
    const signed = isMasuk ? nom : -nom;

    totalSaldo += signed;

    const akun = normalizeAkunKas(tx.akun, String(tx.keterangan || ""));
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
    const oldPos = normalizePosDana(
      existingTx.kategori,
      String(existingTx.keterangan || "")
    );
    const oldAkun = normalizeAkunKas(
      existingTx.akun,
      String(existingTx.keterangan || "")
    );

    if (
      oldJenisKeluar &&
      oldPos === params.kategori &&
      oldAkun === params.akun &&
      params.nominal <= oldNominal
    ) {
      return null;
    }
  }

  const balancesWithoutOld = computeBalances(params.transactions, params.idTransaksi);
  const availablePos = balancesWithoutOld.perPos[params.kategori] ?? 0;
  const availableAkun =
    params.akun === "Bank / QRIS"
      ? balancesWithoutOld.saldoBank
      : balancesWithoutOld.saldoTunai;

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
    const rawPeriodeFilter = (searchParams.get("periode") || "").trim();
    const periodeFilter = rawPeriodeFilter
      ? normalizePeriode(rawPeriodeFilter) || rawPeriodeFilter
      : "";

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

    return NextResponse.json(
      {
        ok: true,
        activePeriode,
        periodes,
        transactions: filteredTransactions,
      },
      {
        headers: {
          "Cache-Control": "no-store",
        },
      }
    );
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Gagal memuat data kas dan tutup buku.";
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const cookieStore = await cookies();
    const rawSessionCookie = cookieStore.get(ADMIN_COOKIE_NAME)?.value;
    const session = verifySessionToken(rawSessionCookie);
    if (!session) {
      return NextResponse.json(
        { ok: false, error: "Sesi admin tidak valid atau sudah berakhir. Silakan login ulang." },
        { status: 401 }
      );
    }

    const body = (await request.json()) as Record<string, unknown>;
    const action = String(body.action || "CREATE_TRANSACTION").trim().toUpperCase();
    const actorDefault = session.email || String(body.pencatat || "Admin DKM").trim() || "Admin DKM";

    if (action === "CLOSE_PERIOD" || action === "REOPEN_PERIOD") {
      const normalizedPeriode =
        normalizePeriode(body.periode) || String(body.periode || "").trim();
      const result = await executeTutupBukuAction({
        action,
        periode: normalizedPeriode,
        actor: session.email || String(body.actor || body.ditutup_oleh || ""),
        catatan_dkm: String(body.catatan_dkm || body.catatan || ""),
      });

      clearImarohServerCache();

      return NextResponse.json({
        ok: true,
        action,
        ...result,
      });
    }

    if (action === "RECLASSIFY_POS") {
      const tanggal = normalizeDateIso(body.tanggal, { fallbackToday: false });
      const posAsal = normalizePosDana(body.pos_asal);
      const posTujuan = normalizePosDana(body.pos_tujuan);
      const akun = VALID_AKUN_KAS.has(String(body.akun || "").trim())
        ? (String(body.akun).trim() as "Tunai / Brankas" | "Bank / QRIS")
        : normalizeAkunKas(body.akun);
      const nominalNum = parseNominalNumber(body.nominal);
      const alasan = String(body.alasan || "").trim();
      const pencatat = actorDefault;

      if (!/^\d{4}-\d{2}-\d{2}$/.test(tanggal)) {
        return NextResponse.json(
          { ok: false, error: "Tanggal reklasifikasi wajib diisi dengan format YYYY-MM-DD." },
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
      const balances = computeBalances(sheetTransactions);
      const saldoPosAsal = balances.perPos[posAsal] ?? 0;
      const saldoAkunTerkait =
        akun === "Bank / QRIS" ? balances.saldoBank : balances.saldoTunai;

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

      if (nominalNum > saldoAkunTerkait) {
        return NextResponse.json(
          {
            ok: false,
            code: "INSUFFICIENT_BALANCE",
            error: `Saldo Akun "${akun}" hanya Rp ${saldoAkunTerkait.toLocaleString(
              "id-ID"
            )}, tidak cukup untuk reklasifikasi sebesar Rp ${nominalNum.toLocaleString("id-ID")}.`,
          },
          { status: 409 }
        );
      }

      const auditStamp = `REKLASIFIKASI ISAK 35 (${posAsal} -> ${posTujuan}) oleh ${pencatat}: ${alasan}`;
      const periodeParam = body.periode
        ? normalizePeriode(body.periode, tanggal) || derivePeriodeFromDate(tanggal)
        : derivePeriodeFromDate(tanggal);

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

      clearImarohServerCache();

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

    if (action === "VOID_TRANSACTION" || action === "HAPUSKAS") {
      const idTransaksi = String(body.id_transaksi || "").trim();
      const alasanVoid = String(body.alasan || "").trim();
      const pencatat = actorDefault;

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

      const [existingTransactions, periodes] = await Promise.all([
        getKasTransactions(),
        getTutupBukuPeriodes(),
      ]);
      const target = existingTransactions.find(
        (tx) => String(tx.id_transaksi || "").trim() === idTransaksi
      );

      if (!target) {
        return NextResponse.json(
          { ok: false, error: `Transaksi ${idTransaksi} tidak ditemukan.` },
          { status: 404 }
        );
      }

      if (isVoidedTransaction(target as unknown as Record<string, unknown>)) {
        return NextResponse.json(
          { ok: false, error: `Transaksi ${idTransaksi} sudah berstatus VOID.` },
          { status: 409 }
        );
      }

      const targetPeriodeRecord = periodes.find((p) => p.periode === target.periode);
      if (target.status_buku === "CLOSED" || targetPeriodeRecord?.status === "CLOSED") {
        return NextResponse.json(
          { ok: false, error: `Transaksi ${idTransaksi} berada pada periode CLOSED dan terkunci.` },
          { status: 409 }
        );
      }

      const isTargetKeluar = String(target.jenis || "")
        .trim()
        .toLowerCase()
        .includes("keluar");

      if (!isTargetKeluar) {
        const balancesWithoutTarget = computeBalances(
          existingTransactions as unknown as Array<Record<string, unknown>>,
          idTransaksi
        );
        const targetPos = normalizePosDana(target.kategori, String(target.keterangan || ""));
        const targetAkun = normalizeAkunKas(target.akun, String(target.keterangan || ""));
        const sisaPos = balancesWithoutTarget.perPos[targetPos] ?? 0;
        const sisaAkun =
          targetAkun === "Bank / QRIS"
            ? balancesWithoutTarget.saldoBank
            : balancesWithoutTarget.saldoTunai;

        if (sisaPos < 0) {
          return NextResponse.json(
            {
              ok: false,
              code: "INSUFFICIENT_BALANCE",
              error: `Ditolak (Kaidah ISAK 35): Pembatalan pemasukan ${idTransaksi} akan membuat saldo Pos "${targetPos}" minus (Rp ${sisaPos.toLocaleString(
                "id-ID"
              )}). Batalkan/revisi transaksi keluar terkait terlebih dahulu.`,
            },
            { status: 409 }
          );
        }

        if (sisaAkun < 0) {
          return NextResponse.json(
            {
              ok: false,
              code: "INSUFFICIENT_BALANCE",
              error: `Ditolak (Rekonsiliasi Akun): Pembatalan pemasukan ${idTransaksi} akan membuat saldo Akun "${targetAkun}" minus (Rp ${sisaAkun.toLocaleString(
                "id-ID"
              )}).`,
            },
            { status: 409 }
          );
        }
      }

      const ketClean = String(target.keterangan || "").replace(/^\[VOID\]\s*/i, "");
      const ketVoid = `[VOID] ${ketClean} (Dibatalkan: ${alasanVoid})`;
      const auditVoid = `VOID oleh ${pencatat} (${new Date()
        .toISOString()
        .slice(0, 10)}): ${alasanVoid}`;
      const catatanGabungan = target.catatan_audit
        ? `${target.catatan_audit} | ${auditVoid}`
        : auditVoid;

      const tanggalVoid =
        normalizeDateIso(target.tanggal, {
          fallbackToday: false,
          periodeHint: target.periode || target.id_transaksi,
        }) || getJakartaDateIso();
      const periodeVoid =
        normalizePeriode(target.periode, tanggalVoid) || derivePeriodeFromDate(tanggalVoid);

      const voidRow = [
        target.id_transaksi,
        tanggalVoid,
        ketVoid,
        String(target.jenis || "Masuk"),
        normalizePosDana(target.kategori, ketClean),
        0,
        pencatat || target.pencatat || "Admin DKM",
        target.bukti_url || "",
        periodeVoid,
        "VOID",
        catatanGabungan,
        normalizeAkunKas(target.akun, ketClean),
      ];

      await voidKasTransactionRow(target.rowIndex, voidRow, periodeVoid);
      clearImarohServerCache();

      return NextResponse.json({
        ok: true,
        message: `Transaksi ${idTransaksi} dibatalkan (VOID) dengan jejak audit tercatat.`,
      });
    }

    if (action === "DELETE_VOID_TRANSACTION" || action === "PERMANENT_DELETE_VOID") {
      const idTransaksi = String(body.id_transaksi || "").trim();
      if (!idTransaksi) {
        return NextResponse.json(
          { ok: false, error: "ID transaksi wajib diisi." },
          { status: 400 }
        );
      }

      const [existingTransactions, periodes] = await Promise.all([
        getKasTransactions(),
        getTutupBukuPeriodes(),
      ]);
      const target = existingTransactions.find(
        (tx) => String(tx.id_transaksi || "").trim() === idTransaksi
      );

      if (!target) {
        return NextResponse.json(
          { ok: false, error: `Transaksi ${idTransaksi} tidak ditemukan.` },
          { status: 404 }
        );
      }

      if (!isVoidedTransaction(target as unknown as Record<string, unknown>)) {
        return NextResponse.json(
          {
            ok: false,
            error: `Transaksi ${idTransaksi} bukan berstatus VOID. Batalkan (VOID) terlebih dahulu sebelum menghapus permanen.`,
          },
          { status: 409 }
        );
      }

      const targetPeriode =
        normalizePeriode(target.periode, target.tanggal) || String(target.periode || "").trim();
      const targetPeriodeRecord = periodes.find((p) => p.periode === targetPeriode);
      if (target.status_buku === "CLOSED" || targetPeriodeRecord?.status === "CLOSED") {
        return NextResponse.json(
          { ok: false, error: `Transaksi ${idTransaksi} berada pada periode CLOSED dan terkunci.` },
          { status: 409 }
        );
      }

      await deleteVoidKasTransactionRow({
        rowIndex: target.rowIndex,
        idTransaksi,
        periode: targetPeriode,
      });
      clearImarohServerCache();

      return NextResponse.json({
        ok: true,
        message: `Baris transaksi VOID ${idTransaksi} berhasil dihapus permanen dari Google Sheets.`,
      });
    }

    if (action === "UPDATE_TRANSACTION" || action === "EDITKAS") {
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
        : normalizeAkunKas(body.akun, keteranganClean);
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
      const balanceError = validateOutflowForUpdate({
        transactions: sheetTransactions,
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

      const hasRawTanggal =
        body.tanggal !== undefined && body.tanggal !== null && String(body.tanggal).trim() !== "";
      const tanggalNormalized = hasRawTanggal
        ? normalizeDateIso(body.tanggal, { fallbackToday: false })
        : "";

      if (hasRawTanggal && !/^\d{4}-\d{2}-\d{2}$/.test(tanggalNormalized)) {
        return NextResponse.json(
          { ok: false, error: "Format tanggal tidak valid. Gunakan YYYY-MM-DD." },
          { status: 400 }
        );
      }

      const hasRawPeriode =
        body.periode !== undefined && body.periode !== null && String(body.periode).trim() !== "";
      const periodeNormalized = hasRawPeriode
        ? normalizePeriode(body.periode, tanggalNormalized || undefined)
        : undefined;

      if (hasRawPeriode && (!periodeNormalized || !/^\d{4}-\d{2}$/.test(periodeNormalized))) {
        return NextResponse.json(
          { ok: false, error: "Format periode tidak valid. Gunakan YYYY-MM." },
          { status: 400 }
        );
      }

      const updated = await updateKasTransaction({
        id_transaksi: idTransaksi,
        tanggal: tanggalNormalized,
        keterangan: keteranganClean,
        jenis: jenisNormalized,
        kategori: kategoriNormalized,
        nominal: nominalNum,
        pencatat: actorDefault,
        bukti_url: body.bukti_url !== undefined ? String(body.bukti_url) : undefined,
        hapus_bukti: Boolean(body.hapus_bukti),
        periode: periodeNormalized,
        akun: akunNormalized,
      });

      clearImarohServerCache();

      return NextResponse.json({
        ok: true,
        transaction: updated,
      });
    }

    if (action !== "CREATE_TRANSACTION" && action !== "TAMBAHKAS") {
      return NextResponse.json(
        { ok: false, error: "Action tidak dikenali atau tidak diizinkan." },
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
      : normalizeAkunKas(body.akun, keteranganClean);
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
    const balanceError = validateOutflowForCreate({
      transactions: sheetTransactions,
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

    const hasRawTanggal =
      body.tanggal !== undefined && body.tanggal !== null && String(body.tanggal).trim() !== "";
    const tanggalNormalized = hasRawTanggal
      ? normalizeDateIso(body.tanggal, { fallbackToday: false })
      : getJakartaDateIso();

    if (hasRawTanggal && !/^\d{4}-\d{2}-\d{2}$/.test(tanggalNormalized)) {
      return NextResponse.json(
        { ok: false, error: "Format tanggal tidak valid. Gunakan YYYY-MM-DD." },
        { status: 400 }
      );
    }

    const hasRawPeriode =
      body.periode !== undefined && body.periode !== null && String(body.periode).trim() !== "";
    const periodeNormalized = hasRawPeriode
      ? normalizePeriode(body.periode, tanggalNormalized) ||
        derivePeriodeFromDate(tanggalNormalized)
      : derivePeriodeFromDate(tanggalNormalized);

    const created = await createKasTransaction({
      id_transaksi: String(body.id_transaksi || "").trim() || undefined,
      tanggal: tanggalNormalized,
      keterangan: keteranganClean,
      jenis: jenisNormalized,
      kategori: kategoriNormalized,
      nominal: nominalNum,
      pencatat: actorDefault,
      bukti_url: body.bukti_url ? String(body.bukti_url) : "",
      periode: periodeNormalized,
      catatan_audit: body.catatan_audit ? String(body.catatan_audit) : "",
      akun: akunNormalized,
      allowRollForwardIfClosed: Boolean(body.allowRollForwardIfClosed),
    });

    clearImarohServerCache();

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
