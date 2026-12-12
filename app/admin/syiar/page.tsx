"use client";

import { useState, useEffect, useRef, ChangeEvent } from "react";
import { useRouter } from "next/navigation";
import AdminGuideBanner from "@/components/admin/AdminGuideBanner";
import {
  buildPhotoCandidates,
  InfoUtamaItem,
  KontakWaItem,
  normalizeDriveImageUrl,
  PaketQurbanItem,
  slugifySyiar,
  SyiarProgramRecord,
} from "@/lib/syiar";

type KategoriFormMode = "infaq_syiar" | "pendaftaran_paket" | "umum" | "universal";

function detectInitialFormMode(item: SyiarProgramRecord): KategoriFormMode {
  const hasPaket = Array.isArray(item.paket_list) && item.paket_list.length > 0;
  const hay = `${item.badge || ""} ${item.judul || ""} ${item.slug || ""}`.toLowerCase();

  if (hasPaket || /\b(daftar|pendaftaran|qurban|tabungan|angsuran)\b/.test(hay)) {
    return "pendaftaran_paket";
  }
  if (/jum['’]?at|infaq|donasi|ramadhan|phbi|syiar/.test(hay)) {
    return "infaq_syiar";
  }
  if (/kajian|rutin|majelis|info/.test(hay)) {
    return "umum";
  }
  return "universal";
}

async function compressImageFile(file: File, maxWidth = 1280, quality = 0.8): Promise<File> {
  if (!file.type.startsWith("image/")) return file;

  try {
    const bitmap = await createImageBitmap(file);
    const scale = bitmap.width > maxWidth ? maxWidth / bitmap.width : 1;
    const targetWidth = Math.max(1, Math.round(bitmap.width * scale));
    const targetHeight = Math.max(1, Math.round(bitmap.height * scale));

    const canvas = document.createElement("canvas");
    canvas.width = targetWidth;
    canvas.height = targetHeight;

    const ctx = canvas.getContext("2d");
    if (!ctx) {
      bitmap.close();
      return file;
    }

    ctx.drawImage(bitmap, 0, 0, targetWidth, targetHeight);
    bitmap.close();

    const blob: Blob | null = await new Promise((resolve) =>
      canvas.toBlob((b) => resolve(b), "image/jpeg", quality)
    );

    if (!blob) return file;
    const baseName = file.name.replace(/\.[^.]+$/, "") || "foto-syiar";
    return new File([blob], `${baseName}.jpg`, { type: "image/jpeg" });
  } catch {
    return file;
  }
}

export default function AdminSyiarPage() {
  const router = useRouter();
  const posterInputRef = useRef<HTMLInputElement | null>(null);
  const galleryInputRef = useRef<HTMLInputElement | null>(null);

  const [items, setItems] = useState<SyiarProgramRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploadingPoster, setUploadingPoster] = useState(false);
  const [uploadingGallery, setUploadingGallery] = useState(false);
  const [uploadStatusText, setUploadStatusText] = useState("");

  const [editingId, setEditingId] = useState<string | null>(null);
  const [kategoriMode, setKategoriMode] = useState<KategoriFormMode>("pendaftaran_paket");
  const [showPaketInUniversal, setShowPaketInUniversal] = useState(false);
  const [slug, setSlug] = useState("");
  const [slugTouched, setSlugTouched] = useState(false);
  const [badge, setBadge] = useState("Syiar Qurban");
  const [judul, setJudul] = useState("");
  const [subjudul, setSubjudul] = useState("");
  const [ringkasan, setRingkasan] = useState("");
  const [deskripsi, setDeskripsi] = useState("");
  const [posterUrl, setPosterUrl] = useState("");
  const [posterFallbackIdx, setPosterFallbackIdx] = useState(0);
  const [galeriFoto, setGaleriFoto] = useState<string[]>([]);
  const [bulkFotoInput, setBulkFotoInput] = useState("");
  const [dalilTeks, setDalilTeks] = useState("");
  const [dalilSumber, setDalilSumber] = useState("");
  const [urutan, setUrutan] = useState(1);
  const [tampilPublik, setTampilPublik] = useState(true);

  const [infoUtama, setInfoUtama] = useState<InfoUtamaItem[]>([
    { label: "Penyelenggara", nilai: "Takmir Masjid Baitul Mu'minin" },
  ]);
  const [paketList, setPaketList] = useState<PaketQurbanItem[]>([]);
  const [kontakWa, setKontakWa] = useState<KontakWaItem[]>([
    { nama: "Takmir / Panitia", nomorTampil: "", waLink: "" },
  ]);

  const loadSyiar = async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/syiar?all=1", { cache: "no-store" });
      const data = await res.json();
      if (data?.ok && Array.isArray(data.items)) {
        setItems(data.items);
      }
    } catch (err) {
      console.error("Gagal memuat data syiar:", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadSyiar();
  }, []);

  const handleKategoriModeChange = (nextMode: KategoriFormMode) => {
    setKategoriMode(nextMode);

    if (nextMode === "infaq_syiar") {
      if (!badge.trim() || badge === "Syiar Qurban" || badge === "Kajian Rutin") {
        setBadge("Syiar Jum'at");
      }
      setPaketList([]);
      setShowPaketInUniversal(false);
    } else if (nextMode === "pendaftaran_paket") {
      if (!badge.trim() || badge === "Syiar Jum'at" || badge === "Kajian Rutin") {
        setBadge("Syiar Qurban");
      }
      setShowPaketInUniversal(true);
    } else if (nextMode === "umum") {
      if (!badge.trim() || badge === "Syiar Jum'at" || badge === "Syiar Qurban") {
        setBadge("Kajian Rutin");
      }
      setPaketList([]);
      setShowPaketInUniversal(false);
    } else {
      setShowPaketInUniversal(paketList.length > 0);
    }
  };

  const resetForm = () => {
    setEditingId(null);
    setKategoriMode("pendaftaran_paket");
    setShowPaketInUniversal(false);
    setSlug("");
    setSlugTouched(false);
    setBadge("Syiar Qurban");
    setJudul("");
    setSubjudul("");
    setRingkasan("");
    setDeskripsi("");
    setPosterUrl("");
    setPosterFallbackIdx(0);
    setGaleriFoto([]);
    setBulkFotoInput("");
    setDalilTeks("");
    setDalilSumber("");
    setUrutan(items.length + 1);
    setTampilPublik(true);
    setUploadStatusText("");
    setInfoUtama([{ label: "Penyelenggara", nilai: "Takmir Masjid Baitul Mu'minin" }]);
    setPaketList([]);
    setKontakWa([{ nama: "Takmir / Panitia", nomorTampil: "", waLink: "" }]);
  };

  const handleStartEdit = (item: SyiarProgramRecord) => {
    const detectedMode = detectInitialFormMode(item);
    const loadedPaket = Array.isArray(item.paket_list) ? item.paket_list : [];
    setEditingId(item.id || null);
    setKategoriMode(detectedMode);
    setShowPaketInUniversal(loadedPaket.length > 0);
    setSlug(item.slug || "");
    setSlugTouched(true);
    setBadge(item.badge || "Syiar Masjid");
    setJudul(item.judul || "");
    setSubjudul(item.subjudul || "");
    setRingkasan(item.ringkasan || "");
    setDeskripsi(item.deskripsi || "");
    setPosterUrl(item.poster_url || "");
    setPosterFallbackIdx(0);
    setGaleriFoto(Array.isArray(item.galeri_foto) ? item.galeri_foto : []);
    setBulkFotoInput("");
    setDalilTeks(item.dalil_teks || "");
    setDalilSumber(item.dalil_sumber || "");
    setUrutan(item.urutan || 1);
    setTampilPublik(item.tampil_publik !== false);
    setUploadStatusText("");
    setInfoUtama(Array.isArray(item.info_utama) && item.info_utama.length > 0 ? item.info_utama : []);
    setPaketList(loadedPaket);
    setKontakWa(Array.isArray(item.kontak_wa) && item.kontak_wa.length > 0 ? item.kontak_wa : []);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const uploadSingleCompressedPhoto = async (rawFile: File, labelPrefix: string): Promise<string> => {
    const compressedFile = await compressImageFile(rawFile, 1280, 0.8);
    const body = new FormData();
    body.append("file", compressedFile);
    body.append("judul", `${labelPrefix}-${judul.trim() || "syiar"}`);

    const res = await fetch("/api/upload-kegiatan", {
      method: "POST",
      body,
    });

    const data = await res.json().catch(() => null);
    if (!res.ok || !data?.ok) {
      throw new Error(data?.error || data?.message || "Gagal mengunggah foto ke Google Drive.");
    }

    const directUrl =
      data.lh3Url ||
      (data.fileId ? `https://lh3.googleusercontent.com/d/${data.fileId}` : "") ||
      (data.url ? normalizeDriveImageUrl(String(data.url)) : "");

    if (!directUrl) {
      throw new Error("Respons upload tidak mengembalikan URL gambar / fileId.");
    }

    return directUrl;
  };

  const handlePosterGalleryUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setUploadingPoster(true);
    try {
      setUploadStatusText("Mengompres & mengunggah poster...");
      const directUrl = await uploadSingleCompressedPhoto(file, "poster");
      setPosterUrl(directUrl);
      setPosterFallbackIdx(0);
      setUploadStatusText("Poster berhasil dikompres & diunggah ke Google Drive.");
    } catch (err) {
      setUploadStatusText("");
      alert(err instanceof Error ? err.message : "Gagal mengunggah poster dari galeri.");
    } finally {
      setUploadingPoster(false);
      e.target.value = "";
    }
  };

  const handleGalleryUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;

    setUploadingGallery(true);
    try {
      const uploadedUrls: string[] = [];

      for (let i = 0; i < files.length; i++) {
        setUploadStatusText(`Mengompres & mengunggah foto dokumentasi ${i + 1} dari ${files.length}...`);
        const directUrl = await uploadSingleCompressedPhoto(files[i], "dokumentasi");
        uploadedUrls.push(directUrl);
      }

      if (uploadedUrls.length > 0) {
        setGaleriFoto((prev) =>
          Array.from(
            new Set([
              ...prev.map((u) => normalizeDriveImageUrl(u)).filter(Boolean),
              ...uploadedUrls,
            ])
          )
        );
        setUploadStatusText(`${uploadedUrls.length} foto dokumentasi berhasil dikompres & masuk ke daftar.`);
      }
    } catch (err) {
      setUploadStatusText("");
      alert(err instanceof Error ? err.message : "Gagal mengunggah foto dokumentasi dari galeri.");
    } finally {
      setUploadingGallery(false);
      e.target.value = "";
    }
  };

  const handleAddBulkPhotos = () => {
    const parsed = bulkFotoInput
      .split(/[\n,]+/)
      .map((s) => normalizeDriveImageUrl(s.trim()))
      .filter(Boolean);

    if (parsed.length === 0) return;
    setGaleriFoto((prev) => Array.from(new Set([...prev, ...parsed])));
    setBulkFotoInput("");
  };

  const handleLogout = async () => {
    try {
      await fetch("/api/auth/logout", { method: "POST" });
    } catch {}
    router.replace("/admin/login");
    router.refresh();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (uploadingPoster || uploadingGallery) {
      alert("Tunggu proses upload foto selesai terlebih dahulu.");
      return;
    }

    if (!judul.trim()) {
      alert("Judul program wajib diisi.");
      return;
    }

    setSaving(true);
    try {
      const normalizedPoster = normalizeDriveImageUrl(posterUrl);
      const pendingBulk = bulkFotoInput
        .split(/[\n,]+/)
        .map((s) => normalizeDriveImageUrl(s.trim()))
        .filter(Boolean);

      const normalizedGaleri = Array.from(
        new Set([
          ...galeriFoto.map((u) => normalizeDriveImageUrl(u)).filter(Boolean),
          ...pendingBulk,
        ])
      );

      const finalPaketList =
        kategoriMode === "pendaftaran_paket" ||
        (kategoriMode === "universal" && showPaketInUniversal)
          ? paketList
          : [];

      const res = await fetch("/api/syiar", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: editingId,
          slug: slugifySyiar(slug || judul),
          badge,
          judul,
          subjudul,
          ringkasan,
          deskripsi,
          poster_url: normalizedPoster,
          galeri_foto: normalizedGaleri,
          dalil_teks: dalilTeks,
          dalil_sumber: dalilSumber,
          info_utama: infoUtama,
          paket_list: finalPaketList,
          kontak_wa: kontakWa,
          urutan,
          tampil_publik: tampilPublik,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        throw new Error(data.error || "Gagal menyimpan program syiar.");
      }
      alert(data.message || "Program syiar berhasil disimpan.");
      resetForm();
      await loadSyiar();
    } catch (err) {
      alert(err instanceof Error ? err.message : "Gagal menyimpan data syiar.");
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (item: SyiarProgramRecord) => {
    if (!item.id) return;
    if (!confirm(`Yakin ingin menghapus program "${item.judul}"?`)) return;
    try {
      const res = await fetch("/api/syiar", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "delete", id: item.id }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        throw new Error(data.error || "Gagal menghapus program.");
      }
      if (editingId === item.id) resetForm();
      await loadSyiar();
    } catch (err) {
      alert(err instanceof Error ? err.message : "Gagal menghapus program.");
    }
  };

  const posterCandidates = buildPhotoCandidates(posterUrl);
  const activePosterPreview =
    posterFallbackIdx < posterCandidates.length ? posterCandidates[posterFallbackIdx] : "";

  const isAnyUploading = uploadingPoster || uploadingGallery;
  const showPaketSection =
    kategoriMode === "pendaftaran_paket" ||
    (kategoriMode === "universal" && showPaketInUniversal);

  return (
    <main className="min-h-screen bg-[#f8f9ff] text-[#0b1c30] p-4 md:p-8">
      <div className="max-w-5xl mx-auto space-y-6">
        {/* Top Bar Hijau Gradasi */}
        <div className="relative overflow-hidden bg-gradient-to-br from-[#022c22] via-[#064e3b] to-[#047857] text-white p-6 rounded-3xl border border-emerald-500/30 shadow-lg flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
          <div className="relative z-10">
            <span className="text-[11px] uppercase font-bold tracking-wider text-emerald-300 bg-white/10 px-3 py-1 rounded-full border border-emerald-300/25 inline-block">
              Modul Syiar &amp; Program Qurban
            </span>
            <h1 className="text-2xl font-extrabold text-white mt-2">
              Kelola Program Syiar &amp; Tabungan Qurban
            </h1>
            <p className="text-xs text-emerald-100/85 mt-1">
              Atur poster &amp; foto dokumentasi dari galeri HP atau Google Drive, dalil, informasi utama, paket Qurban, serta kontak WhatsApp panitia.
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
        <AdminGuideBanner module="syiar" />

        <div className="bg-white p-6 md:p-7 rounded-2xl shadow-sm border border-slate-200">
          <div className="flex items-center justify-between gap-2 mb-4">
            <div>
              <h2 className="font-bold text-lg text-[#0b1c30]">
                {editingId ? `Edit Program (${slug})` : "Tambah Program Syiar / Qurban Baru"}
              </h2>
              <p className="text-xs text-slate-500">
                Slug otomatis membentuk URL halaman detail:{" "}
                <code className="font-mono">/syiar/{slug || "nama-program"}</code>
              </p>
            </div>
            {editingId && (
              <button
                type="button"
                onClick={resetForm}
                className="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold transition"
              >
                Batal Edit
              </button>
            )}
          </div>

          {uploadStatusText && (
            <div className="mb-4 p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-semibold text-emerald-900">
              {uploadStatusText}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-5">
            {/* Dropdown Kategori Program + Opsi Universal */}
            <div className="p-4 rounded-2xl bg-emerald-50/50 border border-emerald-200/80 grid grid-cols-1 sm:grid-cols-2 gap-4 items-end">
              <div>
                <label className="block text-xs font-bold text-emerald-950 mb-1">
                  Kategori Program (Menyesuaikan Form &amp; CTA Detail)
                </label>
                <select
                  value={kategoriMode}
                  onChange={(e) => handleKategoriModeChange(e.target.value as KategoriFormMode)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-emerald-300 bg-white text-xs font-bold text-slate-800"
                >
                  <option value="infaq_syiar">Syiar &amp; Infaq (Sholat Jum&apos;at / PHBI / Donasi)</option>
                  <option value="pendaftaran_paket">Paket / Tabungan / Pendaftaran (Qurban)</option>
                  <option value="umum">Kajian &amp; Informasi Rutin</option>
                  <option value="universal">Universal / Kategori Bebas (Custom)</option>
                </select>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600">
                <span>
                  {kategoriMode === "infaq_syiar" &&
                    "Fokus infaq/QRIS & kontak takmir tanpa blok paket angsuran."}
                  {kategoriMode === "pendaftaran_paket" &&
                    "Menampilkan blok paket/angsuran & alur pendaftaran/WA."}
                  {kategoriMode === "umum" &&
                    "Mode informasi kajian/agenda rutin tanpa paket angsuran."}
                  {kategoriMode === "universal" &&
                    "Bebas atur label/badge & opsi paket untuk program baru."}
                </span>
                {kategoriMode === "universal" && (
                  <button
                    type="button"
                    onClick={() => setShowPaketInUniversal((prev) => !prev)}
                    className="px-2.5 py-1 rounded-lg bg-white hover:bg-emerald-100 text-emerald-800 border border-emerald-300 font-bold"
                  >
                    {showPaketInUniversal ? "Sembunyikan Paket" : "+ Tampilkan Paket"}
                  </button>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Badge / Label *
                </label>
                <input
                  type="text"
                  value={badge}
                  onChange={(e) => setBadge(e.target.value)}
                  placeholder="Syiar Jum'at / Kajian Rutin / Syiar Qurban"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
                  required
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Slug URL *
                </label>
                <input
                  type="text"
                  value={slug}
                  onChange={(e) => {
                    setSlugTouched(true);
                    setSlug(slugifySyiar(e.target.value));
                  }}
                  placeholder="sholat-jumat-perdana-baitul-muminin"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm font-mono"
                  required
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Urutan</label>
                  <input
                    type="number"
                    min={1}
                    value={urutan}
                    onChange={(e) => setUrutan(Number(e.target.value) || 1)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Status</label>
                  <select
                    value={tampilPublik ? "ya" : "tidak"}
                    onChange={(e) => setTampilPublik(e.target.value === "ya")}
                    className="w-full px-2.5 py-2.5 rounded-xl border border-slate-300 text-xs font-semibold bg-white"
                  >
                    <option value="ya">Tayang</option>
                    <option value="tidak">Sembunyi</option>
                  </select>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Judul Program *
                </label>
                <input
                  type="text"
                  value={judul}
                  onChange={(e) => {
                    const val = e.target.value;
                    setJudul(val);
                    if (!slugTouched) setSlug(slugifySyiar(val));
                  }}
                  placeholder="Contoh: Ayoo Menabung Qurban Baitul Mu'minin"
                  className="w-full px-4 py-2.5 rounded-xl border border-slate-300 text-sm"
                  required
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Subjudul</label>
                <input
                  type="text"
                  value={subjudul}
                  onChange={(e) => setSubjudul(e.target.value)}
                  placeholder="Persiapkan Ibadah Qurban Anda Lebih Awal & Mudah"
                  className="w-full px-4 py-2.5 rounded-xl border border-slate-300 text-sm"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Ringkasan Kartu Beranda *
              </label>
              <textarea
                rows={2}
                value={ringkasan}
                onChange={(e) => setRingkasan(e.target.value)}
                placeholder="Teks ringkas yang muncul pada kartu program di halaman depan..."
                className="w-full px-4 py-2.5 rounded-xl border border-slate-300 text-xs"
                required
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Deskripsi Lengkap Halaman Detail
              </label>
              <textarea
                rows={3}
                value={deskripsi}
                onChange={(e) => setDeskripsi(e.target.value)}
                placeholder="Penjelasan lengkap mengenai program syiar atau tabungan qurban..."
                className="w-full px-4 py-2.5 rounded-xl border border-slate-300 text-xs"
              />
            </div>

            <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="block text-xs font-semibold text-slate-700">
                  Poster Program (Galeri HP atau Link Google Drive)
                </label>

                <button
                  type="button"
                  disabled={isAnyUploading}
                  onClick={() => posterInputRef.current?.click()}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-[11px] font-extrabold transition border ${
                    isAnyUploading
                      ? "bg-slate-100 text-slate-400 border-slate-200 cursor-not-allowed"
                      : "bg-emerald-600 hover:bg-emerald-700 text-white border-emerald-700 shadow-2xs"
                  }`}
                >
                  <span>📷</span>
                  <span>{uploadingPoster ? "Mengunggah Poster..." : "Upload Poster dari HP"}</span>
                </button>

                <input
                  ref={posterInputRef}
                  type="file"
                  accept="image/*"
                  disabled={isAnyUploading}
                  onChange={handlePosterGalleryUpload}
                  className="hidden"
                />
              </div>

              <input
                type="text"
                value={posterUrl}
                onChange={(e) => {
                  setPosterUrl(e.target.value);
                  setPosterFallbackIdx(0);
                }}
                onBlur={() => setPosterUrl((prev) => normalizeDriveImageUrl(prev))}
                placeholder="Pilih poster dari galeri HP atau tempel link Google Drive / path /nama-file.jpg"
                className="w-full px-4 py-2.5 rounded-xl border border-slate-300 text-xs bg-white font-mono"
              />
              {activePosterPreview && (
                <div className="flex items-center gap-4">
                  <img
                    src={activePosterPreview}
                    alt="Pratinjau Poster"
                    onError={() => setPosterFallbackIdx((i) => i + 1)}
                    className="w-24 h-32 object-cover rounded-xl border border-slate-300 bg-white"
                  />
                  <p className="text-[11px] text-slate-500">
                    Poster dari galeri HP otomatis dikompres &amp; diubah ke format gambar langsung Google Drive.
                  </p>
                </div>
              )}
            </div>

            {/* Slot CRUD Foto Dokumentasi Kegiatan */}
            <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="text-xs font-bold text-slate-800 block">
                    Dokumentasi Foto Kegiatan ({galeriFoto.length} Foto)
                  </span>
                  <span className="text-[11px] text-slate-500">
                    Pilih langsung dari galeri HP, klik + Tambah Foto, atau tempel banyak link sekaligus di bawah.
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    disabled={isAnyUploading}
                    onClick={() => galleryInputRef.current?.click()}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11px] font-extrabold transition border ${
                      isAnyUploading
                        ? "bg-slate-100 text-slate-400 border-slate-200 cursor-not-allowed"
                        : "bg-emerald-600 hover:bg-emerald-700 text-white border-emerald-700"
                    }`}
                  >
                    <span>📷</span>
                    <span>{uploadingGallery ? "Mengunggah..." : "Pilih dari Galeri HP"}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setGaleriFoto((prev) => [...prev, ""])}
                    className="px-3 py-1.5 rounded-lg bg-white hover:bg-emerald-50 text-emerald-800 border border-emerald-200 text-[11px] font-bold"
                  >
                    + Tambah Link
                  </button>
                </div>

                <input
                  ref={galleryInputRef}
                  type="file"
                  accept="image/*"
                  multiple
                  disabled={isAnyUploading}
                  onChange={handleGalleryUpload}
                  className="hidden"
                />
              </div>

              <div className="p-3 rounded-xl bg-emerald-50/60 border border-emerald-200/80 space-y-2">
                <label className="block text-[11px] font-bold text-emerald-900">
                  Tambah Sekaligus Banyak Link Google Drive (1 link per baris atau pisahkan dengan koma)
                </label>
                <div className="flex flex-col sm:flex-row gap-2">
                  <textarea
                    rows={2}
                    value={bulkFotoInput}
                    onChange={(e) => setBulkFotoInput(e.target.value)}
                    placeholder={"https://drive.google.com/file/d/ID_FOTO_1/view\nhttps://drive.google.com/file/d/ID_FOTO_2/view"}
                    className="flex-1 px-3 py-2 rounded-xl border border-slate-300 text-xs bg-white font-mono"
                  />
                  <button
                    type="button"
                    onClick={handleAddBulkPhotos}
                    className="px-3.5 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold shrink-0 self-start sm:self-stretch"
                  >
                    Masukkan Link
                  </button>
                </div>
              </div>

              {galeriFoto.map((url, idx) => {
                const candidates = buildPhotoCandidates(url);
                const previewSrc = candidates[0] || "";
                return (
                  <div
                    key={`${idx}-${url}`}
                    className="p-3 rounded-xl bg-white border border-slate-200 space-y-2"
                  >
                    <div className="flex items-center gap-2">
                      <span className="text-[11px] font-bold text-slate-400 w-6 text-center shrink-0">
                        #{idx + 1}
                      </span>
                      <input
                        type="text"
                        placeholder="Tempel link foto Google Drive atau /nama-foto.jpg"
                        value={url}
                        onChange={(e) => {
                          const next = [...galeriFoto];
                          next[idx] = e.target.value;
                          setGaleriFoto(next);
                        }}
                        onBlur={() => {
                          const next = [...galeriFoto];
                          next[idx] = normalizeDriveImageUrl(next[idx] || "");
                          setGaleriFoto(next);
                        }}
                        className="flex-1 px-3 py-2 rounded-xl border border-slate-300 text-xs font-mono"
                      />
                      <button
                        type="button"
                        onClick={() => setGaleriFoto((prev) => prev.filter((_, i) => i !== idx))}
                        className="px-2.5 py-2 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-600 text-xs font-bold shrink-0"
                        title="Hapus foto"
                      >
                        ✕
                      </button>
                    </div>

                    {previewSrc && (
                      <div className="flex items-center gap-3 pl-8">
                        <img
                          src={previewSrc}
                          alt={`Dokumentasi ${idx + 1}`}
                          className="w-16 h-16 object-cover rounded-lg border border-slate-200 bg-slate-50"
                        />
                        <span className="text-[11px] text-slate-500">
                          Pratinjau foto dokumentasi #{idx + 1}
                        </span>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Kutipan Dalil / Ayat / Hadits (Opsional)
                </label>
                <input
                  type="text"
                  value={dalilTeks}
                  onChange={(e) => setDalilTeks(e.target.value)}
                  placeholder="“Maka laksanakanlah shalat karena Tuhanmu, dan berkurbanlah.”"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Sumber Dalil
                </label>
                <input
                  type="text"
                  value={dalilSumber}
                  onChange={(e) => setDalilSumber(e.target.value)}
                  placeholder="Q.S. Al-Kautsar: 2"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-xs"
                />
              </div>
            </div>

            <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-800">
                  Baris Informasi Utama ({infoUtama.length})
                </span>
                <button
                  type="button"
                  onClick={() => setInfoUtama([...infoUtama, { label: "", nilai: "" }])}
                  className="px-3 py-1 rounded-lg bg-emerald-600 text-white text-[11px] font-bold"
                >
                  + Tambah Baris Info
                </button>
              </div>
              {infoUtama.map((row, idx) => (
                <div key={idx} className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                  <input
                    type="text"
                    placeholder="Label (misal: Pemateri)"
                    value={row.label}
                    onChange={(e) => {
                      const next = [...infoUtama];
                      next[idx] = { ...row, label: e.target.value };
                      setInfoUtama(next);
                    }}
                    className="sm:col-span-4 px-3 py-2 rounded-xl border border-slate-300 text-xs bg-white"
                  />
                  <input
                    type="text"
                    placeholder="Nilai (misal: Ust. Habib Al Amin)"
                    value={row.nilai}
                    onChange={(e) => {
                      const next = [...infoUtama];
                      next[idx] = { ...row, nilai: e.target.value };
                      setInfoUtama(next);
                    }}
                    className="sm:col-span-7 px-3 py-2 rounded-xl border border-slate-300 text-xs bg-white"
                  />
                  <button
                    type="button"
                    onClick={() => setInfoUtama(infoUtama.filter((_, i) => i !== idx))}
                    className="sm:col-span-1 px-2 py-2 rounded-xl bg-rose-50 text-rose-600 text-xs font-bold"
                  >
                    ✕
                  </button>
                </div>
              ))}
            </div>

            {showPaketSection && (
              <div className="p-4 rounded-2xl bg-emerald-50/50 border border-emerald-200 space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <span className="text-xs font-bold text-emerald-900 block">
                      Daftar Paket Qurban / Program Angsuran ({paketList.length})
                    </span>
                    <span className="text-[11px] text-emerald-700">
                      Kosongkan jika program ini bukan program paket/angsuran Qurban.
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      setPaketList([
                        ...paketList,
                        { kode: "", judul: "", nominal: "", keterangan: "" },
                      ])
                    }
                    className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-[11px] font-bold"
                  >
                    + Tambah Paket Qurban
                  </button>
                </div>
                {paketList.map((paket, idx) => (
                  <div
                    key={idx}
                    className="p-3 rounded-xl bg-white border border-emerald-200 space-y-2"
                  >
                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                      <input
                        type="text"
                        placeholder="Kode (PAKET A (SAPI))"
                        value={paket.kode}
                        onChange={(e) => {
                          const next = [...paketList];
                          next[idx] = { ...paket, kode: e.target.value };
                          setPaketList(next);
                        }}
                        className="sm:col-span-4 px-3 py-2 rounded-xl border border-slate-300 text-xs font-bold"
                      />
                      <input
                        type="text"
                        placeholder="Nominal (Rp 350.000 / bulan)"
                        value={paket.nominal}
                        onChange={(e) => {
                          const next = [...paketList];
                          next[idx] = { ...paket, nominal: e.target.value };
                          setPaketList(next);
                        }}
                        className="sm:col-span-4 px-3 py-2 rounded-xl border border-slate-300 text-xs font-bold text-emerald-700"
                      />
                      <input
                        type="text"
                        placeholder="Judul Paket"
                        value={paket.judul}
                        onChange={(e) => {
                          const next = [...paketList];
                          next[idx] = { ...paket, judul: e.target.value };
                          setPaketList(next);
                        }}
                        className="sm:col-span-3 px-3 py-2 rounded-xl border border-slate-300 text-xs"
                      />
                      <button
                        type="button"
                        onClick={() => setPaketList(paketList.filter((_, i) => i !== idx))}
                        className="sm:col-span-1 px-2 py-2 rounded-xl bg-rose-50 text-rose-600 text-xs font-bold"
                      >
                        ✕
                      </button>
                    </div>
                    <input
                      type="text"
                      placeholder="Keterangan singkat paket..."
                      value={paket.keterangan}
                      onChange={(e) => {
                        const next = [...paketList];
                        next[idx] = { ...paket, keterangan: e.target.value };
                        setPaketList(next);
                      }}
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs"
                    />
                  </div>
                ))}
              </div>
            )}

            <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-800">
                  Kontak WhatsApp Panitia / Takmir ({kontakWa.length})
                </span>
                <button
                  type="button"
                  onClick={() =>
                    setKontakWa([...kontakWa, { nama: "", nomorTampil: "", waLink: "" }])
                  }
                  className="px-3 py-1 rounded-lg bg-emerald-600 text-white text-[11px] font-bold"
                >
                  + Tambah Kontak WA
                </button>
              </div>
              {kontakWa.map((k, idx) => (
                <div key={idx} className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                  <input
                    type="text"
                    placeholder="Nama Panitia (misal: Panitia Qurban (Huda))"
                    value={k.nama}
                    onChange={(e) => {
                      const next = [...kontakWa];
                      next[idx] = { ...k, nama: e.target.value };
                      setKontakWa(next);
                    }}
                    className="sm:col-span-5 px-3 py-2 rounded-xl border border-slate-300 text-xs bg-white"
                  />
                  <input
                    type="text"
                    placeholder="Nomor HP / WA (misal: 0856 4561 8290)"
                    value={k.nomorTampil}
                    onChange={(e) => {
                      const next = [...kontakWa];
                      next[idx] = { ...k, nomorTampil: e.target.value };
                      setKontakWa(next);
                    }}
                    className="sm:col-span-6 px-3 py-2 rounded-xl border border-slate-300 text-xs bg-white font-mono"
                  />
                  <button
                    type="button"
                    onClick={() => setKontakWa(kontakWa.filter((_, i) => i !== idx))}
                    className="sm:col-span-1 px-2 py-2 rounded-xl bg-rose-50 text-rose-600 text-xs font-bold"
                  >
                    ✕
                  </button>
                </div>
              ))}
            </div>

            <div className="flex justify-end pt-2">
              <button
                type="submit"
                disabled={saving || isAnyUploading}
                className="py-3 px-6 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-sm transition shadow-md disabled:opacity-50"
              >
                {isAnyUploading
                  ? "Menunggu Upload Foto..."
                  : saving
                  ? "Menyimpan..."
                  : editingId
                  ? "Simpan Perubahan Program"
                  : "Simpan Program Syiar / Qurban"}
              </button>
            </div>
          </form>
        </div>

        <div className="bg-white p-6 md:p-7 rounded-2xl shadow-sm border border-slate-200 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-lg font-bold text-[#0b1c30]">
                Daftar Program Syiar &amp; Qurban ({items.length})
              </h2>
              <p className="text-xs text-slate-500">
                Kelola program yang tampil di papan syiar halaman publik dan halaman detailnya.
              </p>
            </div>
            <button
              type="button"
              onClick={loadSyiar}
              className="px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-xs font-semibold text-slate-700"
            >
              Refresh Data
            </button>
          </div>

          {loading ? (
            <p className="text-xs text-slate-400 text-center py-8">Memuat data syiar...</p>
          ) : items.length === 0 ? (
            <p className="text-xs text-slate-400 text-center py-8">
              Belum ada data program syiar di database.
            </p>
          ) : (
            <div className="divide-y divide-slate-100">
              {items.map((item) => {
                const jmlFoto = Array.isArray(item.galeri_foto) ? item.galeri_foto.length : 0;
                return (
                  <div
                    key={item.id || item.slug}
                    className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                        <span className="font-bold text-emerald-800 bg-emerald-100 px-2.5 py-0.5 rounded-full">
                          {item.badge}
                        </span>
                        <span className="font-mono text-slate-600 bg-slate-100 px-2 py-0.5 rounded-md">
                          /syiar/{item.slug}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded-full font-bold text-[10px] ${
                            item.tampil_publik
                              ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                              : "bg-slate-100 text-slate-500"
                          }`}
                        >
                          {item.tampil_publik ? "Tayang Publik" : "Disembunyikan"}
                        </span>
                        {jmlFoto > 0 && (
                          <span className="px-2 py-0.5 rounded-full font-bold text-[10px] bg-sky-50 text-sky-700 border border-sky-200">
                            📷 {jmlFoto} Foto
                          </span>
                        )}
                      </div>
                      <h3 className="text-sm sm:text-base font-bold text-slate-900">{item.judul}</h3>
                      <p className="text-xs text-slate-500 line-clamp-2">{item.ringkasan}</p>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleStartEdit(item)}
                        className="px-3.5 py-1.5 rounded-xl bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 text-xs font-bold transition"
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(item)}
                        className="px-3.5 py-1.5 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-xs font-bold transition"
                      >
                        Hapus
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </main>
  );
}
