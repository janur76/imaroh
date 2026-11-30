import { NextResponse } from "next/server";
import {
  createKasTransaction,
  executeTutupBukuAction,
  getKasTransactions,
  getTutupBukuPeriodes,
  updateKasTransaction,
} from "@/lib/sheets";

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
      const updated = await updateKasTransaction({
        id_transaksi: String(body.id_transaksi || ""),
        tanggal: String(body.tanggal || ""),
        keterangan: String(body.keterangan || ""),
        jenis: String(body.jenis || "Masuk"),
        kategori: String(body.kategori || "Operasional & Infak Umum"),
        nominal: (body.nominal as number | string) ?? 0,
        pencatat: String(body.pencatat || "Admin DKM"),
        bukti_url: body.bukti_url !== undefined ? String(body.bukti_url) : undefined,
        hapus_bukti: Boolean(body.hapus_bukti),
        akun: body.akun ? String(body.akun) : undefined,
      });

      return NextResponse.json({
        ok: true,
        transaction: updated,
      });
    }

    const created = await createKasTransaction({
      id_transaksi: body.id_transaksi ? String(body.id_transaksi) : undefined,
      tanggal: String(body.tanggal || ""),
      keterangan: String(body.keterangan || ""),
      jenis: String(body.jenis || "Masuk") === "Keluar" ? "Keluar" : "Masuk",
      kategori: String(body.kategori || "Operasional & Infak Umum"),
      nominal: (body.nominal as number | string) ?? 0,
      pencatat: String(body.pencatat || "Admin DKM"),
      bukti_url: body.bukti_url ? String(body.bukti_url) : "",
      periode: body.periode ? String(body.periode) : undefined,
      catatan_audit: body.catatan_audit ? String(body.catatan_audit) : "",
      akun: body.akun ? String(body.akun) : "Tunai / Brankas",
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
