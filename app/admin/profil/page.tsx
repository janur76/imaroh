"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { fetchImarohData } from "@/lib/api";

function safeStr(val: unknown): string {
  if (val === null || val === undefined) return "";
  return String(val);
}

function safeTrim(val: unknown): string {
  return safeStr(val).trim();
}

function isValidImageSrc(val: unknown): boolean {
  const trimmed = safeTrim(val);
  if (!trimmed) return false;
  if (
    trimmed === "[URL]" ||
    trimmed === "[Gambar QRIS Lokal Terunggah]" ||
    trimmed === "[Gambar Lokal Terunggah]"
  ) {
    return false;
  }
  return (
    trimmed.startsWith("https://") ||
    trimmed.startsWith("http://") ||
    trimmed.startsWith("/") ||
    trimmed.startsWith("data:image/")
  );
}

function pecahTempatDanAlamat(rawNama: unknown, rawAlamat: unknown) {
  const nama = safeTrim(rawNama);
  const alamatFull = safeTrim(rawAlamat);

  const marker = "Citra Mandiri Regency";
  const idx = nama.toLowerCase().indexOf(marker.toLowerCase());
  if (idx > 0 && !alamatFull) {
    return {
      tempat: nama.slice(idx).trim(),
      alamat: nama.slice(idx).trim(),
    };
  }

  const pertama = alamatFull.split(",")[0]?.trim() || "";
  return {
    tempat: pertama,
    alamat: alamatFull,
  };
}

function gabungTempatDanAlamat(tempat: string, alamatLengkap: string): string {
  const t = safeTrim(tempat);
  const a = safeTrim(alamatLengkap);

  if (!t) return a;
  if (!a) return t;
  if (a.toLowerCase().startsWith(t.toLowerCase())) {
    return a;
  }
  return `${t}, ${a}`;
}

async function compressImageFile(
  file: File,
  options: { maxSize: number; preferPng?: boolean; maxChars?: number }
): Promise<string> {
  const { maxSize, preferPng = false, maxChars = 46000 } = options;

  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Gagal membaca file gambar."));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error("Format gambar tidak valid."));
      img.onload = () => {
        const renderToDataUrl = (targetMax: number, mime: string, quality?: number) => {
          let { width, height } = img;
          if (width > targetMax || height > targetMax) {
            if (width >= height) {
              height = Math.round((height * targetMax) / width);
              width = targetMax;
            } else {
              width = Math.round((width * targetMax) / height);
              height = targetMax;
            }
          }

          const canvas = document.createElement("canvas");
          canvas.width = Math.max(1, width);
          canvas.height = Math.max(1, height);
          const ctx = canvas.getContext("2d");
          if (!ctx) {
            throw new Error("Canvas tidak tersedia.");
          }

          if (mime === "image/jpeg") {
            ctx.fillStyle = "#ffffff";
            ctx.fillRect(0, 0, canvas.width, canvas.height);
          } else {
            ctx.clearRect(0, 0, canvas.width, canvas.height);
          }

          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          return quality !== undefined
            ? canvas.toDataURL(mime, quality)
            : canvas.toDataURL(mime);
        };

        try {
          if (preferPng && file.type === "image/png") {
            const pngResult = renderToDataUrl(maxSize, "image/png");
            if (pngResult.length <= maxChars) {
              resolve(pngResult);
              return;
            }
          }

          const sizes = [maxSize, 420, 340, 280];
          const qualities = [0.75, 0.6, 0.48];

          for (const sz of sizes) {
            for (const q of qualities) {
              const candidate = renderToDataUrl(sz, "image/jpeg", q);
              if (candidate.length <= maxChars) {
                resolve(candidate);
                return;
              }
            }
          }

          const fallback = renderToDataUrl(260, "image/jpeg", 0.45);
          resolve(fallback);
        } catch (err) {
          reject(err);
        }
      };
      img.src = safeStr(reader.result);
    };
    reader.readAsDataURL(file);
  });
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
  };

  if (!res.ok || !data.ok) {
    throw new Error(safeTrim(data.error) || "Gagal memperbarui profil masjid ke Google Sheets.");
  }

  return data;
}

export default function AdminProfilPage() {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [namaMasjid, setNamaMasjid] = useState("");
  const [tempatMasjid, setTempatMasjid] = useState("");
  const [alamat, setAlamat] = useState("");
  const [telepon, setTelepon] = useState("");
  const [bendahara, setBendahara] = useState("");
  const [ketuaDkm, setKetuaDkm] = useState("");
  const [runningText, setRunningText] = useState("");
  const [qrisUrl, setQrisUrl] = useState("");
  const [logoUrl, setLogoUrl] = useState("");

  const loadProfil = async () => {
    try {
      const data = await fetchImarohData("profil");
      if (data && Array.isArray(data.profil) && data.profil.length > 0) {
        const p: any = data.profil[0];
        const rawLogo = safeTrim(p?.logo_url);
        const rawQris = safeTrim(p?.qris_url);
        const rawNama = safeStr(p?.nama_masjid);
        const rawAlamat = safeStr(p?.alamat);
        const parsed = pecahTempatDanAlamat(rawNama, rawAlamat);

        setNamaMasjid(rawNama);
        setTempatMasjid(parsed.tempat);
        setAlamat(parsed.alamat);
        setTelepon(safeStr(p?.telepon));
        setBendahara(safeStr(p?.bendahara || p?.bendahara_kas || ""));
        setKetuaDkm(safeStr(p?.ketua_dkm || p?.ketua_takmir || ""));
        setRunningText(safeStr(p?.running_text));
        setLogoUrl(isValidImageSrc(rawLogo) ? rawLogo : "");
        setQrisUrl(isValidImageSrc(rawQris) ? rawQris : "");
      }
    } catch (error) {
      console.error("Gagal memuat profil masjid:", error);
    }
  };

  useEffect(() => {
    loadProfil();
  }, []);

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

  const handleFileUpload = async (
    e: React.ChangeEvent<HTMLInputElement>,
    setter: (val: string) => void,
    options: { maxSize: number; preferPng?: boolean; label: string }
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > 4 * 1024 * 1024) {
      alert(`Ukuran file ${options.label} maksimal 4MB.`);
      e.target.value = "";
      return;
    }

    try {
      const compressedDataUrl = await compressImageFile(file, {
        maxSize: options.maxSize,
        preferPng: options.preferPng,
        maxChars: 46000,
      });

      if (compressedDataUrl.length > 48500) {
        alert(
          `Data ${options.label} masih terlalu padat untuk sel Google Sheets. ` +
            "Sebaiknya masukkan URL gambar langsung (https://...)."
        );
        e.target.value = "";
        return;
      }

      setter(compressedDataUrl);
    } catch (error) {
      console.error(`Gagal memproses ${options.label}:`, error);
      alert(`Gagal memproses gambar ${options.label}. Pastikan file PNG/JPG valid.`);
    } finally {
      e.target.value = "";
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();

    const cleanLogoStr = safeStr(logoUrl);
    const cleanQrisStr = safeStr(qrisUrl);
    const cleanLogo = isValidImageSrc(cleanLogoStr) ? safeTrim(cleanLogoStr) : "";
    const cleanQris = isValidImageSrc(cleanQrisStr) ? safeTrim(cleanQrisStr) : "";

    if (cleanLogo.length > 48500) {
      alert("Data Logo Masjid terlalu panjang untuk sel Google Sheets. Gunakan URL/path gambar.");
      return;
    }

    if (cleanQris.length > 48500) {
      alert("Data QRIS Donasi terlalu panjang untuk sel Google Sheets. Gunakan URL/path gambar.");
      return;
    }

    const alamatFinal = gabungTempatDanAlamat(tempatMasjid, alamat);
    const cleanBendahara = safeTrim(bendahara);
    const cleanKetuaDkm = safeTrim(ketuaDkm);

    setLoading(true);
    try {
      const payload = {
        action: "updateProfil",
        nama_masjid: safeTrim(namaMasjid),
        alamat: alamatFinal,
        telepon: safeTrim(telepon),
        bendahara: cleanBendahara,
        bendahara_kas: cleanBendahara,
        ketua_dkm: cleanKetuaDkm,
        ketua_takmir: cleanKetuaDkm,
        running_text: safeTrim(runningText),
        qris_url: cleanQris,
        logo_url: cleanLogo,
      };

      const res = await postImarohAction(payload);
      alert(safeTrim(res.message) || "Profil masjid berhasil diperbarui ke Google Sheets.");
      await loadProfil();
    } catch (error) {
      console.error("Gagal menyimpan profil:", error);
      alert(error instanceof Error ? error.message : "Gagal menyimpan profil masjid.");
    } finally {
      setLoading(false);
    }
  };

  const strLogo = safeStr(logoUrl);
  const strQris = safeStr(qrisUrl);
  const logoPreviewValid = isValidImageSrc(strLogo);
  const qrisPreviewValid = isValidImageSrc(strQris);

  return (
    <main className="min-h-screen bg-[#f8f9ff] text-[#0b1c30] p-4 md:p-8">
      <div className="max-w-4xl mx-auto space-y-6">
        {/* Top Header */}
        <div className="bg-white p-6 rounded-2xl shadow-sm border border-slate-200 flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
          <div>
            <span className="text-[10px] uppercase tracking-wider font-bold text-[#047857] bg-emerald-50 px-3 py-1 rounded-full border border-emerald-100">
              Modul Konfigurasi DKM
            </span>
            <h1 className="text-2xl font-extrabold text-[#0b1c30] mt-2">
              Profil & Pengaturan Masjid
            </h1>
            <p className="text-xs text-slate-500 mt-0.5">
              Kelola identitas, pengurus penandatangan laporan, tempat/alamat masjid, logo, QRIS donasi, dan running text beranda.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => router.push("/admin")}
              className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold transition duration-200 shadow-sm"
            >
              ← Kembali ke Dashboard
            </button>
            <button
              type="button"
              onClick={handleLogout}
              className="px-4 py-2 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-xs font-semibold transition duration-200 shadow-sm"
            >
              Keluar
            </button>
          </div>
        </div>

        {/* Form Pengaturan Profil */}
        <div className="bg-white p-6 md:p-8 rounded-3xl shadow-sm border border-slate-200">
          <form onSubmit={handleSave} className="space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Nama Resmi Masjid
                </label>
                <input
                  type="text"
                  value={safeStr(namaMasjid)}
                  onChange={(e) => setNamaMasjid(e.target.value)}
                  placeholder="Contoh: Masjid Baitul Muminin"
                  className="w-full px-4 py-3 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-[#047857]"
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Tempat / Lokasi Masjid (Sub-judul Header)
                </label>
                <input
                  type="text"
                  value={safeStr(tempatMasjid)}
                  onChange={(e) => setTempatMasjid(e.target.value)}
                  placeholder="Contoh: Perumahan Citra Mandiri Regency"
                  className="w-full px-4 py-3 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-[#047857]"
                />
                <p className="text-[11px] text-slate-500 mt-1">
                  Tampil di bawah nama masjid pada header dan ikut tersimpan ke Google Sheets.
                </p>
              </div>
            </div>

            {/* Pengurus Penandatangan Laporan Kas */}
            <div className="p-5 rounded-2xl bg-emerald-50/50 border border-emerald-200 space-y-3">
              <div>
                <span className="text-xs font-bold text-emerald-950 uppercase tracking-wider block">
                  Pengesahan Laporan Keuangan Kas
                </span>
                <p className="text-[11px] text-slate-600 mt-0.5">
                  Nama pengurus otomatis tercetak di bagian tanda tangan laporan kas saat dicetak/PDF.
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Nama Bendahara Kas
                  </label>
                  <input
                    type="text"
                    value={safeStr(bendahara)}
                    onChange={(e) => setBendahara(e.target.value)}
                    placeholder="Contoh: H. Ahmad Fauzi"
                    className="w-full px-4 py-2.5 rounded-xl border border-slate-300 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-[#047857]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Nama Ketua Takmir / DKM
                  </label>
                  <input
                    type="text"
                    value={safeStr(ketuaDkm)}
                    onChange={(e) => setKetuaDkm(e.target.value)}
                    placeholder="Contoh: H. Bambang Sutrisno"
                    className="w-full px-4 py-2.5 rounded-xl border border-slate-300 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-[#047857]"
                  />
                </div>
              </div>
            </div>

            {/* Bagian Upload & Preview Logo Masjid */}
            <div className="p-5 rounded-2xl bg-slate-50 border border-slate-200 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <label className="block text-xs font-bold text-slate-800 uppercase tracking-wider">
                  Logo Masjid (PNG Transparan)
                </label>
                {strLogo && (
                  <button
                    type="button"
                    onClick={() => setLogoUrl("")}
                    className="text-[11px] font-semibold text-rose-600 hover:text-rose-700"
                  >
                    Hapus Logo
                  </button>
                )}
              </div>
              <div className="flex flex-col sm:flex-row items-center gap-4">
                <div className="w-16 h-16 flex items-center justify-center overflow-hidden flex-shrink-0">
                  {logoPreviewValid ? (
                    <img
                      src={strLogo}
                      alt="Preview Logo"
                      className="w-full h-full object-contain"
                    />
                  ) : (
                    <span className="text-2xl">🕌</span>
                  )}
                </div>
                <div className="space-y-2 w-full">
                  <input
                    type="file"
                    accept="image/png, image/jpeg"
                    onChange={(e) =>
                      handleFileUpload(e, setLogoUrl, {
                        maxSize: 320,
                        preferPng: true,
                        label: "Logo Masjid",
                      })
                    }
                    className="w-full text-xs text-slate-500 file:mr-4 file:py-2 file:px-4 file:rounded-xl file:border-0 file:text-xs file:font-semibold file:bg-emerald-50 file:text-[#047857] hover:file:bg-emerald-100 cursor-pointer"
                  />
                  <input
                    type="text"
                    value={strLogo.startsWith("data:") ? "[Gambar Lokal Terunggah]" : strLogo}
                    onChange={(e) => {
                      const val = e.target.value;
                      if (val !== "[Gambar Lokal Terunggah]") {
                        setLogoUrl(val);
                      }
                    }}
                    placeholder="Atau masukkan URL / link gambar langsung (https://...)..."
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs focus:outline-none focus:ring-2 focus:ring-[#047857]"
                  />
                  <p className="text-[11px] text-slate-500">
                    Pilih file langsung dari perangkat (otomatis dikompresi) atau masukkan tautan URL.
                  </p>
                </div>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Alamat Lengkap Masjid
              </label>
              <textarea
                value={safeStr(alamat)}
                onChange={(e) => setAlamat(e.target.value)}
                rows={3}
                placeholder="Masukkan alamat lengkap masjid..."
                className="w-full px-4 py-3 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-[#047857]"
                required
              />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Nomor Telepon / Kontak DKM
                </label>
                <input
                  type="text"
                  value={safeStr(telepon)}
                  onChange={(e) => setTelepon(e.target.value)}
                  placeholder="Contoh: 081234567890"
                  className="w-full px-4 py-3 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-[#047857]"
                />
              </div>

              {/* Bagian Upload & Preview QRIS Donasi */}
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <label className="block text-xs font-semibold text-slate-700">
                    Gambar / QRIS Donasi
                  </label>
                  {strQris && (
                    <button
                      type="button"
                      onClick={() => setQrisUrl("")}
                      className="text-[11px] font-semibold text-rose-600 hover:text-rose-700"
                    >
                      Hapus QRIS
                    </button>
                  )}
                </div>
                <div className="flex items-center gap-3">
                  <div className="w-16 h-16 rounded-xl bg-white border border-slate-300 flex items-center justify-center p-1 overflow-hidden flex-shrink-0 shadow-inner">
                    {qrisPreviewValid ? (
                      <img src={strQris} alt="QRIS" className="w-full h-full object-contain" />
                    ) : (
                      <span className="text-lg">💳</span>
                    )}
                  </div>
                  <div className="w-full space-y-1.5">
                    <input
                      type="file"
                      accept="image/png, image/jpeg"
                      onChange={(e) =>
                        handleFileUpload(e, setQrisUrl, {
                          maxSize: 480,
                          preferPng: false,
                          label: "QRIS Donasi",
                        })
                      }
                      className="w-full text-xs text-slate-500 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:text-[11px] file:font-semibold file:bg-slate-200 file:text-slate-700 hover:file:bg-slate-300 cursor-pointer"
                    />
                    <input
                      type="text"
                      value={strQris.startsWith("data:") ? "[Gambar QRIS Lokal Terunggah]" : strQris}
                      onChange={(e) => {
                        const val = e.target.value;
                        if (val !== "[Gambar QRIS Lokal Terunggah]") {
                          setQrisUrl(val);
                        }
                      }}
                      placeholder="Atau URL QRIS (https://...)..."
                      className="w-full px-3 py-1.5 rounded-lg border border-slate-300 text-xs focus:outline-none focus:ring-2 focus:ring-[#047857]"
                    />
                  </div>
                </div>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Running Text Beranda (Pesan Berjalan untuk Jamaah)
              </label>
              <input
                type="text"
                value={safeStr(runningText)}
                onChange={(e) => setRunningText(e.target.value)}
                placeholder="Contoh: Selamat Datang di Masjid, mohon matikan HP saat shalat."
                className="w-full px-4 py-3 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-[#047857]"
              />
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full py-3.5 px-4 rounded-xl bg-[#047857] hover:bg-[#064e3b] text-white font-semibold text-sm transition duration-200 shadow-md disabled:opacity-50"
            >
              {loading ? "Menyimpan ke Sheets..." : "Simpan Perubahan Profil ke Sheets"}
            </button>
          </form>
        </div>
      </div>
    </main>
  );
}
```[cite: 16]

---

### 2. Kode Lengkap `app/admin/page.tsx` (Tersinkronisasi dengan Bendahara & Ketua DKM dari Profil)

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
  nominal?: number | string;
  bukti_url?: string;
  pencatat?: string;
  [key: string]: any;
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

function formatKategoriLabel(jenis: string): string {
  if (!jenis || jenis === "semua") return "Semua Jenis (Masuk & Keluar)";
  if (jenis === "masuk") return "Masuk Saja";
  if (jenis === "keluar") return "Keluar Saja";
  return jenis;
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
  const [nominal, setNominal] = useState("");
  const [keterangan, setKeterangan] = useState("");
  const [notaPreview, setNotaPreview] = useState("");
  const [notaName, setNotaName] = useState("");
  const [processingNota, setProcessingNota] = useState(false);
  const [pencatatAktif, setPencatatAktif] = useState("Admin DKM");

  const [loading, setLoading] = useState(false);
  const [loadingData, setLoadingData] = useState(true);
  const [savingEdit, setSavingEdit] = useState(false);
  const [transaksiList, setTransaksiList] = useState<Transaction[]>([]);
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

  // State untuk Filter & Pencarian
  const [filterBulan, setFilterBulan] = useState("semua");
  const [filterJenis, setFilterJenis] = useState("semua");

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
  });

  const GOOGLE_SHEETS_URL =
    "https://docs.google.com/spreadsheets/d/1v4ckXNCDzC749ecoLLaaAch4Fbfw7bWr6tirfYgYMfw/edit?gid=501383615#gid=501383615";

  const loadDataKas = async () => {
    try {
      setLoadingData(true);
      const result: any = await fetchImarohData("all");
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

        if (Array.isArray(result.kas)) {
          const rawData = result.kas;

          const formattedData = rawData.map((item: any, index: number) => {
            const originalId = item.id_transaksi || item.id;

            if (originalId) {
              return { ...item, id_transaksi: originalId };
            }

            const dateStr = item.tanggal ? String(item.tanggal).split("T")[0] : "2026-11-01";
            const [y, m] = dateStr.split("-");
            const ym = y && m ? `${y}${m}` : "202611";
            const jenisStr = String(item.jenis || "").toLowerCase();
            const prefix = jenisStr.includes("keluar") ? "OUT-" : "IN-";
            const paddedIdx = String(index + 1).padStart(3, "0");

            return {
              ...item,
              id_transaksi: `${prefix}${ym}-${paddedIdx}`,
            };
          });

          const sortedData = [...formattedData].reverse();
          setTransaksiList(sortedData);

          let totalMasuk = 0;
          let totalKeluar = 0;

          formattedData.forEach((item: any) => {
            const nominalVal = Number(item.nominal || 0);
            const jenisStr = String(item.jenis || "").toLowerCase();

            if (jenisStr.includes("masuk")) {
              totalMasuk += nominalVal;
            } else if (jenisStr.includes("keluar")) {
              totalKeluar += nominalVal;
            }
          });

          setKpi({
            kasMasuk: totalMasuk,
            kasKeluar: totalKeluar,
            saldoAkhir: totalMasuk - totalKeluar,
          });
        }
      }
    } catch (err) {
      console.error("Gagal memuat data kas:", err);
    } finally {
      setLoadingData(false);
    }
  };

  useEffect(() => {
    setPrintMeta(createPrintStamp());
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
    setEditingTx({
      ...item,
      jenis: String(item.jenis || "").toLowerCase().includes("keluar") ? "keluar" : "masuk",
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

    if (!ket || !Number.isFinite(nilaiNominal) || nilaiNominal <= 0) {
      alert("Isi keterangan dan nominal yang lebih besar dari 0.");
      return;
    }

    const parts = new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Jakarta",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).formatToParts(new Date());

    const getPart = (type: Intl.DateTimeFormatPartTypes) =>
      parts.find((part) => part.type === type)?.value ?? "";

    const tanggal = `${getPart("year")}-${getPart("month")}-${getPart("day")}`;

    setLoading(true);
    try {
      const payload: Record<string, unknown> = {
        action: "tambahKas",
        jenis,
        nominal: nilaiNominal,
        keterangan: ket,
        tanggal,
        pencatat: pencatatAktif,
      };
      if (notaPreview) {
        payload.bukti_base64 = notaPreview;
      }

      const res = await postImarohAction(payload);
      alert(res.message || "Transaksi kas berhasil disimpan ke Google Sheets.");
      setNominal("");
      setKeterangan("");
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

    setSavingEdit(true);
    try {
      const payload: Record<string, unknown> = {
        action: "editKas",
        id_transaksi: editingTx.id_transaksi,
        tanggal: editingTx.tanggal ? String(editingTx.tanggal).split("T")[0] : "",
        keterangan: editingTx.keterangan,
        jenis: editingTx.jenis,
        nominal: Number(editingTx.nominal),
        pencatat: pencatatAktif,
      };

      if (editNotaPreview) {
        payload.bukti_base64 = editNotaPreview;
      } else if (editHapusBukti) {
        payload.hapus_bukti = true;
      }

      const res = await postImarohAction(payload);
      alert(res.message || "Transaksi kas berhasil diperbarui.");
      handleCloseEditModal();
      await loadDataKas();
    } catch (error) {
      console.error("Gagal memperbarui transaksi:", error);
      alert(error instanceof Error ? error.message : "Gagal memperbarui transaksi.");
    } finally {
      setSavingEdit(false);
    }
  };

  const handleDelete = async (id_transaksi: string) => {
    if (!confirm(`Yakin ingin menghapus transaksi dengan ID ${id_transaksi}?`)) return;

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
    const bulanItem = tanggalItem.slice(0, 7);
    const jenisItem = String(item.jenis || "").toLowerCase();

    const matchBulan = filterBulan === "semua" || bulanItem === filterBulan;

    let matchJenis = true;
    if (filterJenis === "masuk") {
      matchJenis = jenisItem.includes("masuk");
    } else if (filterJenis === "keluar") {
      matchJenis = jenisItem.includes("keluar");
    }

    return matchBulan && matchJenis;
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
      transaksiList
        .map((item) => (item.tanggal ? String(item.tanggal).split("T")[0].slice(0, 7) : ""))
        .filter((b) => b !== "")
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
            <span className="text-xs uppercase tracking-wider font-semibold text-[#047857] bg-emerald-50 px-3 py-1 rounded-full border border-emerald-100">
              Panel Superadmin DKM
            </span>
            <h1 className="text-2xl font-extrabold text-[#0b1c30] mt-2">
              Dashboard Keuangan & Masjid Digital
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

        {/* KPI Cards */}
        <div className="print:hidden grid grid-cols-1 md:grid-cols-3 gap-6">
          <div className="bg-gradient-to-br from-[#064e3b] to-[#003527] text-white p-6 rounded-2xl shadow-md">
            <span className="text-xs text-[#b0f0d6] uppercase font-semibold">Total Saldo Kas</span>
            <h3 className="text-3xl font-extrabold mt-2">
              {loadingData ? "Memuat..." : `Rp ${kpi.saldoAkhir.toLocaleString("id-ID")}`}
            </h3>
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

        {/* Form & Status Grid */}
        <div className="print:hidden grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="bg-white p-6 rounded-2xl shadow-sm border border-slate-200">
            <h2 className="font-bold text-lg text-[#0b1c30] mb-4">Catat Transaksi Kas Baru</h2>
            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Jenis Transaksi
                </label>
                <select
                  value={jenis}
                  onChange={(e) => setJenis(e.target.value)}
                  className="w-full px-4 py-2.5 rounded-xl border border-slate-300 bg-white text-sm"
                >
                  <option value="masuk">Kas Masuk (Infak / Donasi)</option>
                  <option value="keluar">Kas Keluar (Operasional / Belanja)</option>
                </select>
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
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Keterangan / Uraian
                </label>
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
                        Terkompresi otomatis & siap disimpan ke Google Drive.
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
                  <span className="text-slate-600 font-medium">Proxy & Web App:</span>
                  <span className="text-[#047857] font-semibold">connected (/api/imaroh)</span>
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
          {/* Kop Cetak A4 (Logo Proporsional + Jarak Lega + Judul & Alamat Seimbang) */}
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
                Kategori: <strong>{formatKategoriLabel(filterJenis)}</strong>
              </span>
            </div>
          </div>

          <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
            <div>
              <h2 className="font-bold text-lg text-[#0b1c30]">Riwayat Mutasi & Laporan Kas</h2>
              <p className="print:hidden text-xs text-slate-500">
                Filter transaksi berdasarkan bulan dan jenis pengeluaran/pemasukan.
              </p>
            </div>

            <div className="print:hidden flex flex-wrap items-center gap-3">
              <select
                value={filterBulan}
                onChange={(e) => setFilterBulan(e.target.value)}
                className="px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs font-semibold text-slate-700"
              >
                <option value="semua">Semua Bulan</option>
                {daftarBulanUnik.map((bulan) => (
                  <option key={bulan} value={bulan}>
                    Bulan: {bulan}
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

              <button
                type="button"
                onClick={handleCetakLaporan}
                className="px-4 py-2 rounded-xl bg-[#047857] hover:bg-[#064e3b] text-white text-xs font-semibold shadow-sm"
              >
                🖨️ Cetak Laporan
              </button>
            </div>
          </div>

          {/* Ringkasan Kas (Menampilkan Kas Masuk, Kas Keluar, dan Saldo Bersih) */}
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
                  <th className="p-3">Keterangan</th>
                  <th className="p-3">Jenis</th>
                  <th className="p-3">Nota</th>
                  <th className="p-3 text-right">Nominal (Rp)</th>
                  <th className="print:hidden p-3 text-center">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 print:divide-slate-200">
                {loadingData ? (
                  <tr>
                    <td colSpan={7} className="p-8 text-center text-slate-400">
                      Memuat data transaksi dari Google Sheets...
                    </td>
                  </tr>
                ) : filteredTransaksi.length > 0 ? (
                  filteredTransaksi.map((item, idx) => (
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
                      <td className="p-3 font-medium text-slate-800">{item.keterangan || "-"}</td>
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
                        <button
                          type="button"
                          onClick={() => handleOpenEditModal(item)}
                          className="px-3 py-1.5 bg-amber-500 hover:bg-amber-600 text-white rounded-lg text-xs font-semibold transition shadow-sm"
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(item.id_transaksi || "")}
                          className="px-3 py-1.5 bg-rose-600 hover:bg-rose-700 text-white rounded-lg text-xs font-semibold transition shadow-sm"
                        >
                          Hapus
                        </button>
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan={7} className="p-8 text-center text-slate-400">
                      Tidak ada data transaksi.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          {/* Blok Pengesahan Laporan saat Cetak / PDF */}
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

              {/* Fitur Ganti / Tambah / Hapus Foto Nota di Modal Edit */}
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
