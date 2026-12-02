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
        {/* Top Header Hijau Gradasi */}
        <div className="relative overflow-hidden bg-gradient-to-br from-[#022c22] via-[#064e3b] to-[#047857] text-white p-6 rounded-3xl border border-emerald-500/30 shadow-lg flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
          <div className="relative z-10">
            <span className="text-[11px] uppercase tracking-wider font-bold text-emerald-300 bg-white/10 px-3 py-1 rounded-full border border-emerald-300/25 inline-block">
              Modul Konfigurasi DKM
            </span>
            <h1 className="text-2xl font-extrabold text-white mt-2">
              Profil &amp; Pengaturan Masjid
            </h1>
            <p className="text-xs text-emerald-100/85 mt-1">
              Kelola identitas, pengurus penandatangan laporan, tempat/alamat masjid, logo, QRIS donasi, dan running text beranda.
            </p>
          </div>

          <div className="relative z-10 flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => router.push("/admin")}
              className="px-4 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-white border border-white/25 text-xs font-bold transition duration-200"
            >
              ← Kembali ke Dashboard
            </button>
            <button
              type="button"
              onClick={handleLogout}
              className="px-4 py-2 rounded-xl bg-rose-500/20 hover:bg-rose-500/30 text-rose-100 border border-rose-300/35 text-xs font-bold transition duration-200"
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
