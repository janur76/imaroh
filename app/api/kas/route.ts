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
```[cite: 17]

---

### 2. Kode Lengkap `app/admin/page.tsx`

```tsx
"use client";

import { useState, useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { fetchImarohData } from "@/lib/api";

interface Transaction {
  id_transaksi?: string;
  tanggal?: string;
  keterangan?: string;
  jenis?: string;
  kategori?: string;
  akun?: string;
  nominal?: number | string;
  bukti_url?: string;
  pencatat?: string;
  periode?: string;
  status_buku?: string;
  catatan_audit?: string;
  [key: string]: any;
}

interface PeriodeRecord {
  rowIndex?: number;
  periode: string;
  status: string;
  saldo_awal?: number;
  total_masuk?: number;
  total_keluar?: number;
  saldo_akhir?: number;
  ditutup_oleh?: string;
  tgl_tutup?: string;
  catatan_dkm?: string;
}

interface ProfilInfo {
  nama_masjid?: string;
  alamat?: string;
  logo_url?: string;
  bendahara?: string;
  ketua_dkm?: string;
}

interface PrintMeta {
  code: string;
  stamp: string;
}

const POS_DANA_OPTIONS = [
  "Operasional & Infak Umum",
  "Pembangunan & Renovasi",
  "Sosial, Yatim & Dhuafa",
  "Program Khusus (Qurban / PHBI / Kajian)",
];

const AKUN_KAS_OPTIONS = ["Tunai / Brankas", "Bank / QRIS"];

const QUICK_TAG_CHIPS = [
  { label: "+ [QRIS]", tag: "[QRIS]" },
  { label: "+ [PHBI]", tag: "[PHBI]" },
  { label: "+ [Qurban]", tag: "[Qurban]" },
  { label: "+ [Pembangunan]", tag: "[Pembangunan]" },
];

function normalizePosDanaLabel(rawKategori: unknown): string {
  const val = String(rawKategori ?? "").trim().toLowerCase();
  if (!val) return "Operasional & Infak Umum";
  if (val.includes("pembangunan") || val.includes("renovasi")) {
    return "Pembangunan & Renovasi";
  }
  if (val.includes("sosial") || val.includes("yatim") || val.includes("dhuafa")) {
    return "Sosial, Yatim & Dhuafa";
  }
  if (
    val.includes("program") ||
    val.includes("qurban") ||
    val.includes("phbi") ||
    val.includes("kajian")
  ) {
    return "Program Khusus (Qurban / PHBI / Kajian)";
  }
  return "Operasional & Infak Umum";
}

function normalizeAkunLabel(rawAkun: unknown): string {
  const val = String(rawAkun ?? "").trim().toLowerCase();
  if (val.includes("bank") || val.includes("qris") || val.includes("transfer")) {
    return "Bank / QRIS";
  }
  return "Tunai / Brankas";
}

function getTodayJakartaIso(): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());

  const getPart = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((part) => part.type === type)?.value ?? "";

  return `${getPart("year")}-${getPart("month")}-${getPart("day")}`;
}

async function postImarohAction(payload: Record<string, unknown>) {
  const res = await fetch("/api/imaroh", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });

  const data = (await res.json()) as {
    ok?: boolean;
    error?: string;
    message?: string;
    id?: string;
    bukti_url?: string;
    pencatat?: string;
  };

  if (!res.ok || !data.ok) {
    throw new Error(data.error || "Gagal menyimpan perubahan ke Google Sheets.");
  }

  return data;
}

async function postKasAction(payload: Record<string, unknown>) {
  const res = await fetch("/api/kas", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });

  const data = (await res.json()) as {
    ok?: boolean;
    code?: string;
    periode?: string;
    error?: string;
    message?: string;
    rolledForward?: boolean;
    targetPeriode?: string;
  };

  if (!res.ok || !data.ok) {
    const err = new Error(data.error || "Gagal memproses permintaan kas.") as Error & {
      code?: string;
    };
    err.code = data.code;
    throw err;
  }

  return data;
}

async function compressNotaImage(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Gagal membaca file foto nota."));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error("Format gambar nota tidak valid."));
      img.onload = () => {
        const maxDim = 1280;
        let { width, height } = img;
        if (width > maxDim || height > maxDim) {
          if (width >= height) {
            height = Math.round((height * maxDim) / width);
            width = maxDim;
          } else {
            width = Math.round((width * maxDim) / height);
            height = maxDim;
          }
        }

        const canvas = document.createElement("canvas");
        canvas.width = Math.max(1, width);
        canvas.height = Math.max(1, height);
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          reject(new Error("Canvas tidak tersedia di browser."));
          return;
        }

        ctx.fillStyle = "#ffffff";
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

        const qualities = [0.78, 0.65, 0.52];
        for (const q of qualities) {
          const out = canvas.toDataURL("image/jpeg", q);
          if (out.length <= 1_900_000) {
            resolve(out);
            return;
          }
        }

        resolve(canvas.toDataURL("image/jpeg", 0.45));
      };
      img.src = String(reader.result || "");
    };
    reader.readAsDataURL(file);
  });
}

function formatPeriodeLabel(bulan: string): string {
  if (!bulan || bulan === "semua") return "Semua Bulan";
  return bulan;
}

function formatKategoriLabel(jenis: string, pos: string, akun: string): string {
  const parts: string[] = [];
  if (!jenis || jenis === "semua") parts.push("Masuk & Keluar");
  else if (jenis === "masuk") parts.push("Masuk Saja");
  else if (jenis === "keluar") parts.push("Keluar Saja");
  else parts.push(jenis);

  if (pos && pos !== "semua") parts.push(pos);
  if (akun && akun !== "semua") parts.push(akun);
  return parts.join(" • ");
}

function createPrintStamp(): PrintMeta {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  const code = `MBM-${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}_${pad(
    now.getHours()
  )}${pad(now.getMinutes())}${pad(now.getSeconds())}`;
  const stamp = now.toLocaleString("en-US", {
    month: "numeric",
    day: "numeric",
    year: "2-digit",
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  });
  return { code, stamp };
}

export default function AdminDashboard() {
  const router = useRouter();
  const cameraInputRef = useRef<HTMLInputElement | null>(null);
  const galleryInputRef = useRef<HTMLInputElement | null>(null);
  const editCameraInputRef = useRef<HTMLInputElement | null>(null);
  const editGalleryInputRef = useRef<HTMLInputElement | null>(null);

  const [jenis, setJenis] = useState("masuk");
  const [tanggalInput, setTanggalInput] = useState("");
  const [kategoriInput, setKategoriInput] = useState("Operasional & Infak Umum");
  const [akunInput, setAkunInput] = useState("Tunai / Brankas");
  const [nominal, setNominal] = useState("");
  const [keterangan, setKeterangan] = useState("");
  const [notaPreview, setNotaPreview] = useState("");
  const [notaName, setNotaName] = useState("");
  const [processingNota, setProcessingNota] = useState(false);
  const [pencatatAktif, setPencatatAktif] = useState("Admin DKM");

  const [loading, setLoading] = useState(false);
  const [loadingData, setLoadingData] = useState(true);
  const [savingEdit, setSavingEdit] = useState(false);
  const [closingPeriode, setClosingPeriode] = useState(false);
  const [catatanTutupBuku, setCatatanTutupBuku] = useState("");

  const [transaksiList, setTransaksiList] = useState<Transaction[]>([]);
  const [activePeriode, setActivePeriode] = useState<PeriodeRecord | null>(null);
  const [periodes, setPeriodes] = useState<PeriodeRecord[]>([]);

  const [profil, setProfil] = useState<ProfilInfo>({
    nama_masjid: "Masjid Baitul Mu'minin",
    alamat: "Perumahan Citra Mandiri Regency, Urangagung, Kec. Sidoarjo, Kab. Sidoarjo, 61234",
    logo_url: "/logo_mbm.png",
    bendahara: "",
    ketua_dkm: "",
  });
  const [printMeta, setPrintMeta] = useState<PrintMeta>({
    code: "MBM-REPORT",
    stamp: "",
  });

  // State untuk Filter
  const [filterBulan, setFilterBulan] = useState("semua");
  const [filterJenis, setFilterJenis] = useState("semua");
  const [filterPos, setFilterPos] = useState("semua");
  const [filterAkun, setFilterAkun] = useState("semua");

  // State untuk Modal Edit Transaksi & Nota Edit
  const [editingTx, setEditingTx] = useState<Transaction | null>(null);
  const [editNotaPreview, setEditNotaPreview] = useState("");
  const [editNotaName, setEditNotaName] = useState("");
  const [editHapusBukti, setEditHapusBukti] = useState(false);
  const [processingEditNota, setProcessingEditNota] = useState(false);

  // State untuk Modal Lihat Nota
  const [viewingNota, setViewingNota] = useState<{
    url: string;
    title: string;
    id: string;
  } | null>(null);

  const [kpi, setKpi] = useState({
    saldoAkhir: 0,
    kasMasuk: 0,
    kasKeluar: 0,
    saldoTunai: 0,
    saldoBank: 0,
    posSaldo: {
      "Operasional & Infak Umum": 0,
      "Pembangunan & Renovasi": 0,
      "Sosial, Yatim & Dhuafa": 0,
      "Program Khusus (Qurban / PHBI / Kajian)": 0,
    } as Record<string, number>,
  });

  const GOOGLE_SHEETS_URL =
    "https://docs.google.com/spreadsheets/d/1v4ckXNCDzC749ecoLLaaAch4Fbfw7bWr6tirfYgYMfw/edit?gid=495665806#gid=495665806";

  const isTxClosed = (item: Transaction): boolean => {
    const statusBuku = String(item.status_buku || "").toUpperCase();
    if (statusBuku === "CLOSED") return true;

    const txPeriode =
      item.periode || (item.tanggal ? String(item.tanggal).split("T")[0].slice(0, 7) : "");
    if (!txPeriode) return false;

    const matchedPeriode = periodes.find((p) => p.periode === txPeriode);
    return String(matchedPeriode?.status || "").toUpperCase() === "CLOSED";
  };

  const handleInsertQuickTag = (tag: string) => {
    setKeterangan((prev) => {
      const current = prev.trim();
      if (current.toLowerCase().includes(tag.toLowerCase())) return prev;
      return current ? `${tag} ${current}` : `${tag} `;
    });
  };

  const loadDataKas = async () => {
    try {
      setLoadingData(true);
      const [result, kasRes]: [any, any] = await Promise.all([
        fetchImarohData("all").catch(() => null),
        fetch("/api/kas", { cache: "no-store" })
          .then((r) => (r.ok ? r.json() : null))
          .catch(() => null),
      ]);

      if (result) {
        const rawProfil = Array.isArray(result.profil) ? result.profil[0] : result.profil;
        if (rawProfil && typeof rawProfil === "object") {
          setProfil({
            nama_masjid: String(rawProfil.nama_masjid || "Masjid Baitul Mu'minin").trim(),
            alamat: String(
              rawProfil.alamat ||
                "Perumahan Citra Mandiri Regency, Urangagung, Kec. Sidoarjo, Kab. Sidoarjo, 61234"
            ).trim(),
            logo_url: String(rawProfil.logo_url || "/logo_mbm.png").trim() || "/logo_mbm.png",
            bendahara: String(rawProfil.bendahara || rawProfil.bendahara_kas || "").trim(),
            ketua_dkm: String(rawProfil.ketua_dkm || rawProfil.ketua_takmir || "").trim(),
          });
        }
      }

      if (kasRes && kasRes.ok) {
        setActivePeriode(kasRes.activePeriode || null);
        setPeriodes(Array.isArray(kasRes.periodes) ? kasRes.periodes : []);
      }

      const kasMetaById = new Map<string, any>();
      if (Array.isArray(kasRes?.transactions)) {
        kasRes.transactions.forEach((ktx: any) => {
          const key = String(ktx?.id_transaksi || ktx?.id || "").trim();
          if (key) kasMetaById.set(key, ktx);
        });
      }

      const baseTransactions =
        Array.isArray(kasRes?.transactions) && kasRes.transactions.length > 0
          ? kasRes.transactions
          : Array.isArray(result?.kas)
          ? result.kas
          : [];

      const fallbackById = new Map<string, any>();
      if (Array.isArray(result?.kas)) {
        result.kas.forEach((rtx: any) => {
          const key = String(rtx?.id_transaksi || rtx?.id || "").trim();
          if (key) fallbackById.set(key, rtx);
        });
      }

      const formattedData = baseTransactions.map((item: any, index: number) => {
        const originalId = String(item.id_transaksi || item.id || "").trim();
        const meta = originalId
          ? kasMetaById.get(originalId) || fallbackById.get(originalId)
          : undefined;
        const alt = originalId ? fallbackById.get(originalId) : undefined;

        const mergedNominal =
          Number(item.nominal ?? 0) !== 0
            ? Number(item.nominal ?? 0)
            : Number(alt?.nominal ?? meta?.nominal ?? 0);

        const mergedTanggal = String(item.tanggal || alt?.tanggal || "");
        const tanggalClean = mergedTanggal ? mergedTanggal.split("T")[0] : "";
        const computedPeriode = String(
          item.periode || alt?.periode || (tanggalClean ? tanggalClean.slice(0, 7) : "")
        );
        const mergedStatusBuku = String(
          item.status_buku || alt?.status_buku || "OPEN"
        ).toUpperCase();
        const mergedCatatanAudit = String(
          item.catatan_audit || alt?.catatan_audit || ""
        );
        const mergedBuktiUrl = String(item.bukti_url || alt?.bukti_url || "");
        const mergedJenis = String(item.jenis || alt?.jenis || "Masuk");
        const mergedKategori = String(
          item.kategori || alt?.kategori || "Operasional & Infak Umum"
        );
        const mergedAkun = normalizeAkunLabel(item.akun || alt?.akun || "Tunai / Brankas");
        const mergedKeterangan = String(item.keterangan || alt?.keterangan || "");

        const resolvedId =
          originalId ||
          (() => {
            const dateStr = tanggalClean || "2026-11-01";
            const [y, m] = dateStr.split("-");
            const ym = y && m ? `${y}${m}` : "202611";
            const jenisStr = mergedJenis.toLowerCase();
            const prefix = jenisStr.includes("keluar") ? "OUT-" : "IN-";
            const paddedIdx = String(index + 1).padStart(3, "0");
            return `${prefix}${ym}-${paddedIdx}`;
          })();

        return {
          ...alt,
          ...item,
          id_transaksi: resolvedId,
          tanggal: mergedTanggal,
          keterangan: mergedKeterangan,
          jenis: mergedJenis,
          kategori: mergedKategori,
          akun: mergedAkun,
          nominal: mergedNominal,
          bukti_url: mergedBuktiUrl,
          periode: computedPeriode,
          status_buku: mergedStatusBuku,
          catatan_audit: mergedCatatanAudit,
        };
      });

      const sortedData = [...formattedData].reverse();
      setTransaksiList(sortedData);

      let totalMasuk = 0;
      let totalKeluar = 0;
      let saldoTunai = 0;
      let saldoBank = 0;
      const posSaldo: Record<string, number> = {
        "Operasional & Infak Umum": 0,
        "Pembangunan & Renovasi": 0,
        "Sosial, Yatim & Dhuafa": 0,
        "Program Khusus (Qurban / PHBI / Kajian)": 0,
      };

      formattedData.forEach((item: any) => {
        const nominalVal = Number(item.nominal || 0);
        const jenisStr = String(item.jenis || "").toLowerCase();
        const isMasuk = jenisStr.includes("masuk");
        const signed = isMasuk ? nominalVal : -nominalVal;

        if (isMasuk) {
          totalMasuk += nominalVal;
        } else if (jenisStr.includes("keluar")) {
          totalKeluar += nominalVal;
        }

        const akunNorm = normalizeAkunLabel(item.akun);
        if (akunNorm === "Bank / QRIS") {
          saldoBank += signed;
        } else {
          saldoTunai += signed;
        }

        const posNorm = normalizePosDanaLabel(item.kategori);
        posSaldo[posNorm] = (posSaldo[posNorm] || 0) + signed;
      });

      setKpi({
        kasMasuk: totalMasuk,
        kasKeluar: totalKeluar,
        saldoAkhir: totalMasuk - totalKeluar,
        saldoTunai,
        saldoBank,
        posSaldo,
      });
    } catch (err) {
      console.error("Gagal memuat data kas:", err);
    } finally {
      setLoadingData(false);
    }
  };

  useEffect(() => {
    setPrintMeta(createPrintStamp());
    setTanggalInput((prev) => prev || getTodayJakartaIso());
    loadDataKas();
  }, []);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const res = await fetch("/api/auth/session", { cache: "no-store" });
        if (!res.ok) return;
        const data = await res.json();
        const label =
          data?.user?.email ||
          data?.email ||
          data?.user?.nama ||
          data?.nama ||
          "";
        if (active && String(label).trim()) {
          setPencatatAktif(String(label).trim());
        }
      } catch {
        // Fallback tetap menggunakan 'Admin DKM'
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  const handleClosePeriode = async () => {
    const targetPeriode = activePeriode?.periode;
    if (!targetPeriode) {
      alert("Periode aktif tidak ditemukan.");
      return;
    }

    if (
      !confirm(
        `Yakin ingin menutup buku periode ${targetPeriode}? Pastikan saldo Tunai/Brankas dan Bank/QRIS sudah cocok dengan fisik. Transaksi periode ini akan dikunci (CLOSED).`
      )
    ) {
      return;
    }

    setClosingPeriode(true);
    try {
      const res = await postKasAction({
        action: "CLOSE_PERIOD",
        periode: targetPeriode,
        actor: pencatatAktif,
        catatan_dkm:
          catatanTutupBuku.trim() || `Tutup buku periode ${targetPeriode} oleh ${pencatatAktif}`,
      });
      alert(res.message || `Periode ${targetPeriode} berhasil ditutup (CLOSED).`);
      setCatatanTutupBuku("");
      await loadDataKas();
    } catch (err) {
      console.error("Gagal menutup periode:", err);
      alert(err instanceof Error ? err.message : "Gagal menutup periode.");
    } finally {
      setClosingPeriode(false);
    }
  };

  const handleReopenPeriode = async (targetPeriode: string) => {
    if (!targetPeriode) return;

    if (!confirm(`Yakin ingin membuka kembali (REOPEN) periode ${targetPeriode}?`)) {
      return;
    }

    setClosingPeriode(true);
    try {
      const res = await postKasAction({
        action: "REOPEN_PERIOD",
        periode: targetPeriode,
        actor: pencatatAktif,
        catatan_dkm: `Buka kembali periode ${targetPeriode} oleh ${pencatatAktif}`,
      });
      alert(res.message || `Periode ${targetPeriode} berhasil dibuka kembali.`);
      await loadDataKas();
    } catch (err) {
      console.error("Gagal membuka kembali periode:", err);
      alert(err instanceof Error ? err.message : "Gagal membuka kembali periode.");
    } finally {
      setClosingPeriode(false);
    }
  };

  const handleLogout = async () => {
    try {
      await fetch("/api/auth/logout", { method: "POST" });
    } catch (err) {
      console.error("Gagal logout:", err);
    } finally {
      router.replace("/admin/login");
      router.refresh();
    }
  };

  const handleNotaSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith("image/")) {
      alert("Pilih file gambar foto nota (JPG, PNG, atau WEBP).");
      e.target.value = "";
      return;
    }

    if (file.size > 10 * 1024 * 1024) {
      alert("Ukuran file foto nota maksimal 10MB.");
      e.target.value = "";
      return;
    }

    setProcessingNota(true);
    try {
      const compressed = await compressNotaImage(file);
      setNotaPreview(compressed);
      setNotaName(file.name || "foto-nota.jpg");
    } catch (err) {
      console.error("Gagal memproses foto nota:", err);
      alert(err instanceof Error ? err.message : "Gagal memproses foto nota.");
    } finally {
      setProcessingNota(false);
      e.target.value = "";
    }
  };

  const handleClearNota = () => {
    setNotaPreview("");
    setNotaName("");
    if (cameraInputRef.current) cameraInputRef.current.value = "";
    if (galleryInputRef.current) galleryInputRef.current.value = "";
  };

  const handleOpenEditModal = (item: Transaction) => {
    if (isTxClosed(item)) {
      alert("Transaksi pada periode CLOSED tidak dapat diubah.");
      return;
    }
    setEditingTx({
      ...item,
      jenis: String(item.jenis || "").toLowerCase().includes("keluar") ? "keluar" : "masuk",
      kategori: normalizePosDanaLabel(item.kategori),
      akun: normalizeAkunLabel(item.akun),
    });
    setEditNotaPreview("");
    setEditNotaName("");
    setEditHapusBukti(false);
  };

  const handleCloseEditModal = () => {
    setEditingTx(null);
    setEditNotaPreview("");
    setEditNotaName("");
    setEditHapusBukti(false);
    if (editCameraInputRef.current) editCameraInputRef.current.value = "";
    if (editGalleryInputRef.current) editGalleryInputRef.current.value = "";
  };

  const handleEditNotaSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith("image/")) {
      alert("Pilih file gambar foto nota (JPG, PNG, atau WEBP).");
      e.target.value = "";
      return;
    }

    if (file.size > 10 * 1024 * 1024) {
      alert("Ukuran file foto nota maksimal 10MB.");
      e.target.value = "";
      return;
    }

    setProcessingEditNota(true);
    try {
      const compressed = await compressNotaImage(file);
      setEditNotaPreview(compressed);
      setEditNotaName(file.name || "foto-nota-baru.jpg");
      setEditHapusBukti(false);
    } catch (err) {
      console.error("Gagal memproses foto nota edit:", err);
      alert(err instanceof Error ? err.message : "Gagal memproses foto nota.");
    } finally {
      setProcessingEditNota(false);
      e.target.value = "";
    }
  };

  const handleClearEditNota = () => {
    if (editNotaPreview) {
      setEditNotaPreview("");
      setEditNotaName("");
      if (editCameraInputRef.current) editCameraInputRef.current.value = "";
      if (editGalleryInputRef.current) editGalleryInputRef.current.value = "";
      return;
    }
    if (editingTx?.bukti_url) {
      setEditHapusBukti(true);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (processingNota) {
      alert("Tunggu sebentar, foto nota sedang diproses...");
      return;
    }

    const nilaiNominal = Number(nominal);
    const ket = keterangan.trim();
    const tanggal = (tanggalInput || getTodayJakartaIso()).trim();

    if (!tanggal || !ket || !Number.isFinite(nilaiNominal) || nilaiNominal <= 0) {
      alert("Isi tanggal, keterangan, dan nominal yang lebih besar dari 0.");
      return;
    }

    const periodeTanggal = tanggal.slice(0, 7);
    const targetPeriode =
      activePeriode && periodeTanggal === activePeriode.periode
        ? activePeriode.periode
        : periodeTanggal;

    const jenisNormalized = jenis === "keluar" ? "Keluar" : "Masuk";

    setLoading(true);
    try {
      let buktiUrl = "";
      if (notaPreview) {
        const uploadRes = await postImarohAction({
          action: "uploadNotaOnly",
          bukti_base64: notaPreview,
          tanggal,
          keterangan: ket,
        });
        buktiUrl = String(uploadRes.bukti_url || "");
      }

      let forceBalanceOverride = false;
      let res: Awaited<ReturnType<typeof postKasAction>> | null = null;

      try {
        res = await postKasAction({
          action: "CREATE_TRANSACTION",
          tanggal,
          keterangan: ket,
          jenis: jenisNormalized,
          kategori: kategoriInput,
          akun: akunInput,
          nominal: nilaiNominal,
          pencatat: pencatatAktif,
          bukti_url: buktiUrl,
          periode: targetPeriode,
          forceBalanceOverride: false,
        });
      } catch (err) {
        const errWithCode = err as Error & { code?: string };
        if (errWithCode?.code === "INSUFFICIENT_BALANCE") {
          const proceed = confirm(
            `${errWithCode.message}\n\nLanjutkan menyimpan transaksi ini?`
          );
          if (!proceed) {
            setLoading(false);
            return;
          }
          forceBalanceOverride = true;
          res = await postKasAction({
            action: "CREATE_TRANSACTION",
            tanggal,
            keterangan: ket,
            jenis: jenisNormalized,
            kategori: kategoriInput,
            akun: akunInput,
            nominal: nilaiNominal,
            pencatat: pencatatAktif,
            bukti_url: buktiUrl,
            periode: targetPeriode,
            forceBalanceOverride,
          });
        } else {
          throw err;
        }
      }

      alert(
        res?.message ||
          `Transaksi kas (${kategoriInput} • ${akunInput}) berhasil disimpan ke periode ${
            res?.targetPeriode || targetPeriode
          }.`
      );
      setNominal("");
      setKeterangan("");
      setTanggalInput(getTodayJakartaIso());
      handleClearNota();
      await loadDataKas();
    } catch (error) {
      console.error("Gagal mengirim transaksi:", error);
      alert(error instanceof Error ? error.message : "Gagal menyimpan transaksi.");
    } finally {
      setLoading(false);
    }
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingTx) return;

    if (processingEditNota) {
      alert("Tunggu sebentar, foto nota baru sedang diproses...");
      return;
    }

    const tanggalClean = editingTx.tanggal ? String(editingTx.tanggal).split("T")[0] : "";
    const jenisNormalized = editingTx.jenis === "keluar" ? "Keluar" : "Masuk";
    const kategoriNormalized = editingTx.kategori || "Operasional & Infak Umum";
    const akunNormalized = editingTx.akun || "Tunai / Brankas";
    const nominalNum = Number(editingTx.nominal);

    setSavingEdit(true);
    try {
      let updatedBuktiUrl: string | undefined = undefined;
      if (editNotaPreview) {
        const uploadRes = await postImarohAction({
          action: "uploadNotaOnly",
          bukti_base64: editNotaPreview,
          tanggal: tanggalClean,
          keterangan: String(editingTx.keterangan || ""),
        });
        updatedBuktiUrl = String(uploadRes.bukti_url || "");
      }

      try {
        await postKasAction({
          action: "UPDATE_TRANSACTION",
          id_transaksi: editingTx.id_transaksi,
          tanggal: tanggalClean,
          keterangan: editingTx.keterangan,
          jenis: jenisNormalized,
          kategori: kategoriNormalized,
          akun: akunNormalized,
          nominal: nominalNum,
          pencatat: pencatatAktif,
          bukti_url: updatedBuktiUrl,
          hapus_bukti: editHapusBukti,
          forceBalanceOverride: false,
        });
      } catch (err) {
        const errWithCode = err as Error & { code?: string };
        if (errWithCode?.code === "INSUFFICIENT_BALANCE") {
          const proceed = confirm(
            `${errWithCode.message}\n\nLanjutkan menyimpan perubahan transaksi ini?`
          );
          if (!proceed) {
            setSavingEdit(false);
            return;
          }
          await postKasAction({
            action: "UPDATE_TRANSACTION",
            id_transaksi: editingTx.id_transaksi,
            tanggal: tanggalClean,
            keterangan: editingTx.keterangan,
            jenis: jenisNormalized,
            kategori: kategoriNormalized,
            akun: akunNormalized,
            nominal: nominalNum,
            pencatat: pencatatAktif,
            bukti_url: updatedBuktiUrl,
            hapus_bukti: editHapusBukti,
            forceBalanceOverride: true,
          });
        } else {
          throw err;
        }
      }

      alert("Transaksi kas berhasil diperbarui.");
      handleCloseEditModal();
      await loadDataKas();
    } catch (error) {
      console.error("Gagal memperbarui transaksi:", error);
      alert(error instanceof Error ? error.message : "Gagal memperbarui transaksi.");
    } finally {
      setSavingEdit(false);
    }
  };

  const handleDelete = async (item: Transaction) => {
    if (isTxClosed(item)) {
      alert("Transaksi pada periode CLOSED tidak dapat dihapus.");
      return;
    }
    const id_transaksi = item.id_transaksi || "";
    const detailRingkas = `${item.keterangan || "-"} (${normalizePosDanaLabel(
      item.kategori
    )} • Rp ${Number(item.nominal || 0).toLocaleString("id-ID")})`;
    if (!confirm(`Yakin ingin menghapus transaksi ${id_transaksi}?\n${detailRingkas}`)) return;

    try {
      const res = await postImarohAction({
        action: "hapusKas",
        id_transaksi,
      });

      alert(res.message || "Transaksi kas berhasil dihapus.");
      await loadDataKas();
    } catch (error) {
      console.error("Gagal menghapus transaksi:", error);
      alert(error instanceof Error ? error.message : "Gagal menghapus transaksi.");
    }
  };

  const filteredTransaksi = transaksiList.filter((item) => {
    const tanggalItem = item.tanggal ? String(item.tanggal).split("T")[0] : "";
    const bulanItem = item.periode || tanggalItem.slice(0, 7);
    const jenisItem = String(item.jenis || "").toLowerCase();
    const posItem = normalizePosDanaLabel(item.kategori);
    const akunItem = normalizeAkunLabel(item.akun);

    const matchBulan = filterBulan === "semua" || bulanItem === filterBulan;

    let matchJenis = true;
    if (filterJenis === "masuk") {
      matchJenis = jenisItem.includes("masuk");
    } else if (filterJenis === "keluar") {
      matchJenis = jenisItem.includes("keluar");
    }

    const matchPos = filterPos === "semua" || posItem === filterPos;
    const matchAkun = filterAkun === "semua" || akunItem === filterAkun;

    return matchBulan && matchJenis && matchPos && matchAkun;
  });

  const totalMasukFilter = filteredTransaksi.reduce((acc, item) => {
    const j = String(item.jenis || "").toLowerCase();
    return j.includes("masuk") ? acc + Number(item.nominal || 0) : acc;
  }, 0);

  const totalKeluarFilter = filteredTransaksi.reduce((acc, item) => {
    const j = String(item.jenis || "").toLowerCase();
    return j.includes("keluar") ? acc + Number(item.nominal || 0) : acc;
  }, 0);

  const saldoFilter = totalMasukFilter - totalKeluarFilter;

  const daftarBulanUnik = Array.from(
    new Set(
      [
        ...periodes.map((p) => p.periode),
        ...transaksiList.map((item) =>
          item.periode || (item.tanggal ? String(item.tanggal).split("T")[0].slice(0, 7) : "")
        ),
      ].filter((b) => Boolean(b))
    )
  )
    .sort()
    .reverse();

  const handleCetakLaporan = () => {
    const freshStamp = createPrintStamp();
    setPrintMeta(freshStamp);

    const originalTitle = document.title;
    document.title = freshStamp.code;

    const restoreTitle = () => {
      document.title = originalTitle;
      window.removeEventListener("afterprint", restoreTitle);
    };

    window.addEventListener("afterprint", restoreTitle);

    setTimeout(() => {
      window.print();
      setTimeout(restoreTitle, 1500);
    }, 50);
  };

  const namaMasjidJudul = (profil.nama_masjid || "MASJID BAITUL MU'MININ").toUpperCase();
  const alamatMasjid =
    profil.alamat ||
    "Perumahan Citra Mandiri Regency, Urangagung, Kec. Sidoarjo, Kab. Sidoarjo, 61234";
  const logoMasjid = profil.logo_url || "/logo_mbm.png";
  const namaBendahara = (profil.bendahara || "").trim();
  const namaKetuaDkm = (profil.ketua_dkm || "").trim();

  const activeEditNotaUrl = editNotaPreview
    ? editNotaPreview
    : !editHapusBukti && editingTx?.bukti_url
    ? String(editingTx.bukti_url)
    : "";

  const closedPeriodes = periodes.filter((p) => String(p.status).toUpperCase() === "CLOSED");

  return (
    <main className="min-h-screen bg-[#f8f9ff] text-[#0b1c30] p-4 md:p-8 print:bg-white print:p-0 print:text-slate-900">
      <style jsx global>{`
        @media print {
          @page {
            size: A4 portrait;
            margin: 12mm;
          }
          body {
            -webkit-print-color-adjust: exact;
            print-color-adjust: exact;
            background: #ffffff !important;
          }
        }
      `}</style>

      <div className="max-w-7xl mx-auto space-y-6 print:max-w-full print:space-y-4">
        {/* Top Bar Admin */}
        <div className="print:hidden bg-white p-5 md:p-6 rounded-2xl shadow-sm border border-slate-200 flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs uppercase tracking-wider font-semibold text-[#047857] bg-emerald-50 px-3 py-1 rounded-full border border-emerald-100">
                Panel Superadmin DKM
              </span>
              {activePeriode && (
                <span className="text-xs font-semibold px-3 py-1 rounded-full bg-amber-50 text-amber-800 border border-amber-200">
                  Periode Aktif: {activePeriode.periode} ({activePeriode.status})
                </span>
              )}
            </div>
            <h1 className="text-2xl font-extrabold text-[#0b1c30] mt-2">
              Dashboard Keuangan &amp; Masjid Digital
            </h1>
          </div>

          <div className="w-full md:w-auto flex flex-nowrap md:flex-wrap items-center gap-2 overflow-x-auto md:overflow-visible pb-1 md:pb-0">
            <a
              href={GOOGLE_SHEETS_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="px-3 py-2 rounded-xl bg-green-600 hover:bg-green-700 text-white text-xs font-semibold shadow-sm whitespace-nowrap shrink-0"
            >
              📊 Buka Sheets
            </a>
            <button
              type="button"
              onClick={() => router.push("/admin/kegiatan")}
              className="px-3 py-2 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-[#047857] border border-emerald-200 text-xs font-semibold whitespace-nowrap shrink-0"
            >
              📰 Berita Kegiatan
            </button>
            <button
              type="button"
              onClick={() => router.push("/admin/inventaris")}
              className="px-3 py-2 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-[#047857] border border-emerald-200 text-xs font-semibold whitespace-nowrap shrink-0"
            >
              📦 Inventaris
            </button>
            <button
              type="button"
              onClick={() => router.push("/admin/kajian")}
              className="px-3 py-2 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-[#047857] border border-emerald-200 text-xs font-semibold whitespace-nowrap shrink-0"
            >
              📅 Kajian
            </button>
            <button
              type="button"
              onClick={() => router.push("/admin/syiar")}
              className="px-3 py-2 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-[#047857] border border-emerald-200 text-xs font-semibold whitespace-nowrap shrink-0"
            >
              🕌 Syiar &amp; Qurban
            </button>
            <button
              type="button"
              onClick={() => router.push("/admin/phbi")}
              className="px-3 py-2 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-[#047857] border border-emerald-200 text-xs font-semibold whitespace-nowrap shrink-0"
            >
              🕌 Agenda PHBI
            </button>
            <button
              type="button"
              onClick={() => router.push("/admin/profil")}
              className="px-3 py-2 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-[#047857] border border-emerald-200 text-xs font-semibold whitespace-nowrap shrink-0"
            >
              ⚙️ Profil
            </button>
            <button
              type="button"
              onClick={handleLogout}
              className="px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold whitespace-nowrap shrink-0"
            >
              Keluar
            </button>
          </div>
        </div>

        {/* KPI Cards Utama */}
        <div className="print:hidden grid grid-cols-1 md:grid-cols-3 gap-6">
          <div className="bg-gradient-to-br from-[#064e3b] to-[#003527] text-white p-6 rounded-2xl shadow-md">
            <span className="text-xs text-[#b0f0d6] uppercase font-semibold">Total Saldo Kas</span>
            <h3 className="text-3xl font-extrabold mt-2">
              {loadingData ? "Memuat..." : `Rp ${kpi.saldoAkhir.toLocaleString("id-ID")}`}
            </h3>
            <p className="text-[11px] text-[#b0f0d6]/90 mt-2">
              Gabungan Tunai/Brankas &amp; Rekening Bank/QRIS
            </p>
          </div>
          <div className="bg-white p-6 rounded-2xl shadow-sm border border-slate-200">
            <span className="text-xs text-slate-400 uppercase font-semibold">Total Kas Masuk</span>
            <h3 className="text-3xl font-extrabold text-[#047857] mt-2">
              {loadingData ? "Memuat..." : `Rp ${kpi.kasMasuk.toLocaleString("id-ID")}`}
            </h3>
          </div>
          <div className="bg-white p-6 rounded-2xl shadow-sm border border-slate-200">
            <span className="text-xs text-slate-400 uppercase font-semibold">Total Kas Keluar</span>
            <h3 className="text-3xl font-extrabold text-rose-600 mt-2">
              {loadingData ? "Memuat..." : `Rp ${kpi.kasKeluar.toLocaleString("id-ID")}`}
            </h3>
          </div>
        </div>

        {/* Rekonsiliasi Akun Penyimpanan & Saldo 4 Pos Dana (ISAK 35) */}
        <div className="print:hidden grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Saldo per Akun Kas */}
          <div className="bg-white p-6 rounded-2xl shadow-sm border border-slate-200 space-y-3">
            <div>
              <h2 className="font-bold text-base text-[#0b1c30]">
                Posisi Saldo per Akun Kas (Rekonsiliasi Fisik vs Bank)
              </h2>
              <p className="text-xs text-slate-500">
                Cocokkan saldo Tunai dengan fisik brankas dan saldo Bank dengan mutasi rekening/QRIS.
              </p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
              <div className="p-4 rounded-xl bg-amber-50/70 border border-amber-200">
                <span className="text-[11px] font-semibold uppercase text-amber-900">
                  💵 Tunai / Brankas
                </span>
                <p className="text-xl font-extrabold text-amber-950 mt-1">
                  {loadingData ? "..." : `Rp ${kpi.saldoTunai.toLocaleString("id-ID")}`}
                </p>
              </div>
              <div className="p-4 rounded-xl bg-sky-50/70 border border-sky-200">
                <span className="text-[11px] font-semibold uppercase text-sky-900">
                  🏦 Bank / QRIS
                </span>
                <p className="text-xl font-extrabold text-sky-950 mt-1">
                  {loadingData ? "..." : `Rp ${kpi.saldoBank.toLocaleString("id-ID")}`}
                </p>
              </div>
            </div>
          </div>

          {/* Saldo per Pos Dana */}
          <div className="bg-white p-6 rounded-2xl shadow-sm border border-slate-200 space-y-3">
            <div>
              <h2 className="font-bold text-base text-[#0b1c30]">
                Rincian Saldo per Pos Dana (Amanah &amp; Alokasi)
              </h2>
              <p className="text-xs text-slate-500">
                Memastikan dana pembangunan, sosial, dan program tidak tercampur dengan operasional.
              </p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1 text-xs">
              {POS_DANA_OPTIONS.map((posName) => (
                <div
                  key={posName}
                  className="p-3 rounded-xl bg-slate-50 border border-slate-200 flex flex-col justify-between"
                >
                  <span className="text-[11px] font-medium text-slate-600 line-clamp-1">
                    {posName}
                  </span>
                  <strong className="text-sm font-extrabold text-[#064e3b] mt-1">
                    {loadingData
                      ? "..."
                      : `Rp ${(kpi.posSaldo[posName] || 0).toLocaleString("id-ID")}`}
                  </strong>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Panel Tutup Buku & Periode */}
        <div className="print:hidden bg-white p-6 rounded-2xl shadow-sm border border-slate-200 space-y-4">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div>
              <h2 className="font-bold text-lg text-[#0b1c30]">Manajemen Periode &amp; Tutup Buku</h2>
              <p className="text-xs text-slate-500">
                Periode berstatus CLOSED mengunci mutasi terkait dan meneruskan saldo akhir sebagai saldo awal periode berikutnya.
              </p>
            </div>
            {activePeriode && (
              <div className="text-xs bg-emerald-50 border border-emerald-200 rounded-xl px-4 py-2.5 text-emerald-950">
                Periode Aktif: <strong>{activePeriode.periode}</strong> &bull; Status:{" "}
                <strong>{activePeriode.status}</strong> &bull; Saldo Awal:{" "}
                <strong>Rp {Number(activePeriode.saldo_awal || 0).toLocaleString("id-ID")}</strong>
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-[1fr_auto] gap-3 items-end">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Catatan Tutup Buku Periode {activePeriode?.periode || "Aktif"} (Opsional)
              </label>
              <input
                type="text"
                value={catatanTutupBuku}
                onChange={(e) => setCatatanTutupBuku(e.target.value)}
                placeholder={`Contoh: Tutup buku periode ${activePeriode?.periode || "2026-11"} selesai dan diverifikasi.`}
                className="w-full px-4 py-2.5 rounded-xl border border-slate-300 text-sm"
              />
            </div>
            <button
              type="button"
              onClick={handleClosePeriode}
              disabled={closingPeriode || !activePeriode}
              className="px-5 py-2.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold shadow-sm disabled:opacity-50 whitespace-nowrap"
            >
              {closingPeriode
                ? "Menutup Buku..."
                : `🔒 Tutup Buku (${activePeriode?.periode || "-"})`}
            </button>
          </div>

          {closedPeriodes.length > 0 && (
            <div className="pt-2 border-t border-slate-100">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 mb-2">
                Riwayat Periode Ditutup (CLOSED)
              </p>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                {closedPeriodes.map((p, idx) => (
                  <div
                    key={`${p.periode}-${idx}`}
                    className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs space-y-1.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-slate-800">Periode {p.periode}</span>
                      <div className="flex items-center gap-1.5">
                        <span className="px-2 py-0.5 rounded-full bg-slate-800 text-white text-[10px] font-bold">
                          CLOSED
                        </span>
                        <button
                          type="button"
                          onClick={() => handleReopenPeriode(p.periode)}
                          disabled={closingPeriode}
                          className="px-2 py-0.5 rounded-md bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 text-[10px] font-semibold disabled:opacity-50"
                        >
                          Buka Ulang
                        </button>
                      </div>
                    </div>
                    <p className="text-slate-600">
                      Saldo Akhir:{" "}
                      <strong className="text-slate-900">
                        Rp {Number(p.saldo_akhir || 0).toLocaleString("id-ID")}
                      </strong>
                    </p>
                    <p className="text-[11px] text-slate-500">
                      Oleh: {p.ditutup_oleh || "-"} ({p.tgl_tutup || "-"})
                    </p>
                    {p.catatan_dkm && (
                      <p className="text-[11px] text-slate-600 italic">{p.catatan_dkm}</p>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Form & Status Grid */}
        <div className="print:hidden grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="bg-white p-6 rounded-2xl shadow-sm border border-slate-200">
            <h2 className="font-bold text-lg text-[#0b1c30] mb-4">Catat Transaksi Kas Baru</h2>
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Tanggal Transaksi
                  </label>
                  <input
                    type="date"
                    value={tanggalInput}
                    onChange={(e) => setTanggalInput(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white text-sm"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Jenis Transaksi
                  </label>
                  <select
                    value={jenis}
                    onChange={(e) => setJenis(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white text-sm"
                  >
                    <option value="masuk">Kas Masuk (Infak / Donasi)</option>
                    <option value="keluar">Kas Keluar (Operasional / Belanja)</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Pos Dana (ISAK 35)
                  </label>
                  <select
                    value={kategoriInput}
                    onChange={(e) => setKategoriInput(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white text-sm"
                  >
                    {POS_DANA_OPTIONS.map((opt) => (
                      <option key={opt} value={opt}>
                        {opt} (Saldo: Rp {(kpi.posSaldo[opt] || 0).toLocaleString("id-ID")})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Akun Kas / Simpanan
                  </label>
                  <select
                    value={akunInput}
                    onChange={(e) => setAkunInput(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white text-sm"
                  >
                    <option value="Tunai / Brankas">
                      Tunai / Brankas (Rp {kpi.saldoTunai.toLocaleString("id-ID")})
                    </option>
                    <option value="Bank / QRIS">
                      Bank / QRIS (Rp {kpi.saldoBank.toLocaleString("id-ID")})
                    </option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Nominal (Rp)
                </label>
                <input
                  type="number"
                  value={nominal}
                  onChange={(e) => setNominal(e.target.value)}
                  placeholder="Contoh: 500000"
                  className="w-full px-4 py-2.5 rounded-xl border border-slate-300 text-sm"
                  required
                />
              </div>

              <div>
                <div className="flex flex-wrap items-center justify-between gap-1.5 mb-1">
                  <label className="block text-xs font-semibold text-slate-700">
                    Keterangan / Uraian
                  </label>
                  <div className="flex flex-wrap items-center gap-1">
                    {QUICK_TAG_CHIPS.map((chip) => (
                      <button
                        key={chip.tag}
                        type="button"
                        onClick={() => handleInsertQuickTag(chip.tag)}
                        className="px-2 py-0.5 rounded-md bg-emerald-50 hover:bg-emerald-100 text-[#047857] border border-emerald-200 text-[10px] font-semibold transition"
                        title={`Sisipkan label ${chip.tag} ke keterangan`}
                      >
                        {chip.label}
                      </button>
                    ))}
                  </div>
                </div>
                <input
                  type="text"
                  value={keterangan}
                  onChange={(e) => setKeterangan(e.target.value)}
                  placeholder="Contoh: Infak Jumat / Beli Karpet"
                  className="w-full px-4 py-2.5 rounded-xl border border-slate-300 text-sm"
                  required
                />
              </div>

              {/* Fitur Jepret Kamera Langsung & Upload Foto Nota */}
              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <label className="block text-xs font-semibold text-slate-700">
                    Bukti / Foto Nota (Opsional)
                  </label>
                  {notaPreview && (
                    <button
                      type="button"
                      onClick={handleClearNota}
                      className="text-[11px] font-semibold text-rose-600 hover:text-rose-700"
                    >
                      Hapus Foto
                    </button>
                  )}
                </div>

                <input
                  ref={cameraInputRef}
                  type="file"
                  accept="image/*"
                  capture="environment"
                  onChange={handleNotaSelected}
                  className="hidden"
                />
                <input
                  ref={galleryInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handleNotaSelected}
                  className="hidden"
                />

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    disabled={processingNota}
                    onClick={() => cameraInputRef.current?.click()}
                    className="py-2 px-3 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-[#047857] border border-emerald-200 text-xs font-semibold transition flex items-center justify-center gap-1.5 disabled:opacity-50"
                  >
                    <span>📷</span>
                    <span>Jepret Kamera</span>
                  </button>
                  <button
                    type="button"
                    disabled={processingNota}
                    onClick={() => galleryInputRef.current?.click()}
                    className="py-2 px-3 rounded-xl bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 text-xs font-semibold transition flex items-center justify-center gap-1.5 disabled:opacity-50"
                  >
                    <span>🖼️</span>
                    <span>Upload Nota</span>
                  </button>
                </div>

                {processingNota && (
                  <p className="text-[11px] text-emerald-700 font-medium">
                    Mengompresi foto nota otomatis...
                  </p>
                )}

                {notaPreview && (
                  <div className="flex items-center gap-3 pt-1">
                    <img
                      src={notaPreview}
                      alt="Preview Foto Nota"
                      className="w-14 h-14 object-cover rounded-lg border border-slate-300 bg-white shrink-0"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-semibold text-slate-800 truncate">
                        {notaName || "Foto Nota Siap Diunggah"}
                      </p>
                      <p className="text-[11px] text-emerald-700">
                        Terkompresi otomatis &amp; siap disimpan ke Google Drive.
                      </p>
                    </div>
                  </div>
                )}
              </div>

              <button
                type="submit"
                disabled={loading || processingNota}
                className="w-full py-3 px-4 rounded-xl bg-[#047857] hover:bg-[#064e3b] text-white font-semibold text-sm transition shadow-md disabled:opacity-50"
              >
                {loading
                  ? "Menyimpan..."
                  : processingNota
                  ? "Memproses Nota..."
                  : "Simpan ke Database Sheets"}
              </button>
            </form>
          </div>

          <div className="bg-white p-6 rounded-2xl shadow-sm border border-slate-200 flex flex-col justify-between">
            <div>
              <h2 className="font-bold text-lg text-[#0b1c30]">Status Koneksi Database</h2>
              <div className="mt-4 p-4 rounded-xl bg-emerald-50 border border-emerald-100 space-y-2 text-xs">
                <div className="flex justify-between">
                  <span className="text-slate-600 font-medium">Proxy &amp; Web App:</span>
                  <span className="text-[#047857] font-semibold">
                    connected (/api/imaroh &amp; /api/kas)
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-600 font-medium">Skema Kolom Kas:</span>
                  <span className="text-[#047857] font-semibold">
                    Kas!A:L (Pos Dana &amp; Akun Aktif)
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-600 font-medium">Penyimpanan Bukti Nota:</span>
                  <span className="text-[#047857] font-semibold">Google Drive (IMAROH_BUKTI_NOTA)</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-600 font-medium">Pencatat Aktif:</span>
                  <span className="text-[#047857] font-semibold truncate max-w-[200px]">
                    {pencatatAktif}
                  </span>
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={loadDataKas}
              disabled={loadingData}
              className="mt-6 w-full py-2.5 px-4 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold text-sm transition border border-slate-200 disabled:opacity-50"
            >
              {loadingData ? "Menyinkronkan..." : "Sinkronisasi Ulang Data Sheets"}
            </button>
          </div>
        </div>

        {/* Tabel Riwayat Mutasi Kas */}
        <div className="bg-white p-6 rounded-2xl shadow-sm border border-slate-200 space-y-4 print:p-0 print:border-0 print:shadow-none print:bg-white">
          <div className="hidden print:block space-y-2.5 mb-3">
            <div className="flex items-center justify-between text-[10px] text-slate-500">
              <span>{printMeta.stamp}</span>
              <span className="font-mono">{printMeta.code}</span>
            </div>

            <div className="grid grid-cols-[72px_1fr_72px] items-center gap-4 pb-3 border-b border-slate-300">
              <div className="flex items-center justify-start">
                <img
                  src={logoMasjid}
                  alt="Logo Masjid"
                  className="w-16 h-16 object-contain shrink-0"
                />
              </div>

              <div className="text-center px-2">
                <p className="text-[11px] font-bold tracking-wider text-emerald-800 uppercase">
                  LAPORAN KEUANGAN KAS
                </p>
                <h1 className="text-base font-black tracking-tight text-slate-900 uppercase mt-0.5">
                  {namaMasjidJudul}
                </h1>
                <p className="text-[11px] text-slate-600 leading-snug mt-1">{alamatMasjid}</p>
              </div>

              <div aria-hidden="true" className="w-[72px]" />
            </div>

            <div className="py-1.5 text-center text-xs text-slate-700 border-b-2 border-slate-800">
              <span>
                Periode Bulan: <strong>{formatPeriodeLabel(filterBulan)}</strong>
              </span>
              <span className="mx-3">&bull;</span>
              <span>
                Filter: <strong>{formatKategoriLabel(filterJenis, filterPos, filterAkun)}</strong>
              </span>
            </div>
          </div>

          <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
            <div>
              <h2 className="font-bold text-lg text-[#0b1c30]">Riwayat Mutasi &amp; Laporan Kas</h2>
              <p className="print:hidden text-xs text-slate-500">
                Filter transaksi berdasarkan periode, jenis, pos dana, dan akun penyimpanan.
              </p>
            </div>

            <div className="print:hidden flex flex-wrap items-center gap-2.5">
              <select
                value={filterBulan}
                onChange={(e) => setFilterBulan(e.target.value)}
                className="px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs font-semibold text-slate-700"
              >
                <option value="semua">Semua Bulan</option>
                {daftarBulanUnik.map((bulan) => (
                  <option key={bulan} value={bulan}>
                    Periode: {bulan}
                  </option>
                ))}
              </select>

              <select
                value={filterJenis}
                onChange={(e) => setFilterJenis(e.target.value)}
                className="px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs font-semibold text-slate-700"
              >
                <option value="semua">Semua Jenis</option>
                <option value="masuk">Masuk Saja</option>
                <option value="keluar">Keluar Saja</option>
              </select>

              <select
                value={filterPos}
                onChange={(e) => setFilterPos(e.target.value)}
                className="px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs font-semibold text-slate-700"
              >
                <option value="semua">Semua Pos Dana</option>
                {POS_DANA_OPTIONS.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </select>

              <select
                value={filterAkun}
                onChange={(e) => setFilterAkun(e.target.value)}
                className="px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs font-semibold text-slate-700"
              >
                <option value="semua">Semua Akun</option>
                {AKUN_KAS_OPTIONS.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </select>

              <button
                type="button"
                onClick={handleCetakLaporan}
                className="px-4 py-2 rounded-xl bg-[#047857] hover:bg-[#064e3b] text-white text-xs font-semibold shadow-sm"
              >
                🖨️ Cetak Laporan
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 px-4 py-3 rounded-xl bg-slate-50 border border-slate-200 text-xs print:bg-slate-50/70 print:border-slate-300">
            <div className="flex sm:flex-col justify-between sm:justify-center">
              <span className="text-slate-500 text-[11px] font-medium">Jumlah Transaksi</span>
              <strong className="text-slate-900 text-sm font-bold mt-0.5">
                {filteredTransaksi.length} Transaksi
              </strong>
            </div>

            <div className="flex sm:flex-col justify-between sm:justify-center">
              <span className="text-slate-500 text-[11px] font-medium">Total Kas Masuk</span>
              <strong className="text-[#047857] text-sm font-bold mt-0.5">
                Rp {totalMasukFilter.toLocaleString("id-ID")}
              </strong>
            </div>

            <div className="flex sm:flex-col justify-between sm:justify-center">
              <span className="text-slate-500 text-[11px] font-medium">Total Kas Keluar</span>
              <strong className="text-rose-600 text-sm font-bold mt-0.5">
                Rp {totalKeluarFilter.toLocaleString("id-ID")}
              </strong>
            </div>

            <div className="flex sm:flex-col justify-between sm:justify-center sm:border-l sm:border-slate-200 sm:pl-4">
              <span className="text-slate-700 text-[11px] font-semibold">
                Saldo {filterBulan === "semua" ? "Kas" : `(${filterBulan})`}
              </span>
              <strong
                className={`text-sm font-extrabold mt-0.5 ${
                  saldoFilter < 0 ? "text-rose-700" : "text-[#064e3b]"
                }`}
              >
                Rp {saldoFilter.toLocaleString("id-ID")}
              </strong>
            </div>
          </div>

          <div className="overflow-x-auto print:overflow-visible">
            <table className="w-full text-left text-xs text-slate-600">
              <thead className="bg-slate-50 text-slate-700 uppercase font-semibold border-b border-slate-200 print:bg-slate-100 print:text-slate-800">
                <tr>
                  <th className="p-3">ID Transaksi</th>
                  <th className="p-3">Tanggal</th>
                  <th className="p-3">Periode &amp; Buku</th>
                  <th className="p-3">Keterangan &amp; Pos Dana</th>
                  <th className="p-3">Akun Kas</th>
                  <th className="p-3">Jenis</th>
                  <th className="p-3">Nota</th>
                  <th className="p-3 text-right">Nominal (Rp)</th>
                  <th className="print:hidden p-3 text-center">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 print:divide-slate-200">
                {loadingData ? (
                  <tr>
                    <td colSpan={9} className="p-8 text-center text-slate-400">
                      Memuat data transaksi dari Google Sheets...
                    </td>
                  </tr>
                ) : filteredTransaksi.length > 0 ? (
                  filteredTransaksi.map((item, idx) => {
                    const closed = isTxClosed(item);
                    const periodeLabel =
                      item.periode ||
                      (item.tanggal ? String(item.tanggal).split("T")[0].slice(0, 7) : "-");
                    const posLabel = normalizePosDanaLabel(item.kategori);
                    const akunLabel = normalizeAkunLabel(item.akun);

                    return (
                      <tr
                        key={`${item.id_transaksi || "tx"}-${idx}`}
                        className="hover:bg-slate-50 transition"
                      >
                        <td className="p-3 font-mono font-semibold text-emerald-700 whitespace-nowrap">
                          {item.id_transaksi || "-"}
                        </td>
                        <td className="p-3 whitespace-nowrap">
                          {item.tanggal ? String(item.tanggal).split("T")[0] : "-"}
                        </td>
                        <td className="p-3 whitespace-nowrap">
                          <div className="flex items-center gap-1.5">
                            <span className="font-mono text-[11px] text-slate-700">
                              {periodeLabel}
                            </span>
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                closed
                                  ? "bg-slate-800 text-white"
                                  : "bg-emerald-100 text-emerald-800"
                              }`}
                            >
                              {closed ? "CLOSED" : "OPEN"}
                            </span>
                          </div>
                        </td>
                        <td className="p-3">
                          <div className="font-medium text-slate-800">{item.keterangan || "-"}</div>
                          <span className="inline-block mt-0.5 text-[10px] font-medium text-slate-500">
                            Pos: {posLabel}
                          </span>
                        </td>
                        <td className="p-3 whitespace-nowrap">
                          <span
                            className={`px-2 py-0.5 rounded-md text-[10px] font-semibold ${
                              akunLabel === "Bank / QRIS"
                                ? "bg-sky-50 text-sky-800 border border-sky-200"
                                : "bg-amber-50 text-amber-800 border border-amber-200"
                            }`}
                          >
                            {akunLabel}
                          </span>
                        </td>
                        <td className="p-3 whitespace-nowrap">
                          <span
                            className={`px-2.5 py-1 rounded-full font-semibold text-[10px] print:px-0 print:py-0 print:bg-transparent ${
                              String(item.jenis).toLowerCase().includes("masuk")
                                ? "bg-emerald-100 text-emerald-800 print:text-emerald-800"
                                : "bg-rose-100 text-rose-800 print:text-rose-700"
                            }`}
                          >
                            {item.jenis || "Masuk"}
                          </span>
                        </td>
                        <td className="p-3 whitespace-nowrap">
                          {item.bukti_url ? (
                            <>
                              <button
                                type="button"
                                onClick={() =>
                                  setViewingNota({
                                    url: String(item.bukti_url),
                                    title: String(item.keterangan || "Bukti Nota"),
                                    id: String(item.id_transaksi || "-"),
                                  })
                                }
                                className="print:hidden px-2.5 py-1 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-[#047857] border border-emerald-200 text-[11px] font-semibold transition"
                              >
                                🧾 Lihat Nota
                              </button>
                              <span className="hidden print:inline text-[11px] font-medium text-slate-700">
                                Terlampir
                              </span>
                            </>
                          ) : (
                            <span className="text-[11px] text-slate-400">-</span>
                          )}
                        </td>
                        <td className="p-3 text-right font-bold text-slate-800 whitespace-nowrap">
                          Rp {Number(item.nominal || 0).toLocaleString("id-ID")}
                        </td>
                        <td className="print:hidden p-3 text-center space-x-2 whitespace-nowrap">
                          {closed ? (
                            <span className="text-[11px] font-semibold text-slate-400">
                              🔒 Terkunci
                            </span>
                          ) : (
                            <>
                              <button
                                type="button"
                                onClick={() => handleOpenEditModal(item)}
                                className="px-3 py-1.5 bg-amber-500 hover:bg-amber-600 text-white rounded-lg text-xs font-semibold transition shadow-sm"
                              >
                                Edit
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDelete(item)}
                                className="px-3 py-1.5 bg-rose-600 hover:bg-rose-700 text-white rounded-lg text-xs font-semibold transition shadow-sm"
                              >
                                Hapus
                              </button>
                            </>
                          )}
                        </td>
                      </tr>
                    );
                  })
                ) : (
                  <tr>
                    <td colSpan={9} className="p-8 text-center text-slate-400">
                      Tidak ada data transaksi.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          <div className="hidden print:grid grid-cols-2 gap-12 pt-8 mt-6 border-t border-slate-200 text-xs text-slate-700">
            <div className="text-center">
              <div>
                <p className="font-semibold text-slate-800">Bendahara Kas</p>
                <p className="text-[10px] text-slate-500">{namaMasjidJudul}</p>
              </div>
              <div className="mt-14 border-t border-slate-400 w-48 mx-auto pt-1 text-xs font-semibold text-slate-800">
                {namaBendahara || "( ................................. )"}
              </div>
            </div>

            <div className="text-center">
              <div>
                <p className="font-semibold text-slate-800">Ketua Takmir / DKM</p>
                <p className="text-[10px] text-slate-500">{namaMasjidJudul}</p>
              </div>
              <div className="mt-14 border-t border-slate-400 w-48 mx-auto pt-1 text-xs font-semibold text-slate-800">
                {namaKetuaDkm || "( ................................. )"}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* MODAL EDIT */}
      {editingTx && (
        <div className="print:hidden fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4 overflow-y-auto">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl border border-slate-100 text-slate-800 my-auto">
            <h3 className="text-lg font-bold text-[#0b1c30] mb-1">Edit Transaksi</h3>
            <p className="text-xs text-slate-500 mb-4 font-mono">ID: {editingTx.id_transaksi}</p>

            <form onSubmit={handleSaveEdit} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Tanggal</label>
                <input
                  type="date"
                  value={editingTx.tanggal ? String(editingTx.tanggal).split("T")[0] : ""}
                  onChange={(e) => setEditingTx({ ...editingTx, tanggal: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  required
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Pos Dana (ISAK 35)
                  </label>
                  <select
                    value={editingTx.kategori || "Operasional & Infak Umum"}
                    onChange={(e) => setEditingTx({ ...editingTx, kategori: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                  >
                    {POS_DANA_OPTIONS.map((opt) => (
                      <option key={opt} value={opt}>
                        {opt}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Akun Kas / Simpanan
                  </label>
                  <select
                    value={editingTx.akun || "Tunai / Brankas"}
                    onChange={(e) => setEditingTx({ ...editingTx, akun: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                  >
                    {AKUN_KAS_OPTIONS.map((opt) => (
                      <option key={opt} value={opt}>
                        {opt}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Keterangan</label>
                <input
                  type="text"
                  value={editingTx.keterangan || ""}
                  onChange={(e) => setEditingTx({ ...editingTx, keterangan: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  required
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Jenis</label>
                  <select
                    value={editingTx.jenis || "masuk"}
                    onChange={(e) => setEditingTx({ ...editingTx, jenis: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                  >
                    <option value="masuk">Masuk</option>
                    <option value="keluar">Keluar</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Nominal (Rp)
                  </label>
                  <input
                    type="number"
                    value={editingTx.nominal || 0}
                    onChange={(e) =>
                      setEditingTx({ ...editingTx, nominal: Number(e.target.value) })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                    required
                  />
                </div>
              </div>

              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <label className="block text-xs font-semibold text-slate-700">
                    Bukti / Foto Nota
                  </label>
                  {activeEditNotaUrl && (
                    <button
                      type="button"
                      onClick={handleClearEditNota}
                      className="text-[11px] font-semibold text-rose-600 hover:text-rose-700"
                    >
                      {editNotaPreview ? "Batalkan Foto Baru" : "Hapus Nota"}
                    </button>
                  )}
                </div>

                <input
                  ref={editCameraInputRef}
                  type="file"
                  accept="image/*"
                  capture="environment"
                  onChange={handleEditNotaSelected}
                  className="hidden"
                />
                <input
                  ref={editGalleryInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handleEditNotaSelected}
                  className="hidden"
                />

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    disabled={processingEditNota}
                    onClick={() => editCameraInputRef.current?.click()}
                    className="py-2 px-3 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-[#047857] border border-emerald-200 text-xs font-semibold transition flex items-center justify-center gap-1.5 disabled:opacity-50"
                  >
                    <span>📷</span>
                    <span>Jepret Kamera</span>
                  </button>
                  <button
                    type="button"
                    disabled={processingEditNota}
                    onClick={() => editGalleryInputRef.current?.click()}
                    className="py-2 px-3 rounded-xl bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 text-xs font-semibold transition flex items-center justify-center gap-1.5 disabled:opacity-50"
                  >
                    <span>🖼️</span>
                    <span>Upload Nota</span>
                  </button>
                </div>

                {processingEditNota && (
                  <p className="text-[11px] text-emerald-700 font-medium">
                    Mengompresi foto nota baru...
                  </p>
                )}

                {activeEditNotaUrl ? (
                  <div className="flex items-center gap-3 pt-1">
                    <img
                      src={activeEditNotaUrl}
                      alt="Preview Foto Nota"
                      className="w-14 h-14 object-cover rounded-lg border border-slate-300 bg-white shrink-0"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-semibold text-slate-800 truncate">
                        {editNotaPreview
                          ? editNotaName || "Foto Nota Pengganti"
                          : "Nota Tersimpan Saat Ini"}
                      </p>
                      <p className="text-[11px] text-emerald-700">
                        {editNotaPreview
                          ? "Akan menggantikan nota lama saat disimpan."
                          : "Klik Jepret Kamera / Upload Nota jika ingin mengganti."}
                      </p>
                    </div>
                  </div>
                ) : (
                  <p className="text-[11px] text-slate-500">
                    {editHapusBukti
                      ? "Nota akan dihapus dari transaksi ini saat disimpan."
                      : "Belum ada foto nota terlampir pada transaksi ini."}
                  </p>
                )}
              </div>

              <div className="flex justify-end gap-2 pt-4 border-t border-slate-100">
                <button
                  type="button"
                  onClick={handleCloseEditModal}
                  className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-medium transition"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={savingEdit || processingEditNota}
                  className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold transition disabled:opacity-50"
                >
                  {savingEdit
                    ? "Menyimpan..."
                    : processingEditNota
                    ? "Memproses Nota..."
                    : "Simpan Perubahan"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL LIHAT FOTO NOTA */}
      {viewingNota && (
        <div
          className="print:hidden fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4"
          onClick={() => setViewingNota(null)}
        >
          <div
            className="bg-white rounded-3xl max-w-lg w-full p-6 shadow-2xl border border-slate-100 text-slate-800 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-[11px] font-mono text-emerald-700 font-semibold">
                  ID: {viewingNota.id}
                </p>
                <h3 className="text-base font-bold text-[#0b1c30]">{viewingNota.title}</h3>
              </div>
              <button
                type="button"
                onClick={() => setViewingNota(null)}
                className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-600 text-xs font-semibold"
              >
                ✕ Tutup
              </button>
            </div>

            <div className="rounded-2xl bg-slate-50 border border-slate-200 p-2 max-h-[65vh] overflow-auto flex items-center justify-center">
              <img
                src={viewingNota.url}
                alt={`Bukti Nota ${viewingNota.title}`}
                className="max-w-full h-auto rounded-xl object-contain"
              />
            </div>

            <div className="flex justify-end gap-2">
              <a
                href={viewingNota.url}
                target="_blank"
                rel="noopener noreferrer"
                className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold transition"
              >
                Buka Gambar Penuh ↗
              </a>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
