"use client";

import { useState, useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { clearImarohCache, fetchImarohData } from "@/lib/api";
import {
  normalizeDateIso,
  normalizeJenisKas,
  normalizePeriode,
  parseNominal,
} from "@/lib/kas-parser";
import AdminGuideBanner from "@/components/admin/AdminGuideBanner";
import KasQrisShareActions from "@/components/KasQrisShareActions";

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
  "Program Khusus — Qurban",
  "Program Khusus — PHBI",
  "Program Khusus — Kajian & Syiar",
] as const;

type PosDanaName = (typeof POS_DANA_OPTIONS)[number];
type TagChip = { label: string; tag: string };

const POS_DANA_META: Record<
  PosDanaName,
  {
    sifat: "Tanpa Pembatasan" | "Dana Terikat";
    placeholderMasuk: string;
    placeholderKeluar: string;
    chipsMasuk: TagChip[];
    chipsKeluar: TagChip[];
  }
> = {
  "Operasional & Infak Umum": {
    sifat: "Tanpa Pembatasan",
    placeholderMasuk: "Contoh: Infak Kotak Jumat / Infak Hamba Allah",
    placeholderKeluar: "Contoh: Pembayaran Listrik PLN / Air PDAM / Kebersihan",
    chipsMasuk: [
      { label: "+ Infak Jumat", tag: "Infak Kotak Jumat" },
      { label: "+ Infak Harian", tag: "Infak Hamba Allah" },
    ],
    chipsKeluar: [
      { label: "+ Listrik & Air", tag: "Pembayaran Listrik & Air Masjid" },
      { label: "+ Kebersihan", tag: "Perlengkapan & Kebersihan Masjid" },
    ],
  },
  "Pembangunan & Renovasi": {
    sifat: "Dana Terikat",
    placeholderMasuk: "Contoh: Donasi Paving Halaman / Wakaf Material",
    placeholderKeluar: "Contoh: Belanja Semen & Pasir / Upah Tukang Kanopi",
    chipsMasuk: [
      { label: "+ Donasi Fisik", tag: "Donasi Pembangunan Masjid" },
      { label: "+ Wakaf Bahan", tag: "Wakaf Material Bangunan" },
    ],
    chipsKeluar: [
      { label: "+ Material", tag: "Belanja Material Bangunan" },
      { label: "+ Upah Tukang", tag: "Upah Tukang Renovasi" },
    ],
  },
  "Sosial, Yatim & Dhuafa": {
    sifat: "Dana Terikat",
    placeholderMasuk: "Contoh: Donasi Santunan Yatim / Infak Peduli Dhuafa",
    placeholderKeluar: "Contoh: Santunan Anak Yatim / Paket Sembako Dhuafa",
    chipsMasuk: [
      { label: "+ Donasi Yatim", tag: "Donasi Santunan Anak Yatim" },
      { label: "+ Donasi Dhuafa", tag: "Infak Peduli Dhuafa" },
    ],
    chipsKeluar: [
      { label: "+ [Yatim]", tag: "[Yatim] Santunan Anak Yatim" },
      { label: "+ [Dhuafa]", tag: "[Dhuafa] Paket Sembako Dhuafa" },
    ],
  },
  "Program Khusus — Qurban": {
    sifat: "Dana Terikat",
    placeholderMasuk: "Contoh: Iuran Patungan Sapi Qurban / Infak Operasional Qurban",
    placeholderKeluar: "Contoh: Pelunasan Hewan Qurban / Kemasan & Peralatan Sembelih",
    chipsMasuk: [
      { label: "+ [Qurban]", tag: "[Qurban] Tabungan / Iuran Qurban" },
      { label: "+ Ops Qurban", tag: "[Qurban] Infak Operasional Qurban" },
    ],
    chipsKeluar: [
      { label: "+ [Qurban]", tag: "[Qurban] Hewan & Operasional Qurban" },
      { label: "+ Distribusi", tag: "[Qurban] Pengemasan & Penyaluran" },
    ],
  },
  "Program Khusus — PHBI": {
    sifat: "Dana Terikat",
    placeholderMasuk: "Contoh: Donasi Peringatan Isra Mi'raj / Ramadhan",
    placeholderKeluar: "Contoh: Konsumsi Jamaah PHBI / Perlengkapan & Dekorasi",
    chipsMasuk: [
      { label: "+ [PHBI]", tag: "[PHBI] Donasi Kegiatan PHBI" },
      { label: "+ Ramadhan", tag: "[PHBI] Syiar & Buka Puasa Ramadhan" },
    ],
    chipsKeluar: [
      { label: "+ [PHBI]", tag: "[PHBI] Konsumsi & Perlengkapan Acara" },
      { label: "+ Penceramah", tag: "[PHBI] Bisyarah & Undangan" },
    ],
  },
  "Program Khusus — Kajian & Syiar": {
    sifat: "Dana Terikat",
    placeholderMasuk: "Contoh: Infak Kajian Akbar / Donasi Syiar Masjid",
    placeholderKeluar: "Contoh: Bisyarah Ustadz / Konsumsi Kajian Rutin",
    chipsMasuk: [
      { label: "+ [Kajian]", tag: "[Kajian] Infak Majelis Ilmu" },
      { label: "+ [Syiar]", tag: "[Syiar] Dukungan Program Syiar" },
    ],
    chipsKeluar: [
      { label: "+ [Kajian]", tag: "[Kajian] Konsumsi & Perlengkapan" },
      { label: "+ Bisyarah", tag: "[Kajian] Bisyarah Pemateri" },
    ],
  },
};

const AKUN_KAS_OPTIONS = ["Tunai / Brankas", "Bank / QRIS"];

function normalizePosDanaLabel(rawKategori: unknown, keteranganHint = ""): PosDanaName {
  const val = String(rawKategori ?? "").trim();
  if ((POS_DANA_OPTIONS as readonly string[]).includes(val)) {
    return val as PosDanaName;
  }

  const combined = `${val} ${keteranganHint}`.toLowerCase();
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

function normalizeAkunLabel(rawAkun: unknown, keteranganHint = ""): string {
  const val = String(rawAkun ?? "").trim().toLowerCase();
  if (
    val.includes("bank") ||
    val.includes("qris") ||
    val.includes("transfer") ||
    val.includes("rekening")
  ) {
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

function isVoidedTx(item: Transaction): boolean {
  const status = String(item.status_buku || "").trim().toUpperCase();
  const ket = String(item.keterangan || "").trim().toUpperCase();
  return status === "VOID" || ket.startsWith("[VOID]");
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
      periode?: string;
    };
    err.code = data.code;
    err.periode = data.periode;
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
  const restoreTitleTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const originalTitleRef = useRef<string | null>(null);

  const [jenis, setJenis] = useState("masuk");
  const [tanggalInput, setTanggalInput] = useState("");
  const [kategoriInput, setKategoriInput] = useState<PosDanaName>("Operasional & Infak Umum");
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

  // State Tanda Tangan & Kolom Status Buku saat Cetak Laporan
  const [showTtdBendahara, setShowTtdBendahara] = useState(false);
  const [showTtdKetua, setShowTtdKetua] = useState(false);
  const [showPeriodeInPrint, setShowPeriodeInPrint] = useState(false);

  // State Modal Reklasifikasi Antar-Pos ISAK 35
  const [showReclassModal, setShowReclassModal] = useState(false);
  const [reclassTanggal, setReclassTanggal] = useState("");
  const [reclassPosAsal, setReclassPosAsal] = useState<PosDanaName>("Program Khusus — PHBI");
  const [reclassPosTujuan, setReclassPosTujuan] = useState<PosDanaName>(
    "Operasional & Infak Umum"
  );
  const [reclassAkun, setReclassAkun] = useState("Tunai / Brankas");
  const [reclassNominal, setReclassNominal] = useState("");
  const [reclassAlasan, setReclassAlasan] = useState("");
  const [savingReclass, setSavingReclass] = useState(false);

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
  const [filterStatus, setFilterStatus] = useState("semua");
  const [showVoid, setShowVoid] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [visibleCount, setVisibleCount] = useState(20);
  const [isPrinting, setIsPrinting] = useState(false);

  // State untuk Modal VOID Transaksi & Hapus Permanen VOID
  const [voidingTx, setVoidingTx] = useState<Transaction | null>(null);
  const [voidAlasan, setVoidAlasan] = useState("");
  const [savingVoid, setSavingVoid] = useState(false);
  const [deletingVoidTx, setDeletingVoidTx] = useState<Transaction | null>(null);
  const [deletingVoidLoading, setDeletingVoidLoading] = useState(false);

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
      "Program Khusus — Qurban": 0,
      "Program Khusus — PHBI": 0,
      "Program Khusus — Kajian & Syiar": 0,
    } as Record<string, number>,
  });

  const GOOGLE_SHEETS_URL =
    "https://docs.google.com/spreadsheets/d/1v4ckXNCDzC749ecoLLaaAch4Fbfw7bWr6tirfYgYMfw/edit?gid=495665806#gid=495665806";

  const isTxClosed = (item: Transaction): boolean => {
    const statusBuku = String(item.status_buku || "").toUpperCase();
    if (statusBuku === "CLOSED") return true;

    const txPeriode = normalizePeriode(item.periode, item.tanggal);
    if (!txPeriode) return false;

    const matchedPeriode = periodes.find((p) => p.periode === txPeriode);
    return String(matchedPeriode?.status || "").toUpperCase() === "CLOSED";
  };

  const handleJenisChange = (nextJenis: string) => {
    setJenis(nextJenis);
    const trimmedKet = keterangan.trim();
    if (nextJenis === "keluar" && /^infak\b/i.test(trimmedKet)) {
      setKeterangan("");
    } else if (nextJenis === "masuk" && /^pembayaran\b/i.test(trimmedKet)) {
      setKeterangan("");
    }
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
      clearImarohCache("all");
      const [result, kasRes]: [any, any] = await Promise.all([
        fetchImarohData("all", { forceRefresh: true }).catch(() => null),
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
        const normalizedPeriodes: PeriodeRecord[] = Array.isArray(kasRes.periodes)
          ? kasRes.periodes.map((p: PeriodeRecord) => ({
              ...p,
              periode: normalizePeriode(p.periode) || String(p.periode || ""),
              tgl_tutup: p.tgl_tutup ? normalizeDateIso(p.tgl_tutup, { fallbackToday: false }) : "",
            }))
          : [];
        const normalizedActivePeriode: PeriodeRecord | null = kasRes.activePeriode
          ? {
              ...kasRes.activePeriode,
              periode:
                normalizePeriode(kasRes.activePeriode.periode) ||
                String(kasRes.activePeriode.periode || ""),
              tgl_tutup: kasRes.activePeriode.tgl_tutup
                ? normalizeDateIso(kasRes.activePeriode.tgl_tutup, { fallbackToday: false })
                : "",
            }
          : null;
        setActivePeriode(normalizedActivePeriode);
        setPeriodes(normalizedPeriodes);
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

        const itemVoided = isVoidedTx(item);
        const parsedNominal = Math.abs(parseNominal(item.nominal ?? 0));
        const mergedNominal = itemVoided
          ? 0
          : parsedNominal !== 0
          ? parsedNominal
          : Math.abs(parseNominal(alt?.nominal ?? meta?.nominal ?? 0));

        const mergedTanggal = normalizeDateIso(item.tanggal ?? alt?.tanggal ?? "", {
          fallbackToday: false,
          periodeHint: item.periode || alt?.periode || originalId,
        });
        const tanggalClean = mergedTanggal ? mergedTanggal.split("T")[0] : "";
        const computedPeriode = normalizePeriode(item.periode || alt?.periode, mergedTanggal);
        const mergedStatusBuku = String(
          item.status_buku || alt?.status_buku || "OPEN"
        ).toUpperCase();
        const mergedCatatanAudit = String(
          item.catatan_audit || alt?.catatan_audit || ""
        );
        const mergedBuktiUrl = String(item.bukti_url || alt?.bukti_url || "");
        const mergedJenis = normalizeJenisKas(item.jenis || alt?.jenis || "Masuk");
        const mergedKeterangan = String(item.keterangan || alt?.keterangan || "");
        const mergedKategori = normalizePosDanaLabel(
          item.kategori || alt?.kategori || "Operasional & Infak Umum",
          mergedKeterangan
        );
        const mergedAkun = normalizeAkunLabel(
          item.akun || alt?.akun || "",
          mergedKeterangan
        );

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
        "Program Khusus — Qurban": 0,
        "Program Khusus — PHBI": 0,
        "Program Khusus — Kajian & Syiar": 0,
      };

      formattedData.forEach((item: Transaction) => {
        if (isVoidedTx(item)) return;

        const nominalVal = Math.abs(parseNominal(item.nominal || 0));
        const isMasuk = normalizeJenisKas(item.jenis) === "Masuk";
        const signed = isMasuk ? nominalVal : -nominalVal;

        if (isMasuk) {
          totalMasuk += nominalVal;
        } else {
          totalKeluar += nominalVal;
        }

        const akunNorm = normalizeAkunLabel(item.akun, String(item.keterangan || ""));
        if (akunNorm === "Bank / QRIS") {
          saldoBank += signed;
        } else {
          saldoTunai += signed;
        }

        const posNorm = normalizePosDanaLabel(item.kategori, String(item.keterangan || ""));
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
    const today = getTodayJakartaIso();
    setTanggalInput((prev) => prev || today);
    setReclassTanggal((prev) => prev || today);
    loadDataKas();
  }, []);

  useEffect(() => {
    const onBeforePrint = () => setIsPrinting(true);
    const onAfterPrint = () => {
      if (restoreTitleTimerRef.current) {
        clearTimeout(restoreTitleTimerRef.current);
        restoreTitleTimerRef.current = null;
      }
      if (originalTitleRef.current !== null) {
        document.title = originalTitleRef.current;
        originalTitleRef.current = null;
      }
      setIsPrinting(false);
    };
    window.addEventListener("beforeprint", onBeforePrint);
    window.addEventListener("afterprint", onAfterPrint);
    return () => {
      window.removeEventListener("beforeprint", onBeforePrint);
      window.removeEventListener("afterprint", onAfterPrint);
      if (restoreTitleTimerRef.current) {
        clearTimeout(restoreTitleTimerRef.current);
        restoreTitleTimerRef.current = null;
      }
      if (originalTitleRef.current !== null) {
        document.title = originalTitleRef.current;
        originalTitleRef.current = null;
      }
    };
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
    if (isVoidedTx(item)) {
      alert("Transaksi yang sudah dibatalkan (VOID) tidak dapat diedit.");
      return;
    }
    const normalizedTanggal = normalizeDateIso(item.tanggal, {
      fallbackToday: true,
      periodeHint: item.periode || item.id_transaksi,
    });
    const normalizedPeriode = normalizePeriode(item.periode, normalizedTanggal);
    setEditingTx({
      ...item,
      tanggal: normalizedTanggal,
      periode: normalizedPeriode,
      nominal: Math.abs(parseNominal(item.nominal)),
      jenis: String(item.jenis || "").toLowerCase().includes("keluar") ? "keluar" : "masuk",
      kategori: normalizePosDanaLabel(item.kategori, String(item.keterangan || "")),
      akun: normalizeAkunLabel(item.akun, String(item.keterangan || "")),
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

    const nilaiNominal = Math.abs(parseNominal(nominal));
    const ket = keterangan.trim();
    const tanggal = normalizeDateIso(tanggalInput || getTodayJakartaIso(), {
      fallbackToday: true,
    });

    if (
      !/^\d{4}-\d{2}-\d{2}$/.test(tanggal) ||
      !ket ||
      !Number.isFinite(nilaiNominal) ||
      nilaiNominal <= 0
    ) {
      alert("Isi tanggal, keterangan, dan nominal yang lebih besar dari 0.");
      return;
    }

    const jenisNormalized = jenis === "keluar" ? "Keluar" : "Masuk";

    if (jenisNormalized === "Keluar" && /^infak\b/i.test(ket)) {
      const okKet = confirm(
        `Uraian diawali kata "${ket.split(" ")[0]}" pada transaksi Kas Keluar. Yakin uraian pengeluaran ini sudah benar?`
      );
      if (!okKet) return;
    }

    if (jenisNormalized === "Keluar") {
      const saldoPos = kpi.posSaldo[kategoriInput] ?? 0;
      const saldoAkun = akunInput === "Bank / QRIS" ? kpi.saldoBank : kpi.saldoTunai;

      if (nilaiNominal > saldoPos) {
        alert(
          `Ditolak (Kaidah ISAK 35):\nSaldo Pos "${kategoriInput}" saat ini Rp ${saldoPos.toLocaleString(
            "id-ID"
          )}, tidak cukup untuk pengeluaran Rp ${nilaiNominal.toLocaleString(
            "id-ID"
          )}.\n\nGunakan fitur "Reklasifikasi Pos" jika ada pengalihan dana resmi.`
        );
        return;
      }

      if (nilaiNominal > saldoAkun) {
        alert(
          `Ditolak (Rekonsiliasi Akun):\nSaldo Akun "${akunInput}" saat ini Rp ${saldoAkun.toLocaleString(
            "id-ID"
          )}, tidak cukup untuk pengeluaran Rp ${nilaiNominal.toLocaleString("id-ID")}.`
        );
        return;
      }
    }

    const periodeTanggal = normalizePeriode(tanggal.slice(0, 7), tanggal, {
      fallbackToday: true,
    });
    const activePeriodeNorm = activePeriode?.periode
      ? normalizePeriode(activePeriode.periode, tanggal)
      : "";
    const targetPeriode =
      activePeriodeNorm && periodeTanggal === activePeriodeNorm
        ? activePeriodeNorm
        : periodeTanggal;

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

      const payload = {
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
      };

      let res: Awaited<ReturnType<typeof postKasAction>>;
      try {
        res = await postKasAction(payload);
      } catch (err) {
        const errWithCode = err as Error & { code?: string; periode?: string };
        if (errWithCode?.code === "PERIOD_CLOSED") {
          const okRoll = confirm(
            `${errWithCode.message}\n\nIngin mencatatnya sebagai transaksi susulan pada periode OPEN yang aktif saat ini?`
          );
          if (!okRoll) return;
          res = await postKasAction({
            ...payload,
            allowRollForwardIfClosed: true,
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

  const handleSaveReclass = async (e: React.FormEvent) => {
    e.preventDefault();

    const nom = Math.abs(parseNominal(reclassNominal));
    const alasan = reclassAlasan.trim();
    const tgl = normalizeDateIso(reclassTanggal || getTodayJakartaIso(), {
      fallbackToday: true,
    });

    if (reclassPosAsal === reclassPosTujuan) {
      alert("Pos Dana asal dan Pos Dana tujuan tidak boleh sama.");
      return;
    }
    if (!Number.isFinite(nom) || nom <= 0) {
      alert("Nominal reklasifikasi harus lebih besar dari 0.");
      return;
    }
    if (alasan.length < 6) {
      alert("Isi dasar keputusan / musyawarah takmir minimal 6 karakter.");
      return;
    }

    const saldoAsal = kpi.posSaldo[reclassPosAsal] ?? 0;
    if (nom > saldoAsal) {
      alert(
        `Saldo Pos "${reclassPosAsal}" hanya Rp ${saldoAsal.toLocaleString(
          "id-ID"
        )}, tidak mencukupi untuk dialihkan sebesar Rp ${nom.toLocaleString("id-ID")}.`
      );
      return;
    }

    const saldoAkunReclass = reclassAkun === "Bank / QRIS" ? kpi.saldoBank : kpi.saldoTunai;
    if (nom > saldoAkunReclass) {
      alert(
        `Saldo Akun "${reclassAkun}" hanya Rp ${saldoAkunReclass.toLocaleString(
          "id-ID"
        )}, tidak mencukupi untuk reklasifikasi sebesar Rp ${nom.toLocaleString("id-ID")}.`
      );
      return;
    }

    setSavingReclass(true);
    try {
      const periodeTanggal = normalizePeriode(tgl.slice(0, 7), tgl, {
        fallbackToday: true,
      });
      const activePeriodeNorm = activePeriode?.periode
        ? normalizePeriode(activePeriode.periode, tgl)
        : "";
      const targetPeriode =
        activePeriodeNorm && periodeTanggal === activePeriodeNorm
          ? activePeriodeNorm
          : periodeTanggal;

      const res = await postKasAction({
        action: "RECLASSIFY_POS",
        tanggal: tgl,
        pos_asal: reclassPosAsal,
        pos_tujuan: reclassPosTujuan,
        akun: reclassAkun,
        nominal: nom,
        alasan,
        pencatat: pencatatAktif,
        periode: targetPeriode,
      });

      alert(res.message || "Reklasifikasi antar-pos ISAK 35 berhasil dicatat.");
      setShowReclassModal(false);
      setReclassNominal("");
      setReclassAlasan("");
      await loadDataKas();
    } catch (err) {
      console.error("Gagal reklasifikasi pos:", err);
      alert(err instanceof Error ? err.message : "Gagal mencatat reklasifikasi pos.");
    } finally {
      setSavingReclass(false);
    }
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingTx) return;

    if (processingEditNota) {
      alert("Tunggu sebentar, foto nota baru sedang diproses...");
      return;
    }

    const tanggalClean = normalizeDateIso(editingTx.tanggal, { fallbackToday: false });
    const ketClean = String(editingTx.keterangan || "").trim();
    const jenisNormalized = editingTx.jenis === "keluar" ? "Keluar" : "Masuk";
    const kategoriNormalized = normalizePosDanaLabel(editingTx.kategori, ketClean);
    const akunNormalized = normalizeAkunLabel(editingTx.akun, ketClean);
    const nominalNum = Math.abs(parseNominal(editingTx.nominal));

    if (
      !/^\d{4}-\d{2}-\d{2}$/.test(tanggalClean) ||
      !ketClean ||
      !Number.isFinite(nominalNum) ||
      nominalNum <= 0
    ) {
      alert("Isi tanggal, keterangan, dan nominal yang lebih besar dari 0.");
      return;
    }

    if (jenisNormalized === "Keluar" && /^infak\b/i.test(ketClean)) {
      const okKet = confirm(
        `Uraian diawali kata "${ketClean.split(" ")[0]}" pada transaksi Kas Keluar. Yakin uraian pengeluaran ini sudah benar?`
      );
      if (!okKet) return;
    }

    const originalTx = transaksiList.find((tx) => tx.id_transaksi === editingTx.id_transaksi);

    if (jenisNormalized === "Keluar") {
      let availablePos = kpi.posSaldo[kategoriNormalized] ?? 0;
      let availableAkun = akunNormalized === "Bank / QRIS" ? kpi.saldoBank : kpi.saldoTunai;

      if (originalTx && !isVoidedTx(originalTx)) {
        const origNominal = Math.abs(parseNominal(originalTx.nominal || 0));
        const origIsKeluar = String(originalTx.jenis || "").toLowerCase().includes("keluar");
        const origPos = normalizePosDanaLabel(
          originalTx.kategori,
          String(originalTx.keterangan || "")
        );
        const origAkun = normalizeAkunLabel(
          originalTx.akun,
          String(originalTx.keterangan || "")
        );
        const origSigned = origIsKeluar ? -origNominal : origNominal;

        if (origPos === kategoriNormalized) {
          availablePos -= origSigned;
        }
        if (origAkun === akunNormalized) {
          availableAkun -= origSigned;
        }
      }

      if (nominalNum > availablePos) {
        alert(
          `Ditolak (Kaidah ISAK 35):\nSisa saldo Pos "${kategoriNormalized}" (Rp ${availablePos.toLocaleString(
            "id-ID"
          )}) tidak cukup untuk pengeluaran Rp ${nominalNum.toLocaleString("id-ID")}.`
        );
        return;
      }

      if (nominalNum > availableAkun) {
        alert(
          `Ditolak (Rekonsiliasi Akun):\nSisa saldo Akun "${akunNormalized}" (Rp ${availableAkun.toLocaleString(
            "id-ID"
          )}) tidak cukup untuk pengeluaran Rp ${nominalNum.toLocaleString("id-ID")}.`
        );
        return;
      }
    }

    setSavingEdit(true);
    try {
      let updatedBuktiUrl: string | undefined = undefined;
      if (editNotaPreview) {
        const uploadRes = await postImarohAction({
          action: "uploadNotaOnly",
          bukti_base64: editNotaPreview,
          tanggal: tanggalClean,
          keterangan: ketClean,
        });
        updatedBuktiUrl = String(uploadRes.bukti_url || "");
      }

      const originalTanggal = originalTx
        ? normalizeDateIso(originalTx.tanggal, { fallbackToday: false })
        : "";
      const tanggalBerubah = Boolean(originalTanggal && tanggalClean !== originalTanggal);
      const periodeClean =
        !tanggalBerubah && editingTx.periode
          ? normalizePeriode(editingTx.periode, tanggalClean, { fallbackToday: true })
          : normalizePeriode(tanggalClean.slice(0, 7), tanggalClean, { fallbackToday: true });

      await postKasAction({
        action: "UPDATE_TRANSACTION",
        id_transaksi: editingTx.id_transaksi,
        tanggal: tanggalClean,
        periode: periodeClean,
        keterangan: ketClean,
        jenis: jenisNormalized,
        kategori: kategoriNormalized,
        akun: akunNormalized,
        nominal: nominalNum,
        pencatat: pencatatAktif,
        bukti_url: updatedBuktiUrl,
        hapus_bukti: editHapusBukti,
      });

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

  const handleOpenVoidModal = (item: Transaction) => {
    if (isTxClosed(item)) {
      alert("Transaksi pada periode CLOSED tidak dapat dihapus/dibatalkan.");
      return;
    }
    if (isVoidedTx(item)) {
      alert("Transaksi ini sudah dihapus/dibatalkan (VOID).");
      return;
    }
    setVoidingTx(item);
    setVoidAlasan("");
  };

  const handleCloseVoidModal = () => {
    if (savingVoid) return;
    setVoidingTx(null);
    setVoidAlasan("");
  };

  const handleConfirmVoid = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!voidingTx) return;

    const id_transaksi = String(voidingTx.id_transaksi || "").trim();
    const alasanClean = voidAlasan.trim();
    if (alasanClean.length < 5) {
      alert("Alasan penghapusan/pembatalan wajib diisi minimal 5 karakter.");
      return;
    }

    setSavingVoid(true);
    try {
      const res = await postKasAction({
        action: "VOID_TRANSACTION",
        id_transaksi,
        alasan: alasanClean,
        pencatat: pencatatAktif,
      });

      alert(res.message || "Transaksi kas berhasil dihapus/dibatalkan (VOID).");
      setVoidingTx(null);
      setVoidAlasan("");
      await loadDataKas();
    } catch (error) {
      console.error("Gagal menghapus transaksi:", error);
      alert(error instanceof Error ? error.message : "Gagal menghapus transaksi.");
    } finally {
      setSavingVoid(false);
    }
  };

  const handleOpenDeleteVoidModal = (item: Transaction) => {
    if (isTxClosed(item)) {
      alert("Transaksi pada periode CLOSED terkunci dan tidak dapat dihapus permanen.");
      return;
    }
    if (!isVoidedTx(item)) {
      alert("Hanya transaksi yang sudah berstatus VOID yang dapat dihapus permanen.");
      return;
    }
    setDeletingVoidTx(item);
  };

  const handleCloseDeleteVoidModal = () => {
    if (deletingVoidLoading) return;
    setDeletingVoidTx(null);
  };

  const handleConfirmDeleteVoid = async () => {
    if (!deletingVoidTx) return;
    const id_transaksi = String(deletingVoidTx.id_transaksi || "").trim();
    if (!id_transaksi) return;

    setDeletingVoidLoading(true);
    try {
      const res = await postKasAction({
        action: "DELETE_VOID_TRANSACTION",
        id_transaksi,
      });
      alert(res.message || `Baris VOID ${id_transaksi} berhasil dihapus permanen.`);
      setDeletingVoidTx(null);
      await loadDataKas();
    } catch (error) {
      console.error("Gagal menghapus permanen baris VOID:", error);
      alert(
        error instanceof Error
          ? error.message
          : "Gagal menghapus permanen baris transaksi VOID."
      );
    } finally {
      setDeletingVoidLoading(false);
    }
  };

  const voidCount = transaksiList.filter((item) => isVoidedTx(item)).length;
  const isVoidVisible = showVoid || filterStatus === "void";

  const filteredTransaksi = transaksiList.filter((item) => {
    const tanggalItem = normalizeDateIso(item.tanggal, { fallbackToday: false });
    const bulanItem = normalizePeriode(item.periode, tanggalItem);
    const jenisItem = String(item.jenis || "").toLowerCase();
    const posItem = normalizePosDanaLabel(item.kategori, String(item.keterangan || ""));
    const akunItem = normalizeAkunLabel(item.akun, String(item.keterangan || ""));
    const voided = isVoidedTx(item);
    const closed = isTxClosed(item);

    if (voided && !isVoidVisible) {
      return false;
    }

    const matchBulan = filterBulan === "semua" || bulanItem === filterBulan;

    let matchJenis = true;
    if (filterJenis === "masuk") {
      matchJenis = jenisItem.includes("masuk") && !voided;
    } else if (filterJenis === "keluar") {
      matchJenis = jenisItem.includes("keluar") && !voided;
    }

    const matchPos = filterPos === "semua" || posItem === filterPos;
    const matchAkun = filterAkun === "semua" || akunItem === filterAkun;

    let matchStatus = true;
    if (filterStatus === "open") {
      matchStatus = !voided && !closed;
    } else if (filterStatus === "closed") {
      matchStatus = !voided && closed;
    } else if (filterStatus === "void") {
      matchStatus = voided;
    }

    const q = searchQuery.trim().toLowerCase();
    const matchSearch =
      !q ||
      String(item.id_transaksi || "").toLowerCase().includes(q) ||
      String(item.keterangan || "").toLowerCase().includes(q) ||
      posItem.toLowerCase().includes(q) ||
      akunItem.toLowerCase().includes(q) ||
      String(item.pencatat || "").toLowerCase().includes(q);

    return matchBulan && matchJenis && matchPos && matchAkun && matchStatus && matchSearch;
  });

  useEffect(() => {
    setVisibleCount(20);
  }, [filterBulan, filterJenis, filterPos, filterAkun, filterStatus, showVoid, searchQuery]);

  const visibleTransaksi = isPrinting
    ? filteredTransaksi
    : filteredTransaksi.slice(0, visibleCount);

  const hasActiveAdminFilters =
    filterBulan !== "semua" ||
    filterJenis !== "semua" ||
    filterPos !== "semua" ||
    filterAkun !== "semua" ||
    filterStatus !== "semua" ||
    showVoid ||
    searchQuery.trim() !== "";

  const totalMasukFilter = filteredTransaksi.reduce((acc, item) => {
    if (isVoidedTx(item)) return acc;
    const j = String(item.jenis || "").toLowerCase();
    return j.includes("masuk") ? acc + Math.abs(parseNominal(item.nominal || 0)) : acc;
  }, 0);

  const totalKeluarFilter = filteredTransaksi.reduce((acc, item) => {
    if (isVoidedTx(item)) return acc;
    const j = String(item.jenis || "").toLowerCase();
    return j.includes("keluar") ? acc + Math.abs(parseNominal(item.nominal || 0)) : acc;
  }, 0);

  const saldoFilter = totalMasukFilter - totalKeluarFilter;

  const daftarBulanUnik = Array.from(
    new Set(
      [
        ...periodes.map((p) => normalizePeriode(p.periode)),
        ...transaksiList.map((item) => normalizePeriode(item.periode, item.tanggal)),
      ].filter((b) => Boolean(b))
    )
  )
    .sort()
    .reverse();

  const handleCetakLaporan = () => {
    const freshStamp = createPrintStamp();
    setPrintMeta(freshStamp);
    setIsPrinting(true);

    if (originalTitleRef.current === null) {
      originalTitleRef.current = document.title;
    }
    document.title = freshStamp.code;

    if (restoreTitleTimerRef.current) {
      clearTimeout(restoreTitleTimerRef.current);
      restoreTitleTimerRef.current = null;
    }

    const restoreTitle = () => {
      if (restoreTitleTimerRef.current) {
        clearTimeout(restoreTitleTimerRef.current);
        restoreTitleTimerRef.current = null;
      }
      if (originalTitleRef.current !== null) {
        document.title = originalTitleRef.current;
        originalTitleRef.current = null;
      }
      setIsPrinting(false);
      window.removeEventListener("afterprint", restoreTitle);
    };

    window.addEventListener("afterprint", restoreTitle);

    restoreTitleTimerRef.current = setTimeout(() => {
      window.print();
      restoreTitleTimerRef.current = setTimeout(restoreTitle, 2000);
    }, 60);
  };

  const namaMasjidJudul = (profil.nama_masjid || "MASJID BAITUL MU'MININ").toUpperCase();
  const alamatMasjid =
    profil.alamat ||
    "Perumahan Citra Mandiri Regency, Urangagung, Kec. Sidoarjo, Kab. Sidoarjo, 61234";
  const logoMasjid = profil.logo_url || "/logo_mbm.png";
  const namaBendahara = (profil.bendahara || "").trim() || "Bp. Chotib";
  const namaKetuaDkm = (profil.ketua_dkm || "").trim() || "Bp. Ahmadi";

  const activeEditNotaUrl = editNotaPreview
    ? editNotaPreview
    : !editHapusBukti && editingTx?.bukti_url
    ? String(editingTx.bukti_url)
    : "";

  const closedPeriodes = periodes.filter((p) => String(p.status).toUpperCase() === "CLOSED");
  const activePosMeta = POS_DANA_META[kategoriInput] || POS_DANA_META["Operasional & Infak Umum"];
  const activePlaceholder =
    jenis === "keluar" ? activePosMeta.placeholderKeluar : activePosMeta.placeholderMasuk;
  const activeChips = jenis === "keluar" ? activePosMeta.chipsKeluar : activePosMeta.chipsMasuk;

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
          table {
            width: 100% !important;
            table-layout: auto !important;
          }
          th,
          td {
            overflow-wrap: normal !important;
            word-break: keep-all !important;
            hyphens: none !important;
          }
          .print-logo-dark {
            filter: brightness(0) !important;
          }
        }
      `}</style>

      <div className="max-w-7xl mx-auto space-y-6 print:max-w-full print:space-y-4">
        {/* Top Bar Admin Hijau Gradasi */}
        <div className="print:hidden relative overflow-hidden bg-gradient-to-br from-[#022c22] via-[#064e3b] to-[#047857] text-white p-5 md:p-6 rounded-3xl border border-emerald-500/30 shadow-lg flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
          <div className="relative z-10">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[11px] uppercase tracking-wider font-bold text-emerald-300 bg-white/10 px-3 py-1 rounded-full border border-emerald-300/25">
                Panel Superadmin DKM • ISAK 35
              </span>
              {activePeriode && (
                <span className="text-[11px] font-bold px-3 py-1 rounded-full bg-amber-300/20 text-amber-200 border border-amber-300/35">
                  Periode Aktif: {activePeriode.periode} ({activePeriode.status})
                </span>
              )}
            </div>
            <h1 className="text-2xl font-extrabold text-white mt-2">
              Dashboard Keuangan &amp; Masjid Digital
            </h1>
            <p className="text-xs text-emerald-100/85 mt-1">
              Kelola mutasi kas ISAK 35, saldo pos dana, tutup buku periode, serta modul layanan masjid.
            </p>
          </div>

          <div className="relative z-10 w-full md:w-auto flex flex-nowrap md:flex-wrap items-center gap-2 overflow-x-auto md:overflow-visible pb-1 md:pb-0">
            <a
              href={GOOGLE_SHEETS_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="px-3 py-2 rounded-xl bg-emerald-300 hover:bg-emerald-200 text-[#022c22] border border-emerald-200 text-xs font-extrabold shadow-sm whitespace-nowrap shrink-0 transition"
            >
              📊 Buka Sheets
            </a>
            <button
              type="button"
              onClick={() => router.push("/admin/kegiatan")}
              className="px-3 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-white border border-white/25 text-xs font-bold whitespace-nowrap shrink-0 transition"
            >
              📰 Berita Kegiatan
            </button>
            <button
              type="button"
              onClick={() => router.push("/admin/inventaris")}
              className="px-3 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-white border border-white/25 text-xs font-bold whitespace-nowrap shrink-0 transition"
            >
              📦 Inventaris
            </button>
            <button
              type="button"
              onClick={() => router.push("/admin/kajian")}
              className="px-3 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-white border border-white/25 text-xs font-bold whitespace-nowrap shrink-0 transition"
            >
              📅 Kajian
            </button>
            <button
              type="button"
              onClick={() => router.push("/admin/syiar")}
              className="px-3 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-white border border-white/25 text-xs font-bold whitespace-nowrap shrink-0 transition"
            >
              🕌 Syiar &amp; Qurban
            </button>
            <button
              type="button"
              onClick={() => router.push("/admin/phbi")}
              className="px-3 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-white border border-white/25 text-xs font-bold whitespace-nowrap shrink-0 transition"
            >
              🕌 Agenda PHBI
            </button>
            <button
              type="button"
              onClick={() => router.push("/admin/imsakiyah")}
              className="px-3 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-white border border-white/25 text-xs font-bold whitespace-nowrap shrink-0 transition"
            >
              🌙 Imsakiyah
            </button>
            <button
              type="button"
              onClick={() => router.push("/admin/profil")}
              className="px-3 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-white border border-white/25 text-xs font-bold whitespace-nowrap shrink-0 transition"
            >
              ⚙️ Profil
            </button>
            <button
              type="button"
              onClick={handleLogout}
              className="px-3 py-2 rounded-xl bg-rose-500/20 hover:bg-rose-500/30 text-rose-100 border border-rose-300/35 text-xs font-bold whitespace-nowrap shrink-0 transition"
            >
              Keluar
            </button>
          </div>
        </div>

        {/* Panduan Pengisian Collapsible Modul Kas */}
        <div className="print:hidden">
          <AdminGuideBanner module="kas" />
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
            <div className="mt-3">
              <KasQrisShareActions
                mode="kas"
                namaMasjid={namaMasjidJudul}
                saldoAkhir={kpi.saldoAkhir}
                kasMasuk={kpi.kasMasuk}
                kasKeluar={kpi.kasKeluar}
                saldoTunai={kpi.saldoTunai}
                saldoBank={kpi.saldoBank}
              />
            </div>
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

        {/* Rekonsiliasi Akun Penyimpanan & Saldo 6 Pos Dana (ISAK 35) */}
        <div className="print:hidden grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Saldo per Akun Kas */}
          <div className="lg:col-span-5 bg-white p-6 rounded-2xl shadow-sm border border-slate-200 space-y-3 flex flex-col justify-between">
            <div>
              <h2 className="font-bold text-base text-[#0b1c30]">
                Posisi Saldo per Akun Kas
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Rekonsiliasi uang fisik di brankas vs mutasi rekening Bank / QRIS.
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-4">
                <div className="p-4 rounded-xl bg-amber-50/70 border border-amber-200">
                  <span className="text-[11px] font-semibold uppercase text-amber-900">
                    💵 Tunai / Brankas
                  </span>
                  <p className="text-lg font-extrabold text-amber-950 mt-1">
                    {loadingData ? "..." : `Rp ${kpi.saldoTunai.toLocaleString("id-ID")}`}
                  </p>
                </div>
                <div className="p-4 rounded-xl bg-sky-50/70 border border-sky-200">
                  <span className="text-[11px] font-semibold uppercase text-sky-900">
                    🏦 Bank / QRIS
                  </span>
                  <p className="text-lg font-extrabold text-sky-950 mt-1">
                    {loadingData ? "..." : `Rp ${kpi.saldoBank.toLocaleString("id-ID")}`}
                  </p>
                </div>
              </div>
            </div>
            <div className="pt-2">
              <KasQrisShareActions
                mode="qris"
                namaMasjid={namaMasjidJudul}
              />
            </div>

            <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-2">
              <span className="text-[11px] text-slate-500">
                Butuh alih dana antar-pos atas musyawarah takmir?
              </span>
              <button
                type="button"
                onClick={() => setShowReclassModal(true)}
                className="px-3 py-1.5 rounded-xl bg-indigo-50 hover:bg-indigo-100 text-indigo-800 border border-indigo-200 text-xs font-bold shrink-0 transition"
              >
                ⇄ Reklasifikasi Pos
              </button>
            </div>
          </div>

          {/* Saldo per Pos Dana ISAK 35 */}
          <div className="lg:col-span-7 bg-white p-6 rounded-2xl shadow-sm border border-slate-200 space-y-3">
            <div>
              <h2 className="font-bold text-base text-[#0b1c30]">
                Rincian Saldo per Pos Dana (Standar ISAK 35)
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Dana Tanpa Pembatasan &amp; Dana Terikat dipisahkan per program agar amanah terjaga.
              </p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2.5 pt-1 text-xs">
              {POS_DANA_OPTIONS.map((posName) => {
                const meta = POS_DANA_META[posName];
                const isUnrestricted = meta.sifat === "Tanpa Pembatasan";
                return (
                  <div
                    key={posName}
                    className="p-3 rounded-xl bg-slate-50 border border-slate-200 flex flex-col justify-between gap-1.5"
                  >
                    <div>
                      <span
                        className={`inline-block text-[9px] font-bold uppercase px-2 py-0.5 rounded-full ${
                          isUnrestricted
                            ? "bg-emerald-100 text-emerald-800"
                            : "bg-amber-100 text-amber-800"
                        }`}
                      >
                        {meta.sifat}
                      </span>
                      <p className="text-[11px] font-semibold text-slate-700 mt-1 leading-snug">
                        {posName}
                      </p>
                    </div>
                    <strong className="text-sm font-extrabold text-[#064e3b]">
                      {loadingData
                        ? "..."
                        : `Rp ${(kpi.posSaldo[posName] || 0).toLocaleString("id-ID")}`}
                    </strong>
                  </div>
                );
              })}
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
                <strong>Rp {parseNominal(activePeriode.saldo_awal || 0).toLocaleString("id-ID")}</strong>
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
                placeholder={`Contoh: Tutup buku periode ${activePeriode?.periode || "2026-12"} selesai dan diverifikasi.`}
                className="w-full px-4 py-2.5 rounded-xl border border-slate-300 text-sm"
              />
            </div>
            <button
              type="button"
              onClick={handleClosePeriode}
              disabled={
                closingPeriode ||
                !activePeriode ||
                String(activePeriode.status || "").toUpperCase() !== "OPEN"
              }
              className="px-5 py-2.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold shadow-sm disabled:opacity-50 whitespace-nowrap"
            >
              {closingPeriode
                ? "Menutup Buku..."
                : activePeriode && String(activePeriode.status || "").toUpperCase() !== "OPEN"
                ? `🔒 Sudah Ditutup (${activePeriode.periode})`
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
                        Rp {parseNominal(p.saldo_akhir || 0).toLocaleString("id-ID")}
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
                    onChange={(e) => handleJenisChange(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white text-sm"
                  >
                    <option value="masuk">Kas Masuk (Infak / Donasi)</option>
                    <option value="keluar">Kas Keluar (Operasional / Belanja)</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <div className="flex items-center justify-between gap-1 mb-1">
                    <label className="block text-xs font-semibold text-slate-700">
                      Pos Dana (ISAK 35)
                    </label>
                    <span className="text-[10px] font-bold text-emerald-700">
                      {activePosMeta.sifat}
                    </span>
                  </div>
                  <select
                    value={kategoriInput}
                    onChange={(e) => setKategoriInput(e.target.value as PosDanaName)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white text-sm"
                  >
                    {POS_DANA_OPTIONS.map((opt) => (
                      <option key={opt} value={opt}>
                        {opt} (Rp {(kpi.posSaldo[opt] || 0).toLocaleString("id-ID")})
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
                  type="text"
                  inputMode="numeric"
                  value={nominal}
                  onChange={(e) => setNominal(e.target.value)}
                  placeholder="Contoh: 500000 atau 1.600.000"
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
                    {activeChips.map((chip) => (
                      <button
                        key={chip.label}
                        type="button"
                        onClick={() => handleInsertQuickTag(chip.tag)}
                        className="px-2 py-0.5 rounded-md bg-emerald-50 hover:bg-emerald-100 text-[#047857] border border-emerald-200 text-[10px] font-semibold transition"
                        title={`Sisipkan ${chip.tag} ke uraian`}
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
                  placeholder={activePlaceholder}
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
            <div className="space-y-4">
              <h2 className="font-bold text-lg text-[#0b1c30]">Status &amp; Pagar Pengaman ISAK 35</h2>
              <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-100 space-y-2 text-xs">
                <div className="flex justify-between">
                  <span className="text-slate-600 font-medium">Proxy &amp; Web App:</span>
                  <span className="text-[#047857] font-semibold">
                    connected (/api/imaroh &amp; /api/kas)
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-600 font-medium">Klasifikasi Pos Dana:</span>
                  <span className="text-[#047857] font-semibold">
                    6 Pos Baku (Tanpa Pembatasan &amp; Terikat)
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-600 font-medium">Proteksi Pengeluaran:</span>
                  <span className="text-[#047857] font-semibold">
                    Blokir Otomatis Jika Saldo Pos / Akun Kurang
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-600 font-medium">Jejak Audit Pembatalan:</span>
                  <span className="text-[#047857] font-semibold">
                    Aktif (VOID + Alasan Wajib)
                  </span>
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
            {/* Baris meta cetak tunggal: kiri 1 timestamp, kanan 1 kode MBM-YYYY-MM-DD_HHMMSS */}
            <div className="flex items-center justify-between text-[10px] text-slate-600">
              <span>{printMeta.stamp}</span>
              <span className="font-mono font-semibold">{printMeta.code}</span>
            </div>

            <div className="grid grid-cols-[72px_1fr_72px] items-center gap-4 pb-3 border-b border-slate-300">
              <div className="flex items-center justify-start">
                <img
                  src={logoMasjid}
                  alt="Logo Masjid"
                  className="w-16 h-16 object-contain shrink-0 print-logo-dark print:brightness-0"
                />
              </div>

              <div className="text-center px-2">
                <p className="text-[11px] font-bold tracking-wider text-emerald-800 uppercase">
                  LAPORAN KEUANGAN KAS (STANDAR ISAK 35)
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

          <div className="flex flex-col gap-3">
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
              <div>
                <h2 className="font-bold text-lg text-[#0b1c30]">Riwayat Mutasi &amp; Laporan Kas</h2>
                <p className="print:hidden text-xs text-slate-500">
                  Kolom dan filter diselaraskan dengan form pencatatan kas: Tanggal, Jenis, Pos Dana, Akun Kas, Keterangan / Uraian, dan Nominal.
                </p>
              </div>
              <div className="print:hidden flex flex-wrap items-center gap-2 self-start sm:self-auto">
                <button
                  type="button"
                  onClick={() => setShowTtdBendahara((prev) => !prev)}
                  aria-pressed={showTtdBendahara}
                  className={`px-3 py-2 rounded-xl text-xs font-bold border transition ${
                    showTtdBendahara
                      ? "bg-emerald-50 text-[#047857] border-emerald-300 shadow-2xs"
                      : "bg-slate-50 hover:bg-slate-100 text-slate-700 border-slate-300"
                  }`}
                  title="Bubuhkan atau sembunyikan tanda tangan Bendahara (Bp. Chotib) pada hasil cetak"
                >
                  {showTtdBendahara ? "✍️ TTD Bendahara: Aktif" : "+ TTD Bendahara"}
                </button>

                <button
                  type="button"
                  onClick={() => setShowTtdKetua((prev) => !prev)}
                  aria-pressed={showTtdKetua}
                  className={`px-3 py-2 rounded-xl text-xs font-bold border transition ${
                    showTtdKetua
                      ? "bg-emerald-50 text-[#047857] border-emerald-300 shadow-2xs"
                      : "bg-slate-50 hover:bg-slate-100 text-slate-700 border-slate-300"
                  }`}
                  title="Bubuhkan atau sembunyikan tanda tangan Ketua Takmir (Bp. Ahmadi) pada hasil cetak"
                >
                  {showTtdKetua ? "✍️ TTD Ketua Takmir: Aktif" : "+ TTD Ketua Takmir"}
                </button>

                <button
                  type="button"
                  onClick={() => setShowPeriodeInPrint((prev) => !prev)}
                  aria-pressed={showPeriodeInPrint}
                  className={`px-3 py-2 rounded-xl text-xs font-bold border transition ${
                    showPeriodeInPrint
                      ? "bg-emerald-50 text-[#047857] border-emerald-300 shadow-2xs"
                      : "bg-slate-50 hover:bg-slate-100 text-slate-700 border-slate-300"
                  }`}
                  title="Tampilkan atau sembunyikan kolom Periode & Buku saat cetak laporan"
                >
                  {showPeriodeInPrint
                    ? "📋 Cetak Status Buku: Aktif"
                    : "+ Cetak Status Buku"}
                </button>

                {hasActiveAdminFilters && (
                  <button
                    type="button"
                    onClick={() => {
                      setFilterBulan("semua");
                      setFilterJenis("semua");
                      setFilterPos("semua");
                      setFilterAkun("semua");
                      setFilterStatus("semua");
                      setShowVoid(false);
                      setSearchQuery("");
                    }}
                    className="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold transition"
                  >
                    ✕ Reset Filter
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleCetakLaporan}
                  className="px-4 py-2 rounded-xl bg-[#047857] hover:bg-[#064e3b] text-white text-xs font-semibold shadow-sm"
                >
                  🖨️ Cetak Laporan
                </button>
              </div>
            </div>

            <div className="print:hidden grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-2.5">
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari uraian / ID / pencatat..."
                className="min-w-0 sm:col-span-2 lg:col-span-3 w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs text-slate-700 placeholder:text-slate-400 focus:outline-none focus:border-emerald-500"
              />

              <select
                value={filterBulan}
                onChange={(e) => setFilterBulan(e.target.value)}
                className="min-w-0 lg:col-span-2 w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs font-semibold text-slate-700"
              >
                <option value="semua">Semua Periode</option>
                {daftarBulanUnik.map((bulan) => (
                  <option key={bulan} value={bulan}>
                    Periode: {bulan}
                  </option>
                ))}
              </select>

              <select
                value={filterJenis}
                onChange={(e) => setFilterJenis(e.target.value)}
                className="min-w-0 lg:col-span-2 w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs font-semibold text-slate-700"
              >
                <option value="semua">Semua Jenis</option>
                <option value="masuk">Kas Masuk</option>
                <option value="keluar">Kas Keluar</option>
              </select>

              <select
                value={filterPos}
                onChange={(e) => setFilterPos(e.target.value)}
                className="min-w-0 lg:col-span-2 w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs font-semibold text-slate-700"
              >
                <option value="semua">Semua Pos Dana</option>
                {POS_DANA_OPTIONS.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </select>

              <div className="min-w-0 sm:col-span-2 lg:col-span-3 grid grid-cols-1 sm:grid-cols-2 gap-2">
                <select
                  value={filterAkun}
                  onChange={(e) => setFilterAkun(e.target.value)}
                  className="min-w-0 w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs font-semibold text-slate-700"
                >
                  <option value="semua">Semua Akun</option>
                  {AKUN_KAS_OPTIONS.map((opt) => (
                    <option key={opt} value={opt}>
                      {opt}
                    </option>
                  ))}
                </select>

                <select
                  value={filterStatus}
                  onChange={(e) => {
                    const nextStatus = e.target.value;
                    setFilterStatus(nextStatus);
                    if (nextStatus === "void") {
                      setShowVoid(true);
                    }
                  }}
                  className="min-w-0 w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs font-semibold text-slate-700"
                >
                  <option value="semua">Semua Status</option>
                  <option value="open">OPEN</option>
                  <option value="closed">CLOSED</option>
                  <option value="void">VOID</option>
                </select>
              </div>
            </div>

            <div className="print:hidden flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => {
                  const next = !isVoidVisible;
                  setShowVoid(next);
                  if (!next && filterStatus === "void") {
                    setFilterStatus("semua");
                  }
                }}
                aria-pressed={isVoidVisible}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold border transition ${
                  isVoidVisible
                    ? "bg-rose-600 hover:bg-rose-700 text-white border-rose-600 shadow-sm"
                    : "bg-slate-50 hover:bg-slate-100 text-slate-700 border-slate-300"
                }`}
              >
                <span>
                  {isVoidVisible ? "Sembunyikan VOID" : `Tampilkan VOID (${voidCount})`}
                </span>
                {isVoidVisible && (
                  <span className="px-1.5 py-0.5 rounded-full bg-white/20 text-white text-[10px] font-bold">
                    {voidCount}
                  </span>
                )}
              </button>
              <span className="text-[11px] text-slate-500">
                {isVoidVisible
                  ? "Menampilkan transaksi berstatus VOID (Audit & hapus permanen)."
                  : "Transaksi VOID disembunyikan secara default agar daftar ringkas."}
              </span>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 px-4 py-3 rounded-xl bg-slate-50 border border-slate-200 text-xs print:bg-slate-50/70 print:border-slate-300">
            <div className="flex sm:flex-col justify-between sm:justify-center">
              <span className="text-slate-500 text-[11px] font-medium">Transaksi Aktif</span>
              <strong className="text-slate-900 text-sm font-bold mt-0.5">
                {filteredTransaksi.filter((t) => !isVoidedTx(t)).length} Transaksi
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

          {/* Tabel Riwayat Mutasi Kas Menyamping (Konsisten di HP & Desktop) */}
          <div className="space-y-2">
            <div className="overflow-x-auto max-h-[480px] overflow-y-auto rounded-2xl border border-slate-200 bg-white print:overflow-visible print:max-h-none print:border-0 print:rounded-none">
              <table className="w-full min-w-[980px] print:min-w-0 text-left text-xs text-slate-600 print:text-[10.5px]">
                <thead className="sticky top-0 z-10 bg-slate-50 text-slate-700 uppercase font-semibold border-b border-slate-200 shadow-[0_1px_0_0_rgba(226,232,240,1)] print:static print:shadow-none print:bg-slate-100 print:text-slate-800">
                  <tr>
                    <th className="p-3 print:px-2 print:py-1.5 bg-slate-50 print:bg-slate-100 whitespace-nowrap print:whitespace-nowrap">ID Transaksi</th>
                    <th className="p-3 print:px-2 print:py-1.5 bg-slate-50 print:bg-slate-100 whitespace-nowrap print:whitespace-nowrap">Tanggal</th>
                    <th className="p-3 print:px-2 print:py-1.5 bg-slate-50 print:bg-slate-100 whitespace-nowrap print:whitespace-nowrap">Jenis</th>
                    <th className="p-3 print:px-2 print:py-1.5 bg-slate-50 print:bg-slate-100 whitespace-nowrap">Pos Dana</th>
                    <th className="p-3 print:px-2 print:py-1.5 bg-slate-50 print:bg-slate-100 whitespace-nowrap">Akun Kas</th>
                    <th className="p-3 print:px-2 print:py-1.5 bg-slate-50 print:bg-slate-100 min-w-[200px] print:min-w-0">Keterangan / Uraian</th>
                    <th className="p-3 print:px-2 print:py-1.5 bg-slate-50 print:bg-slate-100 whitespace-nowrap">Nota</th>
                    <th className="p-3 print:px-2 print:py-1.5 bg-slate-50 print:bg-slate-100 text-right whitespace-nowrap print:whitespace-nowrap">Nominal (Rp)</th>
                    <th
                      className={`p-3 print:px-2 print:py-1.5 bg-slate-50 print:bg-slate-100 whitespace-nowrap print:whitespace-nowrap ${
                        showPeriodeInPrint ? "" : "print:hidden"
                      }`}
                    >
                      Periode &amp; Buku
                    </th>
                    <th className="print:hidden p-3 bg-slate-50 text-center whitespace-nowrap">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 print:divide-slate-200">
                  {loadingData ? (
                    <tr>
                      <td colSpan={10} className="p-8 text-center text-slate-400">
                        Memuat data transaksi dari Google Sheets...
                      </td>
                    </tr>
                  ) : visibleTransaksi.length > 0 ? (
                    visibleTransaksi.map((item, idx) => {
                      const closed = isTxClosed(item);
                      const voided = isVoidedTx(item);
                      const periodeLabel =
                        item.periode ||
                        (item.tanggal ? String(item.tanggal).split("T")[0].slice(0, 7) : "-");
                      const posLabel = normalizePosDanaLabel(
                        item.kategori,
                        String(item.keterangan || "")
                      );
                      const akunLabel = normalizeAkunLabel(
                        item.akun,
                        String(item.keterangan || "")
                      );

                      return (
                        <tr
                          key={`${item.id_transaksi || "tx"}-${idx}`}
                          className={`transition ${
                            voided ? "bg-rose-50/40 opacity-80" : "hover:bg-slate-50"
                          }`}
                        >
                          <td className="p-3 print:px-2 print:py-1.5 font-mono font-semibold text-emerald-700 whitespace-nowrap print:whitespace-nowrap">
                            {item.id_transaksi || "-"}
                          </td>
                          <td className="p-3 print:px-2 print:py-1.5 whitespace-nowrap print:whitespace-nowrap">
                            {item.tanggal ? String(item.tanggal).split("T")[0] : "-"}
                          </td>
                          <td className="p-3 print:px-2 print:py-1.5 whitespace-nowrap print:whitespace-nowrap">
                            <span
                              className={`px-2.5 py-1 rounded-full font-semibold text-[10px] print:px-0 print:py-0 print:bg-transparent ${
                                voided
                                  ? "bg-slate-200 text-slate-600"
                                  : String(item.jenis).toLowerCase().includes("masuk")
                                  ? "bg-emerald-100 text-emerald-800 print:text-emerald-800"
                                  : "bg-rose-100 text-rose-800 print:text-rose-700"
                              }`}
                            >
                              {voided ? "Dibatalkan" : item.jenis || "Masuk"}
                            </span>
                          </td>
                          <td className="p-3 print:px-2 print:py-1.5 whitespace-nowrap">
                            <span className="font-semibold text-slate-700">{posLabel}</span>
                          </td>
                          <td className="p-3 print:px-2 print:py-1.5 whitespace-nowrap">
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
                          <td className="p-3 print:px-2 print:py-1.5 min-w-[200px] max-w-[300px] print:min-w-0 print:max-w-none">
                            <div
                              className={`font-medium leading-snug ${
                                voided ? "line-through text-slate-500" : "text-slate-800"
                              }`}
                            >
                              {item.keterangan || "-"}
                            </div>
                          </td>
                          <td className="p-3 print:px-2 print:py-1.5 whitespace-nowrap">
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
                          <td
                            className={`p-3 print:px-2 print:py-1.5 text-right font-bold whitespace-nowrap print:whitespace-nowrap ${
                              voided ? "line-through text-slate-400" : "text-slate-800"
                            }`}
                          >
                            Rp {Math.abs(parseNominal(item.nominal || 0)).toLocaleString("id-ID")}
                          </td>
                          <td
                            className={`p-3 print:px-2 print:py-1.5 whitespace-nowrap print:whitespace-nowrap ${
                              showPeriodeInPrint ? "" : "print:hidden"
                            }`}
                          >
                            <div className="flex items-center gap-1.5">
                              <span className="font-mono text-[11px] text-slate-700">
                                {periodeLabel}
                              </span>
                              <span
                                className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                  voided
                                    ? "bg-rose-700 text-white"
                                    : closed
                                    ? "bg-slate-800 text-white"
                                    : "bg-emerald-100 text-emerald-800"
                                }`}
                              >
                                {voided ? "VOID" : closed ? "CLOSED" : "OPEN"}
                              </span>
                            </div>
                          </td>
                          <td className="print:hidden p-3 text-center whitespace-nowrap">
                            {closed ? (
                              <span className="text-[11px] font-semibold text-slate-400">
                                🔒 Terkunci
                              </span>
                            ) : voided ? (
                              <div className="inline-flex items-center justify-center gap-2">
                                <span className="text-[11px] font-semibold text-rose-600">
                                  Audit VOID
                                </span>
                                <button
                                  type="button"
                                  onClick={() => handleOpenDeleteVoidModal(item)}
                                  className="px-2.5 py-1 bg-rose-700 hover:bg-rose-800 text-white rounded-lg text-[11px] font-semibold transition shadow-sm"
                                >
                                  Hapus Permanen
                                </button>
                              </div>
                            ) : (
                              <div className="inline-flex items-center justify-center gap-2">
                                <button
                                  type="button"
                                  onClick={() => handleOpenEditModal(item)}
                                  className="px-3 py-1.5 bg-amber-500 hover:bg-amber-600 text-white rounded-lg text-xs font-semibold transition shadow-sm"
                                >
                                  Edit
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleOpenVoidModal(item)}
                                  className="px-3 py-1.5 bg-rose-600 hover:bg-rose-700 text-white rounded-lg text-xs font-semibold transition shadow-sm"
                                >
                                  Hapus
                                </button>
                              </div>
                            )}
                          </td>
                        </tr>
                      );
                    })
                  ) : (
                    <tr>
                      <td colSpan={10} className="p-8 text-center text-slate-400">
                        Tidak ada data transaksi.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
            <p className="md:hidden print:hidden text-[11px] text-slate-500 text-center">
              Geser tabel ke kiri/kanan untuk melihat seluruh kolom, atau gulir atas/bawah di dalam kotak.
            </p>
          </div>

          {filteredTransaksi.length > 20 && (
            <div className="print:hidden pt-2 flex flex-wrap items-center justify-center gap-2">
              {visibleTransaksi.length < filteredTransaksi.length ? (
                <>
                  <button
                    type="button"
                    onClick={() => setVisibleCount((prev) => prev + 20)}
                    className="px-4 py-2 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-[#047857] border border-emerald-200 text-xs font-bold transition"
                  >
                    Muat Lebih Banyak (+
                    {Math.min(20, filteredTransaksi.length - visibleTransaksi.length)} dari{" "}
                    {filteredTransaksi.length - visibleTransaksi.length} tersisa)
                  </button>
                  <button
                    type="button"
                    onClick={() => setVisibleCount(filteredTransaksi.length)}
                    className="px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold transition"
                  >
                    Tampilkan Semua ({filteredTransaksi.length})
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={() => setVisibleCount(20)}
                  className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold transition"
                >
                  Ringkas ke 20 Terbaru
                </button>
              )}
            </div>
          )}

          {/* Blok Tanda Tangan Cetak (1: Bendahara Kas • 2: Ketua Takmir / DKM) */}
          <div className="hidden print:grid grid-cols-2 gap-12 pt-8 mt-6 border-t border-slate-200 text-xs text-slate-700">
            <div className="text-center">
              <div>
                <p className="font-semibold text-slate-800">Bendahara Kas</p>
                <p className="text-[10px] text-slate-500">{namaMasjidJudul}</p>
              </div>
              <div className="h-14 flex items-end justify-center mt-2 -mb-1">
                {showTtdBendahara && (
                  <img
                    src="/ttd_chotib.png"
                    alt={`Tanda Tangan ${namaBendahara}`}
                    className="max-h-14 w-auto object-contain mix-blend-multiply"
                  />
                )}
              </div>
              <div className="border-t border-slate-400 w-48 mx-auto pt-1 text-xs font-semibold text-slate-800">
                {namaBendahara}
              </div>
            </div>

            <div className="text-center">
              <div>
                <p className="font-semibold text-slate-800">Ketua Takmir / DKM</p>
                <p className="text-[10px] text-slate-500">{namaMasjidJudul}</p>
              </div>
              <div className="h-14 flex items-end justify-center mt-2 -mb-1">
                {showTtdKetua && (
                  <img
                    src="/ttd_ahmadi.png"
                    alt={`Tanda Tangan ${namaKetuaDkm}`}
                    className="max-h-14 w-auto object-contain mix-blend-multiply"
                  />
                )}
              </div>
              <div className="border-t border-slate-400 w-48 mx-auto pt-1 text-xs font-semibold text-slate-800">
                {namaKetuaDkm}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* MODAL REKLASIFIKASI ANTAR-POS (ISAK 35) */}
      {showReclassModal && (
        <div className="print:hidden fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4 overflow-y-auto">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl border border-slate-100 text-slate-800 my-auto">
            <h3 className="text-lg font-bold text-[#0b1c30] mb-1">
              Reklasifikasi / Alih Pos Dana (ISAK 35)
            </h3>
            <p className="text-xs text-slate-500 mb-4">
              Memindahkan saldo antar-pos secara resmi berdasarkan keputusan musyawarah takmir tanpa mengubah total kas masjid.
            </p>

            <form onSubmit={handleSaveReclass} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Tanggal</label>
                  <input
                    type="date"
                    value={reclassTanggal}
                    onChange={(e) => setReclassTanggal(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Akun Kas Terkait
                  </label>
                  <select
                    value={reclassAkun}
                    onChange={(e) => setReclassAkun(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                  >
                    {AKUN_KAS_OPTIONS.map((opt) => (
                      <option key={opt} value={opt}>
                        {opt} (Rp{" "}
                        {(opt === "Bank / QRIS" ? kpi.saldoBank : kpi.saldoTunai).toLocaleString(
                          "id-ID"
                        )}
                        )
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Pos Dana Asal (Sumber Dana)
                </label>
                <select
                  value={reclassPosAsal}
                  onChange={(e) => {
                    const nextAsal = e.target.value as PosDanaName;
                    setReclassPosAsal(nextAsal);
                    if (nextAsal === reclassPosTujuan) {
                      const fallbackTujuan = POS_DANA_OPTIONS.find((opt) => opt !== nextAsal);
                      if (fallbackTujuan) setReclassPosTujuan(fallbackTujuan);
                    }
                  }}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                >
                  {POS_DANA_OPTIONS.map((opt) => (
                    <option key={opt} value={opt}>
                      {opt} (Saldo: Rp {(kpi.posSaldo[opt] || 0).toLocaleString("id-ID")})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Pos Dana Tujuan (Penerima Alokasi)
                </label>
                <select
                  value={reclassPosTujuan}
                  onChange={(e) => setReclassPosTujuan(e.target.value as PosDanaName)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                >
                  {POS_DANA_OPTIONS.map((opt) => (
                    <option key={opt} value={opt} disabled={opt === reclassPosAsal}>
                      {opt} (Saldo: Rp {(kpi.posSaldo[opt] || 0).toLocaleString("id-ID")})
                      {opt === reclassPosAsal ? " — Pos Asal" : ""}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Nominal Dialihkan (Rp)
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  value={reclassNominal}
                  onChange={(e) => setReclassNominal(e.target.value)}
                  placeholder="Contoh: 250000 atau 1.000.000"
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Dasar Keputusan / Berita Acara Takmir
                </label>
                <input
                  type="text"
                  value={reclassAlasan}
                  onChange={(e) => setReclassAlasan(e.target.value)}
                  placeholder="Contoh: Sisa dana PHBI dialihkan ke Operasional sesuai rapat takmir"
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                  required
                />
              </div>

              <div className="flex justify-end gap-2 pt-4 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowReclassModal(false)}
                  className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-medium transition"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={savingReclass}
                  className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold transition disabled:opacity-50"
                >
                  {savingReclass ? "Memproses..." : "Catat Reklasifikasi"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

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
                        {opt} (Rp {(kpi.posSaldo[opt] || 0).toLocaleString("id-ID")})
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
                    type="text"
                    inputMode="numeric"
                    value={editingTx.nominal ?? ""}
                    onChange={(e) =>
                      setEditingTx({ ...editingTx, nominal: e.target.value })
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

      {/* MODAL KONFIRMASI VOID TRANSAKSI */}
      {voidingTx && (
        <div
          className="print:hidden fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4 overflow-y-auto"
          onClick={handleCloseVoidModal}
        >
          <div
            className="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl border border-slate-100 text-slate-800 my-auto space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div>
              <span className="inline-block text-[10px] font-bold uppercase tracking-wider text-rose-700 bg-rose-50 border border-rose-200 px-2.5 py-0.5 rounded-full">
                Jejak Audit ISAK 35
              </span>
              <h3 className="text-lg font-bold text-[#0b1c30] mt-2">
                Batalkan Transaksi (VOID)
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Baris transaksi tidak dihapus permanen, melainkan ditandai{" "}
                <strong className="text-rose-700">VOID</strong> dengan nominal Rp 0 dan catatan audit.
              </p>
            </div>

            <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 text-xs space-y-1">
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono font-bold text-emerald-700">
                  {voidingTx.id_transaksi || "-"}
                </span>
                <span className="text-slate-500">
                  {voidingTx.tanggal ? String(voidingTx.tanggal).split("T")[0] : "-"}
                </span>
              </div>
              <p className="font-semibold text-slate-900">{voidingTx.keterangan || "-"}</p>
              <div className="flex items-center justify-between text-[11px] text-slate-600 pt-1">
                <span>
                  {normalizePosDanaLabel(voidingTx.kategori, String(voidingTx.keterangan || ""))}
                </span>
                <strong className="text-slate-900">
                  Rp {Math.abs(parseNominal(voidingTx.nominal || 0)).toLocaleString("id-ID")}
                </strong>
              </div>
            </div>

            <form onSubmit={handleConfirmVoid} className="space-y-4">
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-xs font-semibold text-slate-700">
                    Alasan Pembatalan (Wajib)
                  </label>
                  <span
                    className={`text-[10px] font-semibold ${
                      voidAlasan.trim().length >= 5 ? "text-emerald-700" : "text-slate-400"
                    }`}
                  >
                    {voidAlasan.trim().length}/5 min. karakter
                  </span>
                </div>
                <textarea
                  rows={3}
                  value={voidAlasan}
                  onChange={(e) => setVoidAlasan(e.target.value)}
                  placeholder="Contoh: Salah input nominal atau transaksi ganda."
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-rose-500"
                  required
                />
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={handleCloseVoidModal}
                  disabled={savingVoid}
                  className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-medium transition disabled:opacity-50"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={savingVoid || voidAlasan.trim().length < 5}
                  className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold transition disabled:opacity-50"
                >
                  {savingVoid ? "Memproses VOID..." : "Konfirmasi VOID"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL KONFIRMASI HAPUS PERMANEN TRANSAKSI VOID */}
      {deletingVoidTx && (
        <div
          className="print:hidden fixed inset-0 z-50 flex items-center justify-center bg-black/55 backdrop-blur-sm p-4 overflow-y-auto"
          onClick={handleCloseDeleteVoidModal}
        >
          <div
            className="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl border border-rose-200 text-slate-800 my-auto space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div>
              <span className="inline-block text-[10px] font-bold uppercase tracking-wider text-rose-800 bg-rose-100 border border-rose-300 px-2.5 py-0.5 rounded-full">
                Tindakan Permanen • Tidak Dapat Dibatalkan
              </span>
              <h3 className="text-lg font-bold text-[#0b1c30] mt-2">
                Hapus Permanen Transaksi VOID?
              </h3>
              <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                Anda akan menghapus baris fisik transaksi{" "}
                <strong className="font-mono text-rose-700">
                  {deletingVoidTx.id_transaksi || "-"}
                </strong>{" "}
                dari sheet <strong className="text-slate-900">Kas</strong> di Google Sheets. Data
                audit VOID pada baris ini akan hilang permanen dan tidak dapat dipulihkan.
              </p>
            </div>

            <div className="p-3.5 rounded-2xl bg-rose-50/70 border border-rose-200 text-xs space-y-1">
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono font-bold text-rose-800">
                  {deletingVoidTx.id_transaksi || "-"}
                </span>
                <span className="text-slate-600">
                  {deletingVoidTx.tanggal ? String(deletingVoidTx.tanggal).split("T")[0] : "-"} &bull;{" "}
                  {deletingVoidTx.periode || "-"}
                </span>
              </div>
              <p className="font-semibold text-slate-900 line-through">
                {deletingVoidTx.keterangan || "-"}
              </p>
              <p className="text-[11px] text-slate-600">
                Pos:{" "}
                {normalizePosDanaLabel(
                  deletingVoidTx.kategori,
                  String(deletingVoidTx.keterangan || "")
                )}{" "}
                &bull;{" "}
                {normalizeAkunLabel(
                  deletingVoidTx.akun,
                  String(deletingVoidTx.keterangan || "")
                )}
              </p>
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={handleCloseDeleteVoidModal}
                disabled={deletingVoidLoading}
                className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-medium transition disabled:opacity-50"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleConfirmDeleteVoid}
                disabled={deletingVoidLoading}
                className="px-4 py-2 rounded-xl bg-rose-700 hover:bg-rose-800 text-white text-xs font-bold transition shadow-sm disabled:opacity-50"
              >
                {deletingVoidLoading ? "Menghapus Permanen..." : "Ya, Hapus Permanen"}
              </button>
            </div>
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
