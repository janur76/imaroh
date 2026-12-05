"use client";

import { useEffect, useState, useCallback, useRef, FormEvent, ChangeEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import AdminGuideBanner from "@/components/admin/AdminGuideBanner";
import { normalizeDriveImageUrl } from "@/lib/syiar";
import {
  BeritaItem,
  isAllowedUploadImageMime,
  KEGIATAN_LIMITS,
  KEGIATAN_STATUS_OPTIONS,
  normalizeMultiFotoInput,
  parseAndValidateFotoUrls,
  validateKegiatanPayload,
} from "@/lib/kegiatan";

const emptyForm = {
  id: "",
  judul: "",
  status: KEGIATAN_STATUS_OPTIONS[0] as string,
  tanggal_update: new Date().toISOString().slice(0, 10),
  petugas: "",
  foto_url: "",
  ringkasan: "",
  tampil_publik: true,
};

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
    const baseName = file.name.replace(/\.[^.]+$/, "") || "foto-kegiatan";
    return new File([blob], `${baseName}.jpg`, { type: "image/jpeg" });
  } catch {
    return file;
  }
}

function getErrorMessage(err: unknown): string {
  if (err instanceof Error) return err.message;
  if (err && typeof err === "object" && "message" in err) {
    return String((err as { message: unknown }).message);
  }
  return "Terjadi kesalahan";
}

export default function AdminKegiatanPage() {
  const router = useRouter();
  const galleryInputRef = useRef<HTMLInputElement | null>(null);

  const [list, setList] = useState<BeritaItem[]>([]);
  const [form, setForm] = useState(emptyForm);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [uploadStatusText, setUploadStatusText] = useState("");
  const [pesan, setPesan] = useState<{ tipe: "ok" | "err"; teks: string } | null>(null);

  const handleUnauthorized = useCallback(() => {
    setPesan({
      tipe: "err",
      teks: "Sesi admin telah berakhir. Mengarahkan ke halaman login...",
    });
    router.replace("/admin/login?next=/admin/kegiatan");
  }, [router]);

  const fetchAll = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/kegiatan?all=1", { cache: "no-store" });
      if (res.status === 401) {
        handleUnauthorized();
        return;
      }
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.ok) {
        setPesan({
          tipe: "err",
          teks: "Gagal memuat daftar kegiatan: " + (data?.error || `HTTP ${res.status}`),
        });
      } else {
        setList(Array.isArray(data.items) ? data.items : []);
      }
    } catch (err) {
      setPesan({
        tipe: "err",
        teks: "Gagal memuat daftar kegiatan: " + getErrorMessage(err),
      });
    } finally {
      setLoading(false);
    }
  }, [handleUnauthorized]);

  useEffect(() => {
    fetchAll();
  }, [fetchAll]);

  function mulaiEdit(item: BeritaItem) {
    setPesan(null);
    setUploadStatusText("");
    setForm({
      id: item.id,
      judul: item.judul,
      status: item.status || KEGIATAN_STATUS_OPTIONS[0],
      tanggal_update: item.tanggal_update || new Date().toISOString().slice(0, 10),
      petugas: item.petugas || "",
      foto_url: item.foto_url ? normalizeMultiFotoInput(item.foto_url) : "",
      ringkasan: item.ringkasan,
      tampil_publik: Boolean(item.tampil_publik),
    });
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function resetForm() {
    setUploadStatusText("");
    setForm({
      ...emptyForm,
      tanggal_update: new Date().toISOString().slice(0, 10),
    });
  }

  function hapusSatuFotoPreview(targetUrl: string) {
    setForm((prev) => {
      const sisa = prev.foto_url
        .split(/[\n,]+/)
        .map((u) => normalizeDriveImageUrl(u))
        .filter((u) => u && u !== targetUrl);
      return {
        ...prev,
        foto_url: sisa.join("\n"),
      };
    });
  }

  async function handleGalleryUpload(e: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;

    const existingFotoCount = form.foto_url
      .split(/[\n,]+/)
      .map((u) => u.trim())
      .filter(Boolean).length;

    if (files.length > KEGIATAN_LIMITS.maxUploadBatch) {
      setPesan({
        tipe: "err",
        teks: `Pilih maksimal ${KEGIATAN_LIMITS.maxUploadBatch} foto sekaligus per unggahan.`,
      });
      e.target.value = "";
      return;
    }

    if (existingFotoCount + files.length > KEGIATAN_LIMITS.maxFotos) {
      setPesan({
        tipe: "err",
        teks: `Total foto maksimal ${KEGIATAN_LIMITS.maxFotos} per kabar kegiatan.`,
      });
      e.target.value = "";
      return;
    }

    for (const rawFile of files) {
      if (!isAllowedUploadImageMime(rawFile.type)) {
        setPesan({
          tipe: "err",
          teks: `File "${rawFile.name}" bukan gambar raster yang didukung (JPG, PNG, WEBP, GIF).`,
        });
        e.target.value = "";
        return;
      }
      if (rawFile.size <= 0 || rawFile.size > KEGIATAN_LIMITS.maxRawUploadBytes) {
        setPesan({
          tipe: "err",
          teks: `Ukuran file "${rawFile.name}" melebihi batas maksimal 15 MB sebelum kompresi.`,
        });
        e.target.value = "";
        return;
      }
    }

    setUploadingPhoto(true);
    setPesan(null);

    try {
      const uploadedUrls: string[] = [];

      for (let i = 0; i < files.length; i++) {
        const rawFile = files[i];
        setUploadStatusText(`Mengompres & mengunggah foto ${i + 1} dari ${files.length}...`);

        const compressedFile = await compressImageFile(rawFile, 1280, 0.8);
        if (!isAllowedUploadImageMime(compressedFile.type)) {
          throw new Error(`Format file "${rawFile.name}" tidak valid untuk diunggah.`);
        }
        if (compressedFile.size > KEGIATAN_LIMITS.maxServerUploadBytes) {
          throw new Error(
            `Foto "${rawFile.name}" masih di atas 5 MB setelah kompresi. Gunakan foto beresolusi lebih kecil.`
          );
        }

        const body = new FormData();
        body.append("file", compressedFile);
        if (form.judul.trim()) {
          body.append("judul", form.judul.trim());
        }

        const controller = new AbortController();
        const timeoutId = setTimeout(
          () => controller.abort(),
          KEGIATAN_LIMITS.uploadTimeoutMs + 5000
        );

        let res: Response;
        try {
          res = await fetch("/api/upload-kegiatan", {
            method: "POST",
            body,
            signal: controller.signal,
          });
        } catch (fetchErr) {
          if (fetchErr instanceof Error && fetchErr.name === "AbortError") {
            throw new Error("Waktu upload foto habis (timeout). Silakan coba lagi.");
          }
          throw fetchErr;
        } finally {
          clearTimeout(timeoutId);
        }

        if (res.status === 401) {
          handleUnauthorized();
          return;
        }

        const data = await res.json().catch(() => null);
        if (!res.ok || !data?.ok) {
          throw new Error(
            data?.error || data?.message || "Gagal mengunggah foto ke Google Drive"
          );
        }

        const directUrl =
          data.lh3Url ||
          (data.fileId ? `https://lh3.googleusercontent.com/d/${data.fileId}` : "") ||
          (data.url ? normalizeDriveImageUrl(String(data.url)) : "");

        if (!directUrl) {
          throw new Error("Respons upload tidak mengembalikan URL gambar / fileId");
        }

        uploadedUrls.push(directUrl);
      }

      if (uploadedUrls.length > 0) {
        setForm((prev) => ({
          ...prev,
          foto_url: normalizeMultiFotoInput(
            [prev.foto_url, ...uploadedUrls].filter(Boolean).join("\n")
          ),
        }));
        setUploadStatusText(
          `${uploadedUrls.length} foto berhasil dikompres & masuk ke daftar.`
        );
        setPesan({
          tipe: "ok",
          teks: `${uploadedUrls.length} foto dari galeri berhasil dikompres, disimpan ke Google Drive, dan siap disimpan.`,
        });
      }
    } catch (err) {
      setUploadStatusText("");
      setPesan({ tipe: "err", teks: "Upload foto gagal: " + getErrorMessage(err) });
    } finally {
      setUploadingPhoto(false);
      e.target.value = "";
    }
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();

    if (uploadingPhoto) {
      setPesan({ tipe: "err", teks: "Tunggu proses upload foto selesai terlebih dahulu." });
      return;
    }

    const validation = validateKegiatanPayload(form);
    if (!validation.ok) {
      setPesan({ tipe: "err", teks: validation.error });
      return;
    }

    setSaving(true);
    setPesan(null);

    try {
      const res = await fetch("/api/kegiatan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...(form.id ? { id: form.id } : {}),
          ...validation.data,
        }),
      });

      if (res.status === 401) {
        handleUnauthorized();
        return;
      }

      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.ok) {
        throw new Error(data?.error || `HTTP ${res.status}`);
      }

      setPesan({
        tipe: "ok",
        teks:
          data.message ||
          (form.id
            ? "Kabar kegiatan berhasil diperbarui."
            : "Kabar kegiatan baru berhasil disimpan."),
      });

      resetForm();
      await fetchAll();
    } catch (err) {
      setPesan({ tipe: "err", teks: "Gagal menyimpan: " + getErrorMessage(err) });
    } finally {
      setSaving(false);
    }
  }

  async function togglePublik(item: BeritaItem) {
    setBusyId(item.id);
    try {
      const nextPublik = !item.tampil_publik;
      const res = await fetch("/api/kegiatan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "togglePublik",
          id: item.id,
          tampil_publik: nextPublik,
        }),
      });

      if (res.status === 401) {
        handleUnauthorized();
        return;
      }

      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.ok) {
        setPesan({
          tipe: "err",
          teks: "Gagal mengubah status tayang: " + (data?.error || `HTTP ${res.status}`),
        });
        return;
      }

      setList((prev) =>
        prev.map((row) =>
          row.id === item.id ? { ...row, tampil_publik: nextPublik } : row
        )
      );
    } catch (err) {
      setPesan({
        tipe: "err",
        teks: "Gagal mengubah status tayang: " + getErrorMessage(err),
      });
    } finally {
      setBusyId(null);
    }
  }

  async function handleHapus(id: string, judul: string) {
    const yakin = window.confirm(`Hapus kabar kegiatan "${judul}"?`);
    if (!yakin) return;

    setBusyId(id);
    try {
      const res = await fetch("/api/kegiatan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "delete", id }),
      });

      if (res.status === 401) {
        handleUnauthorized();
        return;
      }

      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.ok) {
        setPesan({
          tipe: "err",
          teks: "Gagal menghapus: " + (data?.error || `HTTP ${res.status}`),
        });
      } else {
        setPesan({ tipe: "ok", teks: data.message || "Kabar kegiatan dihapus." });
        if (form.id === id) resetForm();
        setList((prev) => prev.filter((row) => row.id !== id));
      }
    } catch (err) {
      setPesan({ tipe: "err", teks: "Gagal menghapus: " + getErrorMessage(err) });
    } finally {
      setBusyId(null);
    }
  }

  const fotoValidation = parseAndValidateFotoUrls(form.foto_url);
  const previewPhotos = fotoValidation.ok
    ? fotoValidation.urls
    : form.foto_url
        .split(/[\n,]+/)
        .map((u) => normalizeDriveImageUrl(u))
        .filter((u) => u && (u.startsWith("http://") || u.startsWith("https://")));

  return (
    <main className="min-h-screen bg-slate-50 text-slate-900 py-8 px-4 sm:px-6 lg:px-8">
      <div className="max-w-5xl mx-auto space-y-8">
        {/* Header Hijau Gradasi */}
        <div className="relative overflow-hidden flex flex-wrap items-center justify-between gap-4 bg-gradient-to-br from-[#022c22] via-[#064e3b] to-[#047857] text-white p-6 rounded-3xl border border-emerald-500/30 shadow-lg">
          <div className="relative z-10">
            <p className="text-[11px] font-bold uppercase tracking-wider text-emerald-300">
              Panel Takmir • Baitul Mu&apos;minin News
            </p>
            <h1 className="text-2xl font-extrabold text-white mt-0.5">
              Kelola Kabar &amp; Progres Kegiatan Masjid
            </h1>
            <p className="text-xs text-emerald-100/85 mt-1">
              Catat aktivitas lapangan singkat (misal pasang paving, cat tembok, kerja bakti) agar cepat tampil di portal publik.
            </p>
          </div>
          <div className="relative z-10 flex items-center gap-2">
            <Link
              href="/admin"
              className="px-4 py-2 rounded-xl bg-white/10 border border-white/25 text-xs font-bold text-white hover:bg-white/20 transition"
            >
              ← Kembali ke Admin
            </Link>
            <Link
              href="/"
              className="px-4 py-2 rounded-xl bg-emerald-300 text-[#022c22] border border-emerald-200 text-xs font-extrabold hover:bg-emerald-200 transition"
            >
              Lihat Portal Publik
            </Link>
          </div>
        </div>

        {/* Panduan Pengisian Collapsible */}
        <AdminGuideBanner module="kegiatan" />

        {/* Notifikasi */}
        {pesan && (
          <div
            className={`p-4 rounded-2xl text-xs font-semibold border ${
              pesan.tipe === "ok"
                ? "bg-emerald-50 text-emerald-900 border-emerald-200"
                : "bg-rose-50 text-rose-900 border-rose-200"
            }`}
          >
            {pesan.teks}
          </div>
        )}

        {/* Form Tambah / Edit */}
        <form
          onSubmit={handleSubmit}
          className="bg-white p-6 sm:p-8 rounded-3xl border border-slate-200 shadow-sm space-y-5"
        >
          <div className="flex items-center justify-between">
            <h2 className="text-base font-extrabold text-slate-900">
              {form.id ? "Edit Kabar Kegiatan" : "+ Tambah Kabar Kegiatan Baru"}
            </h2>
            {form.id && (
              <button
                type="button"
                onClick={resetForm}
                className="text-xs font-semibold text-slate-500 hover:text-slate-800"
              >
                Batal Edit
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="sm:col-span-2">
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Judul Kegiatan *
              </label>
              <input
                type="text"
                required
                minLength={KEGIATAN_LIMITS.judulMin}
                maxLength={KEGIATAN_LIMITS.judulMax}
                placeholder="Contoh: Pemasangan Paving Halaman Samping"
                value={form.judul}
                onChange={(e) => setForm({ ...form, judul: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:outline-none focus:border-emerald-600"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Status</label>
              <select
                value={form.status}
                onChange={(e) => setForm({ ...form, status: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm bg-white focus:outline-none focus:border-emerald-600"
              >
                {KEGIATAN_STATUS_OPTIONS.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Tanggal Update *
              </label>
              <input
                type="date"
                required
                value={form.tanggal_update}
                onChange={(e) => setForm({ ...form, tanggal_update: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:outline-none focus:border-emerald-600"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Nama Petugas / Takmir
              </label>
              <input
                type="text"
                maxLength={KEGIATAN_LIMITS.petugasMax}
                placeholder="Contoh: Pak Hadi / Sie Sarpras"
                value={form.petugas}
                onChange={(e) => setForm({ ...form, petugas: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:outline-none focus:border-emerald-600"
              />
            </div>

            <div>
              <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
                <label className="block text-xs font-bold text-slate-700">
                  Foto Kegiatan (Galeri HP atau Link Google Drive)
                </label>

                <button
                  type="button"
                  disabled={uploadingPhoto}
                  onClick={() => galleryInputRef.current?.click()}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-[11px] font-extrabold transition border ${
                    uploadingPhoto
                      ? "bg-slate-100 text-slate-400 border-slate-200 cursor-not-allowed"
                      : "bg-emerald-600 hover:bg-emerald-700 text-white border-emerald-700 shadow-2xs"
                  }`}
                >
                  <span>📷</span>
                  <span>{uploadingPhoto ? "Mengunggah..." : "Pilih dari Galeri HP"}</span>
                </button>

                <input
                  ref={galleryInputRef}
                  type="file"
                  accept="image/*"
                  multiple
                  disabled={uploadingPhoto}
                  onChange={handleGalleryUpload}
                  className="hidden"
                />
              </div>

              <textarea
                rows={2}
                placeholder={"Pilih foto dari galeri HP atau tempel link http(s):// (maks. 10 foto)"}
                value={form.foto_url}
                onChange={(e) => setForm({ ...form, foto_url: e.target.value })}
                onBlur={() =>
                  setForm((prev) => ({
                    ...prev,
                    foto_url: normalizeMultiFotoInput(prev.foto_url),
                  }))
                }
                className={`w-full rounded-xl border px-3.5 py-2 text-xs focus:outline-none ${
                  !fotoValidation.ok
                    ? "border-rose-400 focus:border-rose-600"
                    : "border-slate-300 focus:border-emerald-600"
                }`}
              />

              {!fotoValidation.ok ? (
                <p className="text-[11px] text-rose-600 font-semibold mt-1">
                  {fotoValidation.error}
                </p>
              ) : (
                <p className="text-[11px] text-slate-400 mt-1">
                  {uploadStatusText ||
                    "Foto dari galeri HP otomatis dikompres, disimpan ke Google Drive, dan hanya menerima URL http:// atau https://."}
                </p>
              )}
            </div>
          </div>

          {previewPhotos.length > 0 && (
            <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 space-y-2">
              <p className="text-[11px] font-bold text-slate-600">
                Pratinjau Foto Terdeteksi ({previewPhotos.length}):
              </p>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                {previewPhotos.map((url, idx) => (
                  <div
                    key={`${url}-${idx}`}
                    className="relative h-24 rounded-xl bg-white border border-slate-200 overflow-hidden group"
                  >
                    <img
                      src={url}
                      alt={`Pratinjau ${idx + 1}`}
                      className="w-full h-full object-cover"
                    />
                    <button
                      type="button"
                      onClick={() => hapusSatuFotoPreview(url)}
                      title="Hapus foto ini dari daftar"
                      className="absolute top-1.5 right-1.5 px-2 py-0.5 rounded-lg bg-slate-900/75 hover:bg-rose-600 text-white text-[10px] font-bold transition"
                    >
                      ✕
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              Ringkasan Singkat Progres *
            </label>
            <textarea
              rows={3}
              required
              minLength={KEGIATAN_LIMITS.ringkasanMin}
              maxLength={KEGIATAN_LIMITS.ringkasanMax}
              placeholder="Contoh: Perataan pasir urug dan pemasangan paving blok sisi utara sudah mencapai ±60%, dilanjutkan perapian tepi."
              value={form.ringkasan}
              onChange={(e) => setForm({ ...form, ringkasan: e.target.value })}
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:outline-none focus:border-emerald-600"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4 pt-2">
            <label className="inline-flex items-center gap-2 text-xs font-bold text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={form.tampil_publik}
                onChange={(e) => setForm({ ...form, tampil_publik: e.target.checked })}
                className="rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
              />
              Tampilkan di halaman publik (Baitul Mu&apos;minin News)
            </label>

            <button
              type="submit"
              disabled={saving || uploadingPhoto}
              className="px-6 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-xs font-extrabold shadow-sm transition"
            >
              {uploadingPhoto
                ? "Menunggu Upload Foto..."
                : saving
                ? "Menyimpan..."
                : form.id
                ? "Simpan Perubahan"
                : "Publikasikan Kabar"}
            </button>
          </div>
        </form>

        {/* Daftar Kabar Tersimpan */}
        <div className="bg-white p-6 sm:p-8 rounded-3xl border border-slate-200 shadow-sm space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-extrabold text-slate-900">
              Daftar Kabar Kegiatan ({list.length})
            </h2>
            <button
              type="button"
              onClick={fetchAll}
              className="text-xs font-bold text-emerald-700 hover:underline"
            >
              Refresh Data
            </button>
          </div>

          {loading ? (
            <p className="text-xs text-slate-400 py-6 text-center">Memuat data...</p>
          ) : list.length === 0 ? (
            <p className="text-xs text-slate-400 py-6 text-center">
              Belum ada data kegiatan. Silakan tambah lewat form di atas.
            </p>
          ) : (
            <div className="divide-y divide-slate-100">
              {list.map((item) => {
                const fotoCount = (item.foto_url || "")
                  .split(/[\n,]+/)
                  .map((s) => s.trim())
                  .filter(Boolean).length;

                return (
                  <div
                    key={item.id}
                    className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                  >
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-[11px] font-bold text-slate-500">
                          {item.tanggal_update}
                        </span>
                        <span className="text-[10px] font-bold px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200">
                          {item.status}
                        </span>
                        <span
                          className={`text-[10px] font-bold px-2.5 py-0.5 rounded-full border ${
                            item.tampil_publik
                              ? "bg-sky-50 text-sky-800 border-sky-200"
                              : "bg-slate-100 text-slate-500 border-slate-200"
                          }`}
                        >
                          {item.tampil_publik ? "Tayang di Publik" : "Disembunyikan"}
                        </span>
                        {fotoCount > 0 && (
                          <span className="text-[10px] font-bold px-2.5 py-0.5 rounded-full bg-amber-50 text-amber-800 border border-amber-200">
                            {fotoCount} Foto
                          </span>
                        )}
                      </div>
                      <h3 className="text-sm font-extrabold text-slate-900">{item.judul}</h3>
                      <p className="text-xs text-slate-600">{item.ringkasan}</p>
                      <p className="text-[11px] text-slate-400">Petugas: {item.petugas || "-"}</p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <button
                        type="button"
                        disabled={busyId === item.id}
                        onClick={() => togglePublik(item)}
                        className="px-3 py-1.5 rounded-xl border border-slate-200 text-[11px] font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                      >
                        {item.tampil_publik ? "Sembunyikan" : "Tayangkan"}
                      </button>
                      <button
                        type="button"
                        disabled={busyId === item.id}
                        onClick={() => mulaiEdit(item)}
                        className="px-3 py-1.5 rounded-xl bg-amber-50 border border-amber-200 text-[11px] font-bold text-amber-900 hover:bg-amber-100 disabled:opacity-50"
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        disabled={busyId === item.id}
                        onClick={() => handleHapus(item.id, item.judul)}
                        className="px-3 py-1.5 rounded-xl bg-rose-50 border border-rose-200 text-[11px] font-bold text-rose-800 hover:bg-rose-100 disabled:opacity-50"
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
