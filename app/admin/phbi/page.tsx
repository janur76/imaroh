"use client";

import { useState, useEffect, useRef, ChangeEvent } from "react";
import { useRouter } from "next/navigation";
import AdminGuideBanner from "@/components/admin/AdminGuideBanner";
import { buildPhotoCandidates, normalizeDriveImageUrl, slugifySyiar } from "@/lib/syiar";
import { PhbiAgendaRecord } from "@/lib/phbi";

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
    const baseName = file.name.replace(/\.[^.]+$/, "") || "poster-phbi";
    return new File([blob], `${baseName}.jpg`, { type: "image/jpeg" });
  } catch {
    return file;
  }
}

export default function AdminPhbiPage() {
  const router = useRouter();
  const posterInputRef = useRef<HTMLInputElement | null>(null);

  const [items, setItems] = useState<PhbiAgendaRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploadingPoster, setUploadingPoster] = useState(false);
  const [uploadStatusText, setUploadStatusText] = useState("");
  const [prioritizingId, setPrioritizingId] = useState<string | null>(null);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [slug, setSlug] = useState("");
  const [slugTouched, setSlugTouched] = useState(false);
  const [labelAtas, setLabelAtas] = useState("Syiar Masjid Baitul Mu'minin");
  const [badgeTanggal, setBadgeTanggal] = useState("");
  const [tagPeringatan, setTagPeringatan] = useState("");
  const [tagLokasi, setTagLokasi] = useState("Citra Mandiri Regency");
  const [judul, setJudul] = useState("");
  const [deskripsi, setDeskripsi] = useState("");
  const [posterUrl, setPosterUrl] = useState("/phbi_isra.jpg");
  const [posterFallbackIdx, setPosterFallbackIdx] = useState(0);
  const [waktuUtama, setWaktuUtama] = useState("");
  const [waktuCatatan, setWaktuCatatan] = useState("Jadwal rinci mengikuti penetapan takmir");
  const [lokasiUtama, setLokasiUtama] = useState("Masjid Baitul Mu'minin");
  const [lokasiCatatan, setLokasiCatatan] = useState(
    "Citra Mandiri Regency • Baitul Mu'minin Young"
  );
  const [labelKas, setLabelKas] = useState("[PHBI]");
  const [catatanDana, setCatatanDana] = useState("");
  const [urutan, setUrutan] = useState(1);
  const [tampilPublik, setTampilPublik] = useState(true);

  const loadPhbi = async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/phbi?all=1", { cache: "no-store" });
      const data = await res.json();
      if (data?.ok && Array.isArray(data.items)) {
        setItems(data.items);
      }
    } catch (err) {
      console.error("Gagal memuat data PHBI:", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadPhbi();
  }, []);

  const resetForm = () => {
    setEditingId(null);
    setSlug("");
    setSlugTouched(false);
    setLabelAtas("Syiar Masjid Baitul Mu'minin");
    setBadgeTanggal("");
    setTagPeringatan("");
    setTagLokasi("Citra Mandiri Regency");
    setJudul("");
    setDeskripsi("");
    setPosterUrl("/phbi_isra.jpg");
    setPosterFallbackIdx(0);
    setWaktuUtama("");
    setWaktuCatatan("Jadwal rinci mengikuti penetapan takmir");
    setLokasiUtama("Masjid Baitul Mu'minin");
    setLokasiCatatan("Citra Mandiri Regency • Baitul Mu'minin Young");
    setLabelKas("[PHBI]");
    setCatatanDana("");
    setUrutan(items.length + 1);
    setTampilPublik(true);
    setUploadStatusText("");
  };

  const handleStartEdit = (item: PhbiAgendaRecord) => {
    setEditingId(item.id || null);
    setSlug(item.slug || "");
    setSlugTouched(true);
    setLabelAtas(item.label_atas || "Syiar Masjid Baitul Mu'minin");
    setBadgeTanggal(item.badge_tanggal || "");
    setTagPeringatan(item.tag_peringatan || "");
    setTagLokasi(item.tag_lokasi || "Citra Mandiri Regency");
    setJudul(item.judul || "");
    setDeskripsi(item.deskripsi || "");
    setPosterUrl(item.poster_url || "/phbi_isra.jpg");
    setPosterFallbackIdx(0);
    setWaktuUtama(item.waktu_utama || "");
    setWaktuCatatan(item.waktu_catatan || "Jadwal rinci mengikuti penetapan takmir");
    setLokasiUtama(item.lokasi_utama || "Masjid Baitul Mu'minin");
    setLokasiCatatan(item.lokasi_catatan || "Citra Mandiri Regency • Baitul Mu'minin Young");
    setLabelKas(item.label_kas || "[PHBI]");
    setCatatanDana(item.catatan_dana || "");
    setUrutan(item.urutan || 1);
    setTampilPublik(item.tampil_publik !== false);
    setUploadStatusText("");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handlePosterGalleryUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setUploadingPoster(true);
    try {
      setUploadStatusText("Mengompres & mengunggah poster PHBI...");
      const compressedFile = await compressImageFile(file, 1280, 0.8);
      const body = new FormData();
      body.append("file", compressedFile);
      body.append("judul", `phbi-${judul.trim() || slug.trim() || "poster"}`);

      const res = await fetch("/api/upload-kegiatan", {
        method: "POST",
        body,
      });

      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.ok) {
        throw new Error(data?.error || data?.message || "Gagal mengunggah poster ke Google Drive.");
      }

      const directUrl =
        data.lh3Url ||
        (data.fileId ? `https://lh3.googleusercontent.com/d/${data.fileId}` : "") ||
        (data.url ? normalizeDriveImageUrl(String(data.url)) : "");

      if (!directUrl) {
        throw new Error("Respons upload tidak mengembalikan URL gambar / fileId.");
      }

      setPosterUrl(directUrl);
      setPosterFallbackIdx(0);
      setUploadStatusText("Poster PHBI berhasil dikompres & diunggah ke Google Drive.");
    } catch (err) {
      setUploadStatusText("");
      alert(err instanceof Error ? err.message : "Gagal mengunggah poster dari galeri.");
    } finally {
      setUploadingPoster(false);
      e.target.value = "";
    }
  };

  const handleSetPriorityOne = async (item: PhbiAgendaRecord) => {
    if (!item.id) return;
    setPrioritizingId(item.id);
    try {
      const res = await fetch("/api/phbi", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "setPriority", id: item.id }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        throw new Error(data.error || "Gagal menetapkan prioritas #1.");
      }
      if (editingId === item.id) {
        setUrutan(1);
        setTampilPublik(true);
      }
      await loadPhbi();
    } catch (err) {
      alert(err instanceof Error ? err.message : "Gagal menetapkan prioritas #1.");
    } finally {
      setPrioritizingId(null);
    }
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
    if (uploadingPoster) {
      alert("Tunggu proses upload poster selesai terlebih dahulu.");
      return;
    }

    if (!judul.trim()) {
      alert("Judul agenda PHBI wajib diisi.");
      return;
    }

    setSaving(true);
    try {
      const normalizedPoster = normalizeDriveImageUrl(posterUrl) || "/phbi_isra.jpg";
      const res = await fetch("/api/phbi", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: editingId,
          slug: slugifySyiar(slug || judul),
          label_atas: labelAtas,
          badge_tanggal: badgeTanggal,
          tag_peringatan: tagPeringatan,
          tag_lokasi: tagLokasi,
          judul,
          deskripsi,
          poster_url: normalizedPoster,
          waktu_utama: waktuUtama,
          waktu_catatan: waktuCatatan,
          lokasi_utama: lokasiUtama,
          lokasi_catatan: lokasiCatatan,
          label_kas: labelKas,
          catatan_dana: catatanDana,
          urutan,
          tampil_publik: tampilPublik,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        throw new Error(data.error || "Gagal menyimpan agenda PHBI.");
      }
      alert(data.message || "Agenda PHBI berhasil disimpan.");
      resetForm();
      await loadPhbi();
    } catch (err) {
      alert(err instanceof Error ? err.message : "Gagal menyimpan data PHBI.");
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (item: PhbiAgendaRecord) => {
    if (!item.id) return;
    if (!confirm(`Yakin ingin menghapus agenda PHBI "${item.judul}"?`)) return;
    try {
      const res = await fetch("/api/phbi", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "delete", id: item.id }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        throw new Error(data.error || "Gagal menghapus agenda PHBI.");
      }
      if (editingId === item.id) resetForm();
      await loadPhbi();
    } catch (err) {
      alert(err instanceof Error ? err.message : "Gagal menghapus agenda PHBI.");
    }
  };

  const posterCandidates = buildPhotoCandidates(posterUrl);
  const activePosterPreview =
    posterFallbackIdx < posterCandidates.length ? posterCandidates[posterFallbackIdx] : "";

  const tayangCount = items.filter((i) => i.tampil_publik !== false).length;
  const sembunyiCount = items.length - tayangCount;

  return (
    <main className="min-h-screen bg-[#f8f9ff] text-[#0b1c30] p-4 md:p-8">
      <div className="max-w-5xl mx-auto space-y-6">
        {/* Top Bar Hijau Gradasi */}
        <div className="relative overflow-hidden bg-gradient-to-br from-[#022c22] via-[#064e3b] to-[#047857] text-white p-6 rounded-3xl border border-emerald-500/30 shadow-lg flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
          <div className="relative z-10">
            <span className="text-[11px] uppercase font-bold tracking-wider text-emerald-300 bg-white/10 px-3 py-1 rounded-full border border-emerald-300/25 inline-block">
              Modul Kontainer PHBI Terdekat
            </span>
            <h1 className="text-2xl font-extrabold text-white mt-2">
              Kelola Agenda PHBI Masjid
            </h1>
            <p className="text-xs text-emerald-100/85 mt-1">
              Atur poster PHBI (galeri HP, link Google Drive, atau `/phbi_isra.jpg`), tanggal Hijriah/Masehi, waktu, lokasi, prioritas tayang, serta catatan transparansi kas PHBI.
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
        <AdminGuideBanner module="phbi" />

        <div className="bg-white p-6 md:p-7 rounded-2xl shadow-sm border border-slate-200">
          <div className="flex items-center justify-between gap-2 mb-4">
            <div>
              <h2 className="font-bold text-lg text-[#0b1c30]">
                {editingId ? `Edit Agenda PHBI (${slug})` : "Tambah Agenda PHBI Baru"}
              </h2>
              <p className="text-xs text-slate-500">
                Kontainer khusus Agenda PHBI Terdekat di halaman beranda. Gunakan status Sembunyi untuk agenda yang sudah terlewat.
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
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Badge Tanggal Header
                </label>
                <input
                  type="text"
                  value={badgeTanggal}
                  onChange={(e) => setBadgeTanggal(e.target.value)}
                  placeholder="27 Rajab 1448 H • Januari 2027"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Slug *
                </label>
                <input
                  type="text"
                  value={slug}
                  onChange={(e) => {
                    setSlugTouched(true);
                    setSlug(slugifySyiar(e.target.value));
                  }}
                  placeholder="isra-miraj-1448h"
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

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Judul Peringatan PHBI *
                </label>
                <input
                  type="text"
                  value={judul}
                  onChange={(e) => {
                    const val = e.target.value;
                    setJudul(val);
                    if (!slugTouched) setSlug(slugifySyiar(val));
                  }}
                  placeholder="Peringatan Isra Mi'raj Nabi Muhammad SAW"
                  className="w-full px-4 py-2.5 rounded-xl border border-slate-300 text-sm"
                  required
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Tag Peringatan
                </label>
                <input
                  type="text"
                  value={tagPeringatan}
                  onChange={(e) => setTagPeringatan(e.target.value)}
                  placeholder="Isra Mi'raj 1448 H"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Sub-label Atas Section
                </label>
                <input
                  type="text"
                  value={labelAtas}
                  onChange={(e) => setLabelAtas(e.target.value)}
                  placeholder="Syiar Masjid Baitul Mu'minin"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Tag Lokasi Singkat
                </label>
                <input
                  type="text"
                  value={tagLokasi}
                  onChange={(e) => setTagLokasi(e.target.value)}
                  placeholder="Citra Mandiri Regency"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-xs"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Deskripsi / Ajakan Acara PHBI
              </label>
              <textarea
                rows={3}
                value={deskripsi}
                onChange={(e) => setDeskripsi(e.target.value)}
                placeholder="Mari hadiri dan syiarkan peringatan PHBI bersama jamaah..."
                className="w-full px-4 py-2.5 rounded-xl border border-slate-300 text-xs"
              />
            </div>

            <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="block text-xs font-semibold text-slate-700">
                  Poster PHBI (Galeri HP, Link Google Drive, atau `/phbi_isra.jpg`)
                </label>

                <button
                  type="button"
                  disabled={uploadingPoster}
                  onClick={() => posterInputRef.current?.click()}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-[11px] font-extrabold transition border ${
                    uploadingPoster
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
                  disabled={uploadingPoster}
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
                onBlur={() => setPosterUrl((prev) => normalizeDriveImageUrl(prev) || "/phbi_isra.jpg")}
                placeholder="/phbi_isra.jpg atau link berbagi Google Drive"
                className="w-full px-4 py-2.5 rounded-xl border border-slate-300 text-xs bg-white font-mono"
              />
              {activePosterPreview && (
                <div className="flex items-center gap-4">
                  <img
                    src={activePosterPreview}
                    alt="Pratinjau Poster PHBI"
                    onError={() => setPosterFallbackIdx((i) => i + 1)}
                    className="w-24 h-32 object-cover rounded-xl border border-slate-300 bg-white"
                  />
                  <p className="text-[11px] text-slate-500">
                    Pratinjau poster PHBI (foto dari galeri HP otomatis dikompres &amp; diubah ke link langsung Google Drive).
                  </p>
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-2.5">
                <span className="text-xs font-bold text-slate-800 block">Perkiraan Waktu</span>
                <input
                  type="text"
                  value={waktuUtama}
                  onChange={(e) => setWaktuUtama(e.target.value)}
                  placeholder="Januari 2027 (27 Rajab 1448 H)"
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs bg-white"
                />
                <input
                  type="text"
                  value={waktuCatatan}
                  onChange={(e) => setWaktuCatatan(e.target.value)}
                  placeholder="Jadwal rinci mengikuti penetapan takmir"
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs bg-white"
                />
              </div>

              <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-2.5">
                <span className="text-xs font-bold text-slate-800 block">Lokasi &amp; Kreasi Syiar</span>
                <input
                  type="text"
                  value={lokasiUtama}
                  onChange={(e) => setLokasiUtama(e.target.value)}
                  placeholder="Masjid Baitul Mu'minin"
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs bg-white"
                />
                <input
                  type="text"
                  value={lokasiCatatan}
                  onChange={(e) => setLokasiCatatan(e.target.value)}
                  placeholder="Citra Mandiri Regency • Baitul Mu'minin Young"
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs bg-white"
                />
              </div>
            </div>

            <div className="p-4 rounded-2xl bg-emerald-50/60 border border-emerald-200 space-y-2.5">
              <span className="text-xs font-bold text-emerald-950 block">
                Transparansi Dana &amp; Label Mutasi Kas PHBI
              </span>
              <input
                type="text"
                value={labelKas}
                onChange={(e) => setLabelKas(e.target.value)}
                placeholder="[PHBI - Isra Mi'raj]"
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs bg-white font-mono"
              />
              <textarea
                rows={2}
                value={catatanDana}
                onChange={(e) => setCatatanDana(e.target.value)}
                placeholder="Seluruh pemasukan dan pembiayaan acara dicatat pada mutasi kas dengan label..."
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs bg-white"
              />
            </div>

            <div className="flex justify-end pt-2">
              <button
                type="submit"
                disabled={saving || uploadingPoster}
                className="py-3 px-6 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-sm transition shadow-md disabled:opacity-50"
              >
                {uploadingPoster
                  ? "Menunggu Upload Poster..."
                  : saving
                  ? "Menyimpan..."
                  : editingId
                  ? "Simpan Perubahan PHBI"
                  : "Simpan Agenda PHBI"}
              </button>
            </div>
          </form>
        </div>

        <div className="bg-white p-6 md:p-7 rounded-2xl shadow-sm border border-slate-200 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-bold text-[#0b1c30]">
                Daftar Agenda PHBI ({items.length})
              </h2>
              <p className="text-xs text-slate-500">
                Tayang: <strong className="text-emerald-700">{tayangCount}</strong> &bull; Disembunyikan:{" "}
                <strong className="text-slate-700">{sembunyiCount}</strong>. Klik{" "}
                <strong>Jadikan #1</strong> untuk menaikkan agenda ke prioritas terdepan.
              </p>
            </div>
            <button
              type="button"
              onClick={loadPhbi}
              className="self-start sm:self-auto px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-xs font-semibold text-slate-700"
            >
              Refresh Data
            </button>
          </div>

          {loading ? (
            <p className="text-xs text-slate-400 text-center py-8">Memuat data PHBI...</p>
          ) : items.length === 0 ? (
            <p className="text-xs text-slate-400 text-center py-8">
              Belum ada data agenda PHBI di database (menampilkan fallback bawaan di publik).
            </p>
          ) : (
            <div className="divide-y divide-slate-100">
              {items.map((item, idx) => {
                const isTayang = item.tampil_publik !== false;
                const isTopTayang = isTayang && idx === 0;
                const isBusy = prioritizingId === item.id;

                return (
                  <div
                    key={item.id || item.slug}
                    className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                        <span className="font-mono font-bold text-slate-700 bg-slate-100 border border-slate-200 px-2 py-0.5 rounded-md">
                          Urutan #{item.urutan || idx + 1}
                        </span>
                        {item.badge_tanggal && (
                          <span className="font-bold text-emerald-800 bg-emerald-100 px-2.5 py-0.5 rounded-full">
                            {item.badge_tanggal}
                          </span>
                        )}
                        <span className="font-mono text-slate-600 bg-slate-100 px-2 py-0.5 rounded-md">
                          {item.label_kas || "[PHBI]"}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded-full font-bold text-[10px] ${
                            isTayang
                              ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                              : "bg-slate-100 text-slate-500"
                          }`}
                        >
                          {isTayang ? "Tayang Publik" : "Disembunyikan"}
                        </span>
                      </div>
                      <h3 className="text-sm sm:text-base font-bold text-slate-900">{item.judul}</h3>
                      <p className="text-xs text-slate-500 line-clamp-2">{item.deskripsi}</p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      {isTayang && (
                        <button
                          type="button"
                          disabled={isTopTayang || isBusy}
                          onClick={() => handleSetPriorityOne(item)}
                          className={`px-3 py-1.5 rounded-xl text-xs font-bold transition border ${
                            isTopTayang
                              ? "bg-emerald-600 text-white border-emerald-600 cursor-default"
                              : "bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border-emerald-200 disabled:opacity-50"
                          }`}
                        >
                          {isBusy ? "Menyimpan..." : isTopTayang ? "★ Prioritas #1" : "Jadikan #1"}
                        </button>
                      )}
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
