"use client";

import { useState, useEffect, useMemo, useCallback } from "react";
import { useRouter } from "next/navigation";
import { clearImarohCache, fetchImarohData } from "@/lib/api";
import AdminGuideBanner from "@/components/admin/AdminGuideBanner";

interface InventarisItem {
  id_barang?: string;
  nama_barang?: string;
  jumlah?: number | string;
  kondisi?: string;
  lokasi?: string;
  [key: string]: any;
}

type JenisBarangOption = {
  label: string;
  prefix: "MBM-EL-" | "MBM-IB-" | "MBM-FN-" | "MBM-OP-" | "MBM-LN-";
  contoh: string;
};

const JENIS_BARANG_OPTIONS: JenisBarangOption[] = [
  { label: "Elektronik", prefix: "MBM-EL-", contoh: "MBM-EL-001" },
  { label: "Perlengkapan Ibadah", prefix: "MBM-IB-", contoh: "MBM-IB-001" },
  { label: "Furnitur & Mebel", prefix: "MBM-FN-", contoh: "MBM-FN-001" },
  { label: "Kebersihan & Operasional", prefix: "MBM-OP-", contoh: "MBM-OP-001" },
  { label: "Inventaris Lainnya", prefix: "MBM-LN-", contoh: "MBM-LN-001" },
];

const DEFAULT_LOKASI_SARAN = [
  "Ruang Utama Masjid",
  "Ruang Shalat Utama",
  "Ruang Sound System",
  "Ruang Operator Masjid",
  "Ruang Imam",
  "Teras Depan",
  "Gudang",
  "Kantor Takmir",
];

const KONDISI_OPTIONS = ["Baik", "Kurang Baik", "Perbaikan", "Rusak"] as const;
const VALID_JENIS_SET = new Set(JENIS_BARANG_OPTIONS.map((opt) => opt.label));
const VALID_KONDISI_SET = new Set<string>(KONDISI_OPTIONS);

function normalizeSpaces(val: unknown): string {
  return String(val ?? "")
    .trim()
    .replace(/\s+/g, " ");
}

function normalizeKondisiOption(val: unknown): (typeof KONDISI_OPTIONS)[number] {
  const clean = normalizeSpaces(val).toLowerCase();
  if (clean === "kurang baik") return "Kurang Baik";
  if (clean === "perbaikan" || clean.includes("perbaikan") || clean.includes("rusak ringan")) {
    return "Perbaikan";
  }
  if (clean === "rusak" || clean.includes("rusak")) return "Rusak";
  return "Baik";
}

function getKondisiBadgeClass(kondisi?: string): string {
  const val = String(kondisi || "Baik").trim().toLowerCase();
  if (val === "baik") {
    return "bg-emerald-100 text-emerald-700 border border-emerald-200";
  }
  if (val === "kurang baik") {
    return "bg-blue-100 text-blue-700 border border-blue-200";
  }
  if (val === "perbaikan") {
    return "bg-orange-100 text-orange-700 border border-orange-200";
  }
  if (val === "rusak") {
    return "bg-rose-100 text-rose-700 border border-rose-200";
  }
  return "bg-slate-100 text-slate-700 border border-slate-200";
}

function detectJenisFromIdOrName(idBarang?: string, namaBarang?: string): string {
  const id = String(idBarang || "").trim().toUpperCase();
  if (id.startsWith("MBM-EL-")) return "Elektronik";
  if (id.startsWith("MBM-IB-")) return "Perlengkapan Ibadah";
  if (id.startsWith("MBM-FN-")) return "Furnitur & Mebel";
  if (id.startsWith("MBM-OP-")) return "Kebersihan & Operasional";
  if (id.startsWith("MBM-LN-")) return "Inventaris Lainnya";

  const nama = String(namaBarang || "").toLowerCase();
  if (
    /\b(ac|amplifier|mic|microphone|headset|speaker|tv|monitor|kulkas|cctv|proyektor|sound|inverter|kipas|dispenser)\b/.test(
      nama
    )
  ) {
    return "Elektronik";
  }
  if (/\b(karpet|sajadah|permadani|mimbar|podium|alquran|al-qur'an|mukena|sarung)\b/.test(nama)) {
    return "Perlengkapan Ibadah";
  }
  if (/\b(lemari|meja|kursi|rak|papan)\b/.test(nama)) {
    return "Furnitur & Mebel";
  }
  if (/\b(sapu|pel|vacum|vacuum|potong rumput|tangga|selang|kebersihan)\b/.test(nama)) {
    return "Kebersihan & Operasional";
  }
  return "Inventaris Lainnya";
}

function parseStringList(raw: unknown): string[] | null {
  if (raw === null || raw === undefined) return null;
  if (Array.isArray(raw)) {
    return raw.map((x) => String(x || "").trim()).filter(Boolean);
  }
  const str = String(raw).trim();
  if (!str) return null;
  try {
    const parsed = JSON.parse(str);
    if (Array.isArray(parsed)) {
      return parsed.map((x) => String(x || "").trim()).filter(Boolean);
    }
  } catch {
    // fallback delimiter
  }
  return str
    .split(/[|,]+/)
    .map((s) => s.trim())
    .filter(Boolean);
}

async function postImarohAction(payload: Record<string, unknown>) {
  const res = await fetch("/api/imaroh", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });

  const rawText = await res.text();
  let data: {
    ok?: boolean;
    error?: string;
    message?: string;
    id?: string;
  } = {};
  try {
    data = JSON.parse(rawText);
  } catch {
    data = {};
  }

  if (res.status === 401) {
    throw new Error(data.error || "Sesi admin telah berakhir. Silakan login kembali.");
  }

  if (!res.ok || !data.ok) {
    throw new Error(
      data.error || `Gagal menyimpan perubahan inventaris (HTTP ${res.status}).`
    );
  }

  return data;
}

export default function AdminInventaris() {
  const router = useRouter();
  const [inventarisList, setInventarisList] = useState<InventarisItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [savingEdit, setSavingEdit] = useState(false);

  // Chip lokasi yang tersinkron langsung ke Google Sheets (Profil_Masjid)
  const [lokasiChips, setLokasiChips] = useState<string[]>(DEFAULT_LOKASI_SARAN);
  const [syncingChips, setSyncingChips] = useState(false);

  // Modal Kelola / Edit Salah Ketik Lokasi
  const [showKelolaLokasi, setShowKelolaLokasi] = useState(false);
  const [newLokasiChipInput, setNewLokasiChipInput] = useState("");
  const [renamingOldLok, setRenamingOldLok] = useState<string | null>(null);
  const [renamingNewLok, setRenamingNewLok] = useState("");
  const [savingLokasiModal, setSavingLokasiModal] = useState(false);

  // Form input tambah barang baru
  const [jenisBarang, setJenisBarang] = useState<string>("Elektronik");
  const [namaBarang, setNamaBarang] = useState("");
  const [jumlah, setJumlah] = useState("");
  const [kondisi, setKondisi] = useState("Baik");
  const [lokasi, setLokasi] = useState("Ruang Utama Masjid");

  // Filter daftar inventaris (ID Barang, Kondisi, Lokasi)
  const [filterId, setFilterId] = useState("");
  const [filterPrefix, setFilterPrefix] = useState("ALL");
  const [filterKondisi, setFilterKondisi] = useState("ALL");
  const [filterLokasi, setFilterLokasi] = useState("ALL");

  // State Modal Edit Barang
  const [editingItem, setEditingItem] = useState<InventarisItem | null>(null);
  const [editJenisBarang, setEditJenisBarang] = useState<string>("Elektronik");

  const selectedJenisObj = useMemo(
    () =>
      JENIS_BARANG_OPTIONS.find((opt) => opt.label === jenisBarang) ||
      JENIS_BARANG_OPTIONS[0],
    [jenisBarang]
  );

  const selectedEditJenisObj = useMemo(
    () =>
      JENIS_BARANG_OPTIONS.find((opt) => opt.label === editJenisBarang) ||
      JENIS_BARANG_OPTIONS[0],
    [editJenisBarang]
  );

  const openEditModal = (item: InventarisItem) => {
    const rawJumlah = item.jumlah;
    const parsedJumlah =
      rawJumlah === undefined || rawJumlah === null || rawJumlah === ""
        ? 0
        : Number(rawJumlah);
    setEditingItem({
      ...item,
      jumlah: Number.isFinite(parsedJumlah) ? parsedJumlah : 0,
      kondisi: normalizeKondisiOption(item.kondisi),
      lokasi: normalizeSpaces(item.lokasi) || "Ruang Utama Masjid",
    });
    setEditJenisBarang(detectJenisFromIdOrName(item.id_barang, item.nama_barang));
  };

  const loadDataInventaris = useCallback(async (forceRefresh = false) => {
    try {
      setLoading(true);
      const result = await fetchImarohData("all", { forceRefresh });
      if (result && result.inventaris) {
        setInventarisList(result.inventaris);
      }

      const rawProfil = Array.isArray(result?.profil) ? result.profil[0] : result?.profil;
      const savedChips = parseStringList(rawProfil?.lokasi_chips);
      const savedHidden = parseStringList(rawProfil?.lokasi_hidden) || [];

      if (savedChips !== null) {
        setLokasiChips(savedChips);
      } else {
        const hiddenSet = new Set(savedHidden.map((h) => h.toLowerCase()));
        setLokasiChips(
          DEFAULT_LOKASI_SARAN.filter((lok) => !hiddenSet.has(lok.toLowerCase()))
        );
      }
    } catch (err) {
      console.error("Gagal memuat inventaris:", err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDataInventaris();
  }, [loadDataInventaris]);

  const persistLokasiChipsToSheet = async (nextChips: string[]) => {
    const prevChips = lokasiChips;
    const deduped = Array.from(
      new Map(
        nextChips
          .map((c) => normalizeSpaces(c))
          .filter(Boolean)
          .map((c) => [c.toLowerCase(), c])
      ).values()
    );
    setLokasiChips(deduped);

    const hiddenDefaults = DEFAULT_LOKASI_SARAN.filter(
      (def) => !deduped.some((c) => c.toLowerCase() === def.toLowerCase())
    );

    setSyncingChips(true);
    try {
      await postImarohAction({
        action: "updateProfil",
        lokasi_chips: JSON.stringify(deduped),
        lokasi_hidden: JSON.stringify(hiddenDefaults),
      });
      clearImarohCache("all");
    } catch (err) {
      setLokasiChips(prevChips);
      alert(
        err instanceof Error
          ? `Gagal menyinkronkan chip lokasi ke Sheets: ${err.message}`
          : "Gagal menyinkronkan chip lokasi ke Sheets."
      );
    } finally {
      setSyncingChips(false);
    }
  };

  // Daftar opsi lokasi unik dari data barang + chip aktif (untuk filter)
  const lokasiOptions = useMemo(() => {
    const mapLok = new Map<string, string>();
    inventarisList.forEach((item) => {
      const lok = String(item.lokasi || "").trim();
      if (!lok) return;
      const key = lok.toLowerCase();
      if (!mapLok.has(key)) mapLok.set(key, lok);
    });
    return Array.from(mapLok.values()).sort((a, b) => a.localeCompare(b, "id"));
  }, [inventarisList]);

  // Daftar semua lokasi yang pernah dipakai pada barang di database (termasuk yang salah ketik)
  const lokasiTerpakaiDiBarang = useMemo(() => {
    const counts = new Map<string, { label: string; count: number }>();
    inventarisList.forEach((item) => {
      const lok = String(item.lokasi || "").trim();
      if (!lok) return;
      const key = lok.toLowerCase();
      const prev = counts.get(key);
      if (prev) {
        prev.count += 1;
      } else {
        counts.set(key, { label: lok, count: 1 });
      }
    });
    return Array.from(counts.values()).sort((a, b) => a.label.localeCompare(b.label, "id"));
  }, [inventarisList]);

  // Daftar opsi kondisi unik
  const kondisiOptions = useMemo(() => {
    const base = ["Baik", "Kurang Baik", "Perbaikan", "Rusak"];
    const setKon = new Set<string>(base);
    inventarisList.forEach((item) => {
      const kon = String(item.kondisi || "").trim();
      if (kon) setKon.add(kon);
    });
    return Array.from(setKon);
  }, [inventarisList]);

  // Hasil penyaringan daftar inventaris
  const filteredInventaris = useMemo(() => {
    const qId = filterId.trim().toLowerCase();
    return inventarisList.filter((item) => {
      const idVal = String(item.id_barang || "").trim();
      const idLower = idVal.toLowerCase();
      const namaLower = String(item.nama_barang || "").toLowerCase();
      const konVal = String(item.kondisi || "").trim();
      const lokVal = String(item.lokasi || "").trim();

      if (filterPrefix !== "ALL" && !idVal.startsWith(filterPrefix)) {
        return false;
      }

      if (qId && !idLower.includes(qId) && !namaLower.includes(qId)) {
        return false;
      }

      if (filterKondisi !== "ALL" && konVal.toLowerCase() !== filterKondisi.toLowerCase()) {
        return false;
      }

      if (filterLokasi !== "ALL" && lokVal.toLowerCase() !== filterLokasi.toLowerCase()) {
        return false;
      }

      return true;
    });
  }, [inventarisList, filterId, filterPrefix, filterKondisi, filterLokasi]);

  const hasActiveFilter =
    filterId.trim() !== "" ||
    filterPrefix !== "ALL" ||
    filterKondisi !== "ALL" ||
    filterLokasi !== "ALL";

  const resetFilters = () => {
    setFilterId("");
    setFilterPrefix("ALL");
    setFilterKondisi("ALL");
    setFilterLokasi("ALL");
  };

  const handleRemoveChip = async (targetLok: string) => {
    const remaining = lokasiChips.filter(
      (lok) => lok.toLowerCase() !== targetLok.toLowerCase()
    );

    if (lokasi.trim().toLowerCase() === targetLok.toLowerCase()) {
      setLokasi(remaining[0] || "");
    }
    if (
      editingItem &&
      String(editingItem.lokasi || "").trim().toLowerCase() === targetLok.toLowerCase()
    ) {
      setEditingItem({ ...editingItem, lokasi: remaining[0] || "" });
    }

    await persistLokasiChipsToSheet(remaining);
  };

  const handleAddLokasiChip = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = normalizeSpaces(newLokasiChipInput);
    if (clean.length < 2) {
      alert("Nama chip lokasi minimal 2 karakter.");
      return;
    }
    if (lokasiChips.some((c) => c.toLowerCase() === clean.toLowerCase())) {
      alert(`Chip lokasi "${clean}" sudah ada di daftar pilihan cepat.`);
      return;
    }
    setNewLokasiChipInput("");
    await persistLokasiChipsToSheet([...lokasiChips, clean]);
  };

  const handleConfirmRenameLokasi = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!renamingOldLok) return;
    const oldName = normalizeSpaces(renamingOldLok);
    const newName = normalizeSpaces(renamingNewLok);
    if (newName.length < 2) {
      alert("Nama lokasi baru minimal 2 karakter.");
      return;
    }
    if (oldName === newName) {
      setRenamingOldLok(null);
      setRenamingNewLok("");
      return;
    }

    setSavingLokasiModal(true);
    try {
      const res = await postImarohAction({
        action: "renameLokasiInventaris",
        lokasi_lama: oldName,
        lokasi_baru: newName,
      });

      const replacedChips = lokasiChips.map((c) =>
        c.toLowerCase() === oldName.toLowerCase() ? newName : c
      );
      if (!replacedChips.some((c) => c.toLowerCase() === newName.toLowerCase())) {
        replacedChips.push(newName);
      }
      await persistLokasiChipsToSheet(replacedChips);

      if (lokasi.trim().toLowerCase() === oldName.toLowerCase()) {
        setLokasi(newName);
      }

      clearImarohCache("all");
      alert(res.message || `Lokasi "${oldName}" berhasil diubah menjadi "${newName}".`);
      setRenamingOldLok(null);
      setRenamingNewLok("");
      await loadDataInventaris(true);
    } catch (err) {
      alert(err instanceof Error ? err.message : "Gagal mengubah nama lokasi.");
    } finally {
      setSavingLokasiModal(false);
    }
  };

  const handleRestoreDefaultChips = async () => {
    await persistLokasiChipsToSheet(DEFAULT_LOKASI_SARAN);
    if (!lokasi.trim()) {
      setLokasi(DEFAULT_LOKASI_SARAN[0]);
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

  const handleTambah = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanJenis = normalizeSpaces(jenisBarang);
    const cleanNama = normalizeSpaces(namaBarang);
    const cleanLokasi = normalizeSpaces(lokasi) || "Ruang Utama Masjid";
    const cleanKondisi = normalizeSpaces(kondisi);
    const parsedJumlah = Number(jumlah);

    if (!VALID_JENIS_SET.has(cleanJenis)) {
      alert("Pilih jenis barang yang valid.");
      return;
    }
    if (cleanNama.length < 2) {
      alert("Harap isi nama barang minimal 2 karakter.");
      return;
    }
    if (jumlah === "" || !Number.isInteger(parsedJumlah) || parsedJumlah < 1) {
      alert("Jumlah barang baru harus berupa bilangan bulat minimal 1.");
      return;
    }
    if (!VALID_KONDISI_SET.has(cleanKondisi)) {
      alert("Pilih kondisi barang yang valid (Baik, Kurang Baik, Perbaikan, atau Rusak).");
      return;
    }
    if (cleanLokasi.length < 2) {
      alert("Lokasi penyimpanan minimal 2 karakter.");
      return;
    }

    setLoading(true);
    try {
      const res = await postImarohAction({
        action: "tambahInventaris",
        jenis_barang: cleanJenis,
        nama_barang: cleanNama,
        jumlah: parsedJumlah,
        kondisi: cleanKondisi,
        lokasi: cleanLokasi,
      });

      clearImarohCache("all");
      alert(
        res.message ||
          `Barang inventaris berhasil ditambahkan${res.id ? ` (ID: ${res.id})` : ""}.`
      );
      setNamaBarang("");
      setJumlah("");
      await loadDataInventaris(true);
    } catch (error) {
      console.error("Gagal menambah inventaris:", error);
      alert(error instanceof Error ? error.message : "Gagal menambah inventaris.");
    } finally {
      setLoading(false);
    }
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingItem) return;

    const currentId = normalizeSpaces(editingItem.id_barang);
    const cleanJenis = normalizeSpaces(editJenisBarang);
    const cleanNama = normalizeSpaces(editingItem.nama_barang);
    const cleanLokasi = normalizeSpaces(editingItem.lokasi) || "Ruang Utama Masjid";
    const cleanKondisi = normalizeSpaces(editingItem.kondisi || "Baik");
    const rawJumlah = editingItem.jumlah;
    const parsedJumlah = Number(rawJumlah);

    if (!currentId) {
      alert("ID barang tidak valid.");
      return;
    }
    if (!VALID_JENIS_SET.has(cleanJenis)) {
      alert("Pilih jenis barang yang valid.");
      return;
    }
    if (cleanNama.length < 2) {
      alert("Nama barang wajib diisi minimal 2 karakter.");
      return;
    }
    if (
      rawJumlah === "" ||
      rawJumlah === undefined ||
      rawJumlah === null ||
      !Number.isInteger(parsedJumlah) ||
      parsedJumlah < 0
    ) {
      alert("Jumlah barang harus berupa bilangan bulat minimal 0.");
      return;
    }
    if (!VALID_KONDISI_SET.has(cleanKondisi)) {
      alert("Pilih kondisi barang yang valid (Baik, Kurang Baik, Perbaikan, atau Rusak).");
      return;
    }
    if (cleanLokasi.length < 2) {
      alert("Lokasi penyimpanan minimal 2 karakter.");
      return;
    }

    const shouldRegenerateId = !currentId
      .toUpperCase()
      .startsWith(selectedEditJenisObj.prefix);

    setSavingEdit(true);
    try {
      const res = await postImarohAction({
        action: "editInventaris",
        id_barang: currentId,
        jenis_barang: cleanJenis,
        regenerasi_id: shouldRegenerateId,
        nama_barang: cleanNama,
        jumlah: parsedJumlah,
        kondisi: cleanKondisi,
        lokasi: cleanLokasi,
      });

      clearImarohCache("all");
      alert(
        res.message ||
          `Barang inventaris berhasil diperbarui${res.id ? ` (ID: ${res.id})` : ""}.`
      );
      setEditingItem(null);
      await loadDataInventaris(true);
    } catch (error) {
      console.error("Gagal mengupdate inventaris:", error);
      alert(error instanceof Error ? error.message : "Gagal mengupdate inventaris.");
    } finally {
      setSavingEdit(false);
    }
  };

  const handleDelete = async (id_barang: string) => {
    const cleanId = normalizeSpaces(id_barang);
    if (!cleanId) {
      alert("Barang ini belum memiliki ID Barang yang valid di Google Sheets.");
      return;
    }
    if (!confirm(`Yakin ingin menghapus barang dengan ID ${cleanId}?`)) return;

    try {
      const res = await postImarohAction({
        action: "hapusInventaris",
        id_barang: cleanId,
      });

      clearImarohCache("all");
      alert(res.message || "Barang inventaris berhasil dihapus.");
      await loadDataInventaris(true);
    } catch (error) {
      console.error("Gagal menghapus inventaris:", error);
      alert(error instanceof Error ? error.message : "Gagal menghapus inventaris.");
    }
  };

  return (
    <main className="min-h-screen bg-[#f8f9ff] text-[#0b1c30] p-4 md:p-8">
      <datalist id="lokasi-inventaris-saran">
        {lokasiChips.map((lok) => (
          <option key={lok} value={lok} />
        ))}
      </datalist>

      <div className="max-w-7xl mx-auto space-y-6">
        {/* Top Bar Hijau Gradasi */}
        <div className="relative overflow-hidden bg-gradient-to-br from-[#022c22] via-[#064e3b] to-[#047857] text-white p-6 rounded-3xl border border-emerald-500/30 shadow-lg flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
          <div className="relative z-10">
            <span className="text-[11px] uppercase font-bold tracking-wider text-emerald-300 bg-white/10 px-3 py-1 rounded-full border border-emerald-300/25 inline-block">
              Modul Inventaris Masjid
            </span>
            <h1 className="text-2xl font-extrabold text-white mt-2">
              Kelola Aset &amp; Inventaris
            </h1>
            <p className="text-xs text-emerald-100/85 mt-1">
              Catat, saring, dan perbarui data barang inventaris masjid agar sinkron dengan database.
            </p>
          </div>
          <div className="relative z-10 flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => router.push("/admin")}
              className="px-4 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-white border border-white/25 text-xs font-bold transition"
            >
              ← Kembali ke Dashboard Kas
            </button>
            <button
              type="button"
              onClick={handleLogout}
              className="px-4 py-2 rounded-xl bg-rose-500/20 hover:bg-rose-500/30 text-rose-100 border border-rose-300/35 text-xs font-bold transition"
            >
              Keluar
            </button>
          </div>
        </div>

        {/* Panduan Pengisian Collapsible */}
        <AdminGuideBanner module="inventaris" />

        {/* Form Tambah & Ringkasan */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="bg-white p-6 rounded-2xl shadow-sm border border-slate-200">
            <h2 className="font-bold text-lg text-[#0b1c30] mb-4">Tambah Barang Inventaris</h2>
            <form onSubmit={handleTambah} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Jenis Barang
                </label>
                <select
                  value={jenisBarang}
                  onChange={(e) => setJenisBarang(e.target.value)}
                  className="w-full px-4 py-2.5 rounded-xl border border-slate-300 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600"
                >
                  {JENIS_BARANG_OPTIONS.map((opt) => (
                    <option key={opt.label} value={opt.label}>
                      {opt.label} ({opt.prefix.slice(0, -1)})
                    </option>
                  ))}
                </select>
                <p className="mt-1 text-[11px] text-slate-500">
                  Format ID otomatis:{" "}
                  <span className="font-mono font-semibold text-emerald-700">
                    {selectedJenisObj.contoh}
                  </span>
                </p>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Nama Barang
                </label>
                <input
                  type="text"
                  value={namaBarang}
                  onChange={(e) => setNamaBarang(e.target.value)}
                  placeholder="Contoh: AC Daikin 2PK"
                  className="w-full px-4 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  required
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Jumlah</label>
                  <input
                    type="number"
                    min={1}
                    step={1}
                    value={jumlah}
                    onChange={(e) => setJumlah(e.target.value)}
                    placeholder="1"
                    className="w-full px-4 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Kondisi</label>
                  <select
                    value={kondisi}
                    onChange={(e) => setKondisi(e.target.value)}
                    className="w-full px-4 py-2.5 rounded-xl border border-slate-300 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  >
                    <option value="Baik">Baik</option>
                    <option value="Kurang Baik">Kurang Baik</option>
                    <option value="Perbaikan">Perbaikan</option>
                    <option value="Rusak">Rusak</option>
                  </select>
                </div>
              </div>

              <div>
                <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
                  <label className="block text-xs font-semibold text-slate-700">
                    Lokasi Penyimpanan
                  </label>
                  <div className="flex items-center gap-2">
                    {syncingChips && (
                      <span className="text-[10px] text-emerald-700 font-semibold">
                        Menyinkronkan ke Sheets...
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setRenamingOldLok(null);
                        setRenamingNewLok("");
                        setShowKelolaLokasi(true);
                      }}
                      className="px-2.5 py-1 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 text-[11px] font-bold transition"
                    >
                      ✏️ Kelola / Edit Salah Ketik Lokasi
                    </button>
                  </div>
                </div>
                <input
                  type="text"
                  list="lokasi-inventaris-saran"
                  value={lokasi}
                  onChange={(e) => setLokasi(e.target.value)}
                  placeholder="Ketik lokasi atau klik pilihan cepat di bawah"
                  className="w-full px-4 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  required
                />
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {lokasiChips.map((lok) => {
                    const active = lokasi.trim().toLowerCase() === lok.toLowerCase();
                    return (
                      <button
                        key={lok}
                        type="button"
                        onClick={() => setLokasi(lok)}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-medium transition border ${
                          active
                            ? "bg-emerald-600 text-white border-emerald-600"
                            : "bg-slate-50 text-slate-700 border-slate-200 hover:border-emerald-300"
                        }`}
                      >
                        {lok}
                      </button>
                    );
                  })}
                </div>
                <p className="mt-1.5 text-[11px] text-slate-400">
                  Chip lokasi tersinkron ke Google Sheets (HP &amp; PC). Gunakan{" "}
                  <strong>✏️ Kelola / Edit Salah Ketik Lokasi</strong> untuk tambah/hapus chip atau ubah nama ruangan sekaligus.
                </p>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full py-3 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-sm transition shadow-md disabled:opacity-50"
              >
                {loading ? "Menyimpan..." : "Tambah ke Inventaris"}
              </button>
            </form>
          </div>

          <div className="bg-white p-6 rounded-2xl shadow-sm border border-slate-200 flex flex-col justify-between">
            <div>
              <h2 className="font-bold text-lg text-[#0b1c30]">Informasi Aset</h2>
              <p className="text-xs text-slate-500 mt-1">
                Total jenis barang terdaftar di database:
              </p>
              <div className="mt-6 p-6 rounded-2xl bg-emerald-50 border border-emerald-100 flex items-center justify-between">
                <div>
                  <span className="text-xs text-emerald-800 font-semibold uppercase">
                    Total Jenis Barang
                  </span>
                  <h3 className="text-3xl font-extrabold text-emerald-700 mt-1">
                    {inventarisList.length} Item
                  </h3>
                </div>
                <span className="text-3xl">📦</span>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                clearImarohCache("all");
                loadDataInventaris(true);
              }}
              className="mt-6 w-full py-2.5 px-4 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold text-sm transition border border-slate-200"
            >
              🔄 Sinkronisasi Ulang Data
            </button>
          </div>
        </div>

        {/* Tabel Inventaris + Filter */}
        <div className="bg-white p-6 rounded-2xl shadow-sm border border-slate-200 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h2 className="font-bold text-lg text-[#0b1c30]">Daftar Inventaris Masjid</h2>
              <p className="text-xs text-slate-500">
                Menampilkan {filteredInventaris.length} dari {inventarisList.length} barang
              </p>
            </div>
            {hasActiveFilter && (
              <button
                type="button"
                onClick={resetFilters}
                className="self-start sm:self-auto px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold transition"
              >
                ✕ Reset Filter
              </button>
            )}
          </div>

          {/* Bar Filter: ID Barang, Kondisi, Lokasi */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 p-4 rounded-2xl bg-slate-50/80 border border-slate-200/80">
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                Cari ID / Nama Barang
              </label>
              <input
                type="text"
                value={filterId}
                onChange={(e) => setFilterId(e.target.value)}
                placeholder="Contoh: MBM-EL-001 atau AC"
                className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                Kategori ID Barang
              </label>
              <select
                value={filterPrefix}
                onChange={(e) => setFilterPrefix(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs focus:outline-none focus:ring-2 focus:ring-emerald-600"
              >
                <option value="ALL">Semua ID Barang</option>
                {JENIS_BARANG_OPTIONS.map((opt) => (
                  <option key={opt.prefix} value={opt.prefix}>
                    {opt.prefix.slice(0, -1)} — {opt.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                Filter Kondisi
              </label>
              <select
                value={filterKondisi}
                onChange={(e) => setFilterKondisi(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs focus:outline-none focus:ring-2 focus:ring-emerald-600"
              >
                <option value="ALL">Semua Kondisi</option>
                {kondisiOptions.map((kon) => (
                  <option key={kon} value={kon}>
                    {kon}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                Filter Lokasi
              </label>
              <select
                value={filterLokasi}
                onChange={(e) => setFilterLokasi(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs focus:outline-none focus:ring-2 focus:ring-emerald-600"
              >
                <option value="ALL">Semua Lokasi</option>
                {lokasiOptions.map((lok) => (
                  <option key={lok} value={lok}>
                    {lok}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Tampilan Kartu Mobile (md:hidden) */}
          <div className="md:hidden space-y-3">
            {filteredInventaris.length > 0 ? (
              filteredInventaris.map((item, idx) => (
                <div
                  key={`${item.id_barang || "row"}-m-${idx}`}
                  className="p-4 rounded-2xl border border-slate-200 bg-slate-50/50 space-y-2.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-[11px] font-bold text-emerald-700 truncate">
                      {item.id_barang || "-"}
                    </span>
                    <span
                      className={`px-2.5 py-0.5 rounded-full font-semibold text-[10px] shrink-0 ${getKondisiBadgeClass(
                        item.kondisi
                      )}`}
                    >
                      {item.kondisi || "Baik"}
                    </span>
                  </div>

                  <p className="text-sm font-semibold text-slate-900 leading-snug">
                    {item.nama_barang || "-"}
                  </p>

                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 pt-1">
                    <span className="px-2.5 py-0.5 rounded-lg bg-white border border-slate-200 text-[11px] font-medium text-slate-700">
                      📍 {item.lokasi || "-"}
                    </span>
                    <strong className="text-slate-900 font-extrabold">
                      {item.jumlah ?? 0} Unit
                    </strong>
                  </div>

                  <div className="grid grid-cols-2 gap-2 pt-2 border-t border-slate-200/70">
                    <button
                      type="button"
                      onClick={() => openEditModal(item)}
                      className="py-2 px-3 bg-amber-500 hover:bg-amber-600 text-white rounded-xl text-xs font-semibold transition"
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelete(item.id_barang || "")}
                      className="py-2 px-3 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-xs font-semibold transition"
                    >
                      Hapus
                    </button>
                  </div>
                </div>
              ))
            ) : (
              <div className="p-6 text-center text-xs text-slate-400 rounded-2xl border border-slate-100 bg-slate-50/50">
                {inventarisList.length === 0
                  ? "Belum ada data inventaris yang tercatat."
                  : "Tidak ada barang inventaris yang cocok dengan filter yang dipilih."}
              </div>
            )}
          </div>

          {/* Tampilan Tabel Desktop (hidden md:block) */}
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-left text-xs text-slate-600">
              <thead className="bg-slate-50 text-slate-700 uppercase font-semibold border-b border-slate-200">
                <tr>
                  <th className="p-3">ID Barang</th>
                  <th className="p-3">Nama Barang</th>
                  <th className="p-3 text-center">Jumlah</th>
                  <th className="p-3">Kondisi</th>
                  <th className="p-3">Lokasi</th>
                  <th className="p-3 text-center">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredInventaris.length > 0 ? (
                  filteredInventaris.map((item, idx) => (
                    <tr
                      key={`${item.id_barang || "row"}-d-${idx}`}
                      className="hover:bg-slate-50 transition"
                    >
                      <td className="p-3 font-mono font-semibold text-emerald-700 whitespace-nowrap">
                        {item.id_barang || "-"}
                      </td>
                      <td className="p-3 font-medium text-slate-900">{item.nama_barang || "-"}</td>
                      <td className="p-3 text-center font-bold text-slate-800">
                        {item.jumlah ?? 0}
                      </td>
                      <td className="p-3 whitespace-nowrap">
                        <span
                          className={`px-2.5 py-1 rounded-full font-semibold text-[11px] ${getKondisiBadgeClass(
                            item.kondisi
                          )}`}
                        >
                          {item.kondisi || "Baik"}
                        </span>
                      </td>
                      <td className="p-3 text-slate-700">{item.lokasi || "-"}</td>
                      <td className="p-3 text-center space-x-2 whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => openEditModal(item)}
                          className="px-3 py-1.5 bg-amber-500 hover:bg-amber-600 text-white rounded-lg text-xs font-semibold transition"
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(item.id_barang || "")}
                          className="px-3 py-1.5 bg-rose-600 hover:bg-rose-700 text-white rounded-lg text-xs font-semibold transition"
                        >
                          Hapus
                        </button>
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan={6} className="p-8 text-center text-slate-400">
                      {inventarisList.length === 0
                        ? "Belum ada data inventaris yang tercatat."
                        : "Tidak ada barang inventaris yang cocok dengan filter yang dipilih."}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* MODAL KELOLA CHIP & RENAME SALAH KETIK LOKASI */}
      {showKelolaLokasi && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4 overflow-y-auto">
          <div className="bg-white rounded-3xl max-w-lg w-full p-6 shadow-2xl border border-slate-100 text-slate-800 space-y-5 my-auto">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-lg font-bold text-[#0b1c30]">
                  Kelola Chip &amp; Perbaiki Salah Ketik Lokasi
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Perubahan otomatis tersimpan ke Google Sheets sehingga langsung sinkron antara HP dan PC.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowKelolaLokasi(false)}
                className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-600 text-xs font-bold"
              >
                ✕
              </button>
            </div>

            {/* Tambah chip baru */}
            <form onSubmit={handleAddLokasiChip} className="flex gap-2">
              <input
                type="text"
                value={newLokasiChipInput}
                onChange={(e) => setNewLokasiChipInput(e.target.value)}
                placeholder="Tambah chip ruangan baru (misal: Gudang Lantai 2)"
                className="flex-1 px-3.5 py-2 rounded-xl border border-slate-300 text-xs focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
              <button
                type="submit"
                disabled={syncingChips || !newLokasiChipInput.trim()}
                className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold disabled:opacity-50"
              >
                + Tambah
              </button>
            </form>

            {/* Daftar chip aktif */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-700">
                  Chip Pilihan Cepat Aktif ({lokasiChips.length})
                </span>
                <button
                  type="button"
                  onClick={handleRestoreDefaultChips}
                  disabled={syncingChips}
                  className="text-[11px] font-semibold text-emerald-700 hover:underline disabled:opacity-50"
                >
                  Pulihkan Bawaan
                </button>
              </div>
              <div className="flex flex-wrap gap-1.5 p-3 rounded-2xl bg-slate-50 border border-slate-200 max-h-40 overflow-y-auto">
                {lokasiChips.length === 0 ? (
                  <p className="text-xs text-slate-400">Tidak ada chip aktif.</p>
                ) : (
                  lokasiChips.map((lok) => (
                    <div
                      key={lok}
                      className="inline-flex items-center rounded-lg bg-white border border-slate-200 text-[11px] font-medium text-slate-700 overflow-hidden"
                    >
                      <span className="px-2.5 py-1">{lok}</span>
                      <button
                        type="button"
                        onClick={() => {
                          setRenamingOldLok(lok);
                          setRenamingNewLok(lok);
                        }}
                        title="Edit nama chip / lokasi"
                        className="px-1.5 py-1 border-l border-slate-200 hover:bg-amber-50 text-amber-700 font-bold"
                      >
                        ✎
                      </button>
                      <button
                        type="button"
                        onClick={() => handleRemoveChip(lok)}
                        title="Hapus chip"
                        className="px-1.5 py-1 border-l border-slate-200 hover:bg-rose-50 text-rose-600 font-bold"
                      >
                        ✕
                      </button>
                    </div>
                  ))
                )}
              </div>
            </div>

            {/* Daftar lokasi yang sudah tercatat di data barang (untuk koreksi salah ketik massal) */}
            <div className="space-y-2">
              <span className="text-xs font-bold text-slate-700 block">
                Lokasi Tercatat di Data Barang ({lokasiTerpakaiDiBarang.length})
              </span>
              <div className="divide-y divide-slate-100 rounded-2xl border border-slate-200 max-h-48 overflow-y-auto">
                {lokasiTerpakaiDiBarang.map((entry) => (
                  <div
                    key={entry.label}
                    className="px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs bg-white"
                  >
                    <div>
                      <span className="font-semibold text-slate-800">{entry.label}</span>
                      <span className="ml-2 text-[11px] text-slate-400">
                        ({entry.count} barang)
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setRenamingOldLok(entry.label);
                        setRenamingNewLok(entry.label);
                      }}
                      className="px-2.5 py-1 rounded-lg bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 text-[11px] font-bold"
                    >
                      Perbaiki / Rename
                    </button>
                  </div>
                ))}
              </div>
            </div>

            {/* Form inline rename lokasi */}
            {renamingOldLok && (
              <form
                onSubmit={handleConfirmRenameLokasi}
                className="p-3.5 rounded-2xl bg-amber-50 border border-amber-200 space-y-2.5"
              >
                <p className="text-xs font-bold text-amber-950">
                  Ubah nama lokasi &ldquo;{renamingOldLok}&rdquo; menjadi:
                </p>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={renamingNewLok}
                    onChange={(e) => setRenamingNewLok(e.target.value)}
                    className="flex-1 px-3 py-2 rounded-xl border border-amber-300 bg-white text-xs focus:outline-none focus:ring-2 focus:ring-amber-500"
                    required
                  />
                  <button
                    type="submit"
                    disabled={savingLokasiModal}
                    className="px-3.5 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold disabled:opacity-50"
                  >
                    {savingLokasiModal ? "Menyimpan..." : "Terapkan"}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setRenamingOldLok(null);
                      setRenamingNewLok("");
                    }}
                    className="px-3 py-2 rounded-xl bg-white border border-slate-300 text-xs font-semibold text-slate-600"
                  >
                    Batal
                  </button>
                </div>
              </form>
            )}

            <div className="flex justify-end pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setShowKelolaLokasi(false)}
                className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold"
              >
                Selesai
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL EDIT INVENTARIS */}
      {editingItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4 overflow-y-auto">
          <div className="bg-white rounded-3xl max-w-md w-full max-h-[90dvh] overflow-y-auto p-6 shadow-2xl border border-slate-100 text-slate-800 my-auto">
            <h3 className="text-lg font-bold text-[#0b1c30] mb-1">Edit Inventaris</h3>
            <p className="text-xs text-slate-500 mb-4 font-mono">ID: {editingItem.id_barang}</p>

            <form onSubmit={handleSaveEdit} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Jenis Barang
                </label>
                <select
                  value={editJenisBarang}
                  onChange={(e) => setEditJenisBarang(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600"
                >
                  {JENIS_BARANG_OPTIONS.map((opt) => (
                    <option key={opt.label} value={opt.label}>
                      {opt.label} ({opt.prefix.slice(0, -1)})
                    </option>
                  ))}
                </select>
                {!String(editingItem.id_barang || "")
                  .trim()
                  .toUpperCase()
                  .startsWith(selectedEditJenisObj.prefix) && (
                  <p className="mt-1 text-[11px] text-amber-700">
                    Jenis berbeda dari ID saat ini — ID akan otomatis diperbarui ke prefix{" "}
                    <span className="font-mono font-semibold">{selectedEditJenisObj.prefix}</span>.
                  </p>
                )}
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Nama Barang
                </label>
                <input
                  type="text"
                  value={editingItem.nama_barang || ""}
                  onChange={(e) => setEditingItem({ ...editingItem, nama_barang: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  required
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Jumlah</label>
                  <input
                    type="number"
                    min={0}
                    step={1}
                    value={editingItem.jumlah ?? ""}
                    onChange={(e) =>
                      setEditingItem({
                        ...editingItem,
                        jumlah: e.target.value === "" ? "" : Number(e.target.value),
                      })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Kondisi</label>
                  <select
                    value={editingItem.kondisi || "Baik"}
                    onChange={(e) => setEditingItem({ ...editingItem, kondisi: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  >
                    <option value="Baik">Baik</option>
                    <option value="Kurang Baik">Kurang Baik</option>
                    <option value="Perbaikan">Perbaikan</option>
                    <option value="Rusak">Rusak</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Lokasi</label>
                <input
                  type="text"
                  list="lokasi-inventaris-saran"
                  value={editingItem.lokasi || ""}
                  onChange={(e) => setEditingItem({ ...editingItem, lokasi: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  required
                />
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {lokasiChips.map((lok) => {
                    const active =
                      String(editingItem.lokasi || "").trim().toLowerCase() === lok.toLowerCase();
                    return (
                      <button
                        key={lok}
                        type="button"
                        onClick={() => setEditingItem({ ...editingItem, lokasi: lok })}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-medium transition border ${
                          active
                            ? "bg-emerald-600 text-white border-emerald-600"
                            : "bg-slate-50 text-slate-700 border-slate-200 hover:border-emerald-300"
                        }`}
                      >
                        {lok}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-4 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setEditingItem(null)}
                  className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-medium transition"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={savingEdit}
                  className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold transition shadow-md disabled:opacity-50"
                >
                  {savingEdit ? "Menyimpan..." : "Simpan Perubahan"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </main>
  );
}
