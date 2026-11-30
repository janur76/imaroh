import { NextResponse } from "next/server";
import {
  createKasTransaction,
  executeTutupBukuAction,
  getKasTransactions,
  getTutupBukuPeriodes,
  updateKasTransaction,
} from "@/lib/sheets";

const VALID_POS_DANA = new Set([
  "Operasional & Infak Umum",
  "Pembangunan & Renovasi",
  "Sosial, Yatim & Dhuafa",
  "Program Khusus (Qurban / PHBI / Kajian)",
]);

const VALID_AKUN_KAS = new Set(["Tunai / Brankas", "Bank / QRIS"]);

function normalizePosDana(raw: unknown): string {
  const clean = String(raw || "").trim();
  if (VALID_POS_DANA.has(clean)) return clean;

  const lower = clean.toLowerCase();
  if (lower.includes("pembangunan") || lower.includes("renovasi")) {
    return "Pembangunan & Renovasi";
  }
  if (lower.includes("sosial") || lower.includes("yatim") || lower.includes("dhuafa")) {
    return "Sosial, Yatim & Dhuafa";
  }
  if (
    lower.includes("program") ||
    lower.includes("qurban") ||
    lower.includes("phbi") ||
    lower.includes("kajian")
  ) {
    return "Program Khusus (Qurban / PHBI / Kajian)";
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
    "Program Khusus (Qurban / PHBI / Kajian)": 0,
  };

  for (const tx of transactions) {
    const txId = String(tx.id_transaksi || tx.id || "").trim();
    if (excludeId && txId === excludeId) continue;

    const nom = Number(tx.nominal || 0);
    if (!Number.isFinite(nom) || nom <= 0) continue;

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

    const pos = normalizePosDana(tx.kategori);
    perPos[pos] = (perPos[pos] || 0) + signed;
  }

  return { totalSaldo, saldoTunai, saldoBank, perPos };
}

function validateOutflowBalance(params: {
  transactions: Array<Record<string, unknown>>;
  jenis: "Masuk" | "Keluar";
  nominal: number;
  kategori: string;
  akun: "Tunai / Brankas" | "Bank / QRIS";
  excludeId?: string;
  forceOverride?: boolean;
}) {
  if (params.jenis !== "Keluar" || params.forceOverride) return null;

  const balances = computeBalances(params.transactions, params.excludeId);
  const posSaldo = balances.perPos[params.kategori] ?? 0;
  const akunSaldo =
    params.akun === "Bank / QRIS" ? balances.saldoBank : balances.saldoTunai;

  const warnings: string[] = [];
  if (params.nominal > posSaldo) {
    warnings.push(
      `Saldo Pos "${params.kategori}" saat ini Rp ${posSaldo.toLocaleString(
        "id-ID"
      )}, lebih kecil dari pengeluaran Rp ${params.nominal.toLocaleString("id-ID")}.`
    );
  }
  if (params.nominal > akunSaldo) {
    warnings.push(
      `Saldo Akun "${params.akun}" saat ini Rp ${akunSaldo.toLocaleString(
        "id-ID"
      )}, lebih kecil dari pengeluaran Rp ${params.nominal.toLocaleString("id-ID")}.`
    );
  }

  if (warnings.length === 0) return null;
  return `${warnings.join(" ")} Periksa kembali Pos Dana / Akun Kas atau konfirmasi jika memang ingin dilanjutkan.`;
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
      const kategoriNormalized = normalizePosDana(body.kategori);
      const akunNormalized: "Tunai / Brankas" | "Bank / QRIS" = VALID_AKUN_KAS.has(
        String(body.akun || "").trim()
      )
        ? (String(body.akun).trim() as "Tunai / Brankas" | "Bank / QRIS")
        : normalizeAkunKas(body.akun);
      const nominalNum = Number(body.nominal ?? 0);

      if (!Number.isFinite(nominalNum) || nominalNum <= 0) {
        return NextResponse.json(
          { ok: false, error: "Nominal transaksi harus lebih besar dari 0." },
          { status: 400 }
        );
      }

      const existingTransactions = await getKasTransactions();
      const balanceWarning = validateOutflowBalance({
        transactions: existingTransactions as unknown as Array<Record<string, unknown>>,
        jenis: jenisNormalized,
        nominal: nominalNum,
        kategori: kategoriNormalized,
        akun: akunNormalized,
        excludeId: idTransaksi,
        forceOverride: Boolean(body.forceBalanceOverride),
      });

      if (balanceWarning) {
        return NextResponse.json(
          {
            ok: false,
            code: "INSUFFICIENT_BALANCE",
            error: balanceWarning,
          },
          { status: 409 }
        );
      }

      const updated = await updateKasTransaction({
        id_transaksi: idTransaksi,
        tanggal: String(body.tanggal || ""),
        keterangan: String(body.keterangan || "").trim(),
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
    const kategoriNormalized = normalizePosDana(body.kategori);
    const akunNormalized: "Tunai / Brankas" | "Bank / QRIS" = VALID_AKUN_KAS.has(
      String(body.akun || "").trim()
    )
      ? (String(body.akun).trim() as "Tunai / Brankas" | "Bank / QRIS")
      : normalizeAkunKas(body.akun);
    const nominalNum = Number(body.nominal ?? 0);
    const keteranganClean = String(body.keterangan || "").trim();

    if (!keteranganClean) {
      return NextResponse.json(
        { ok: false, error: "Keterangan / uraian transaksi wajib diisi." },
        { status: 400 }
      );
    }

    if (!Number.isFinite(nominalNum) || nominalNum <= 0) {
      return NextResponse.json(
        { ok: false, error: "Nominal transaksi harus lebih besar dari 0." },
        { status: 400 }
      );
    }

    const existingTransactions = await getKasTransactions();
    const balanceWarning = validateOutflowBalance({
      transactions: existingTransactions as unknown as Array<Record<string, unknown>>,
      jenis: jenisNormalized,
      nominal: nominalNum,
      kategori: kategoriNormalized,
      akun: akunNormalized,
      forceOverride: Boolean(body.forceBalanceOverride),
    });

    if (balanceWarning) {
      return NextResponse.json(
        {
          ok: false,
          code: "INSUFFICIENT_BALANCE",
          error: balanceWarning,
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
