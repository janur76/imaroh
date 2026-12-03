"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { fetchImarohData } from "@/lib/api";
import {
  DEFAULT_JADWAL_IMSAKIYAH_SIDOARJO,
  isImsakiyahAktif,
  JadwalImsakiyahHari,
  normalizeImsakiyahRows,
} from "@/lib/imsakiyah-sidoarjo";

async function postImarohAction(payload: Record<string, unknown>) {
  const res = await fetch("/api/imaroh", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  const data = (await res.json()) as { ok?: boolean; error?: string; message?: string };
  if (!res.ok || !data.ok) {
    throw new Error(data.error || "Gagal menyimpan perubahan Imsakiyah.");
  }
  return data;
}

function createEmptyHariForm(hari = 1): JadwalImsakiyahHari {
  const preset =
    DEFAULT_JADWAL_IMSAKIYAH_SIDOARJO.find((d) => d.hari === hari) ||
    DEFAULT_JADWAL_IMSAKIYAH_SIDOARJO[0];
  return {
    ...preset,
    hari,
  };
}

export default function AdminImsakiyahPage() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [imsakiyahAktif, setImsakiyahAktif] = useState(false);
  const [savingToggle, setSavingToggle] = useState(false);
  const [savingDay, setSavingDay] = useState(false);
  const [savingBulk, setSavingBulk] = useState(false);
  const [deletingHari, setDeletingHari] = useState<number | null>(null);

  const [jadwalList, setJadwalList] = useState<JadwalImsakiyahHari[]>(
    DEFAULT_JADWAL_IMSAKIYAH_SIDOARJO
  );
  const [formHari, setFormHari] = useState<JadwalImsakiyahHari | null>(null);
  const [isCreatingNew, setIsCreatingNew] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetchImarohData("all", { allowStale: false });
      const rawProfil = Array.isArray(res?.profil) ? res.profil[0] : res?.profil;
      setImsakiyahAktif(isImsakiyahAktif(rawProfil));
      setJadwalList(normalizeImsakiyahRows((res as any)?.imsakiyah));
    } catch (err) {
      console.error("Gagal memuat data Imsakiyah:", err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleToggleAktif = async () => {
    const nextVal = !imsakiyahAktif;
    setSavingToggle(true);
    setImsakiyahAktif(nextVal);
    try {
      await postImarohAction({
        action: "updateProfil",
        imsakiyah_aktif: nextVal ? "true" : "false",
      });
    } catch (err) {
      setImsakiyahAktif(!nextVal);
      alert(err instanceof Error ? err.message : "Gagal mengubah status modal Imsakiyah.");
    } finally {
      setSavingToggle(false);
    }
  };

  const openCreateModal = () => {
    setIsCreatingNew(true);
    setFormHari(createEmptyHariForm(1));
  };

  const openEditModal = (row: JadwalImsakiyahHari) => {
    setIsCreatingNew(false);
    setFormHari({ ...row });
  };

  const handleSaveHari = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formHari) return;
    setSavingDay(true);
    try {
      const res = await postImarohAction({
        action: "saveImsakiyahHari",
        hari: Number(formHari.hari),
        tanggal_masehi: formHari.tanggalMasehi,
        tanggal_hijriah: formHari.tanggalHijriah,
        imsak: formHari.imsak,
        subuh: formHari.subuh,
        dzuhur: formHari.dzuhur,
        ashar: formHari.ashar,
        maghrib: formHari.maghrib,
        isya: formHari.isya,
        catatan_program: formHari.catatanProgram || "",
      });
      alert(res.message || `Jadwal hari ke-${formHari.hari} berhasil disimpan.`);
      setFormHari(null);
      await loadData();
    } catch (err) {
      alert(err instanceof Error ? err.message : "Gagal menyimpan jadwal hari ini.");
    } finally {
      setSavingDay(false);
    }
  };

  const handleResetSingleHari = async (hari: number) => {
    const preset =
      DEFAULT_JADWAL_IMSAKIYAH_SIDOARJO.find((d) => d.hari === hari) ||
      createEmptyHariForm(hari);
    if (!confirm(`Kembalikan jadwal Hari ke-${hari} ke pengaturan bawaan?`)) return;

    setDeletingHari(hari);
    try {
      await postImarohAction({
        action: "saveImsakiyahHari",
        hari: preset.hari,
        tanggal_masehi: preset.tanggalMasehi,
        tanggal_hijriah: preset.tanggalHijriah,
        imsak: preset.imsak,
        subuh: preset.subuh,
        dzuhur: preset.dzuhur,
        ashar: preset.ashar,
        maghrib: preset.maghrib,
        isya: preset.isya,
        catatan_program: preset.catatanProgram || "",
      });
      await loadData();
    } catch (err) {
      alert(err instanceof Error ? err.message : "Gagal mereset jadwal hari ini.");
    } finally {
      setDeletingHari(null);
    }
  };

  const handleSeedPreset30Hari = async () => {
    if (
      !confirm(
        "Isi / reset 30 hari jadwal Imsakiyah Sidoarjo ke template bawaan di Google Sheets?"
      )
    ) {
      return;
    }
    setSavingBulk(true);
    try {
      const res = await postImarohAction({
        action: "bulkSaveImsakiyah",
        items: DEFAULT_JADWAL_IMSAKIYAH_SIDOARJO,
      });
      alert(res.message || "Template 30 hari Imsakiyah Sidoarjo berhasil disimpan.");
      await loadData();
    } catch (err) {
      alert(err instanceof Error ? err.message : "Gagal menyimpan preset 30 hari.");
    } finally {
      setSavingBulk(false);
    }
  };

  return (
    <main className="min-h-screen bg-[#f8f9ff] text-[#0b1c30] p-4 md:p-8">
      <div className="max-w-7xl mx-auto space-y-6">
        {/* Header Admin + Tombol Saklar ON/OFF Modal Ramadhan */}
        <div className="relative overflow-hidden bg-gradient-to-br from-[#022c22] via-[#064e3b] to-[#047857] text-white p-6 rounded-3xl border border-emerald-500/30 shadow-lg flex flex-col lg:flex-row justify-between items-start lg:items-center gap-4">
          <div>
            <span className="text-[11px] uppercase font-bold tracking-wider text-emerald-300 bg-white/10 px-3 py-1 rounded-full border border-emerald-300/25 inline-block">
              Modul Ramadhan • Kab. Sidoarjo
            </span>
            <h1 className="text-2xl font-extrabold text-white mt-2">
              Kelola Jadwal Imsakiyah &amp; Program Ramadhan
            </h1>
            <p className="text-xs text-emerald-100/85 mt-1">
              CRUD jadwal 30 hari Sidoarjo, catatan agenda harian, dan saklar aktif/nonaktif modal Ramadhan.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              disabled={savingToggle || loading}
              onClick={handleToggleAktif}
              className={`px-4 py-2.5 rounded-xl text-xs font-extrabold transition shadow-md border ${
                imsakiyahAktif
                  ? "bg-amber-400 hover:bg-amber-300 text-slate-950 border-amber-300"
                  : "bg-white/15 hover:bg-white/25 text-white border-white/30"
              }`}
            >
              {savingToggle
                ? "Menyimpan..."
                : imsakiyahAktif
                ? "🌙 Modal Imsakiyah: ON (Tampil di Beranda)"
                : "💤 Modal Imsakiyah: OFF (Disembunyikan)"}
            </button>

            <button
              type="button"
              onClick={() => router.push("/admin")}
              className="px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 text-white border border-white/25 text-xs font-bold transition"
            >
              ← Dashboard Admin
            </button>
          </div>
        </div>

        {/* Penjelasan Singkat Koneksi Program Ramadhan */}
        <div className="bg-emerald-50/80 border border-emerald-200/90 rounded-2xl p-4 text-xs text-emerald-950 space-y-1">
          <p className="font-extrabold">Alur Terhubung ke Program Ramadhan di Portal:</p>
          <p>
            • <span className="font-bold">Agenda Hari Ini</span> di modal mengikuti kolom{" "}
            <span className="font-mono">catatan_program</span> per hari.
          </p>
          <p>
            • Tautan program di bawah modal mengarah ke bagian <span className="font-bold">#kajian</span>{" "}
            (Tarawih, Tadarus &amp; Kultum), <span className="font-bold">#syiar-masjid</span> (Takjil,
            Buka Bersama &amp; Syiar), dan <span className="font-bold">#qris</span> (Infak, Zakat &amp;
            Mutasi Kas).
          </p>
        </div>

        {/* Bar Aksi CRUD & Status */}
        <div className="bg-white p-5 rounded-2xl shadow-sm border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="text-xs text-slate-600">
            Status di Portal Publik:{" "}
            {imsakiyahAktif ? (
              <span className="font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 rounded-full">
                AKTIF (Tombol &amp; Modal Imsakiyah Sidoarjo Tampil)
              </span>
            ) : (
              <span className="font-bold text-slate-600 bg-slate-100 border border-slate-200 px-2.5 py-0.5 rounded-full">
                NONAKTIF (Tersembunyi di Luar Ramadhan)
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={openCreateModal}
              className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition shadow-xs"
            >
              + Tambah / Atur Hari
            </button>
            <button
              type="button"
              disabled={savingBulk}
              onClick={handleSeedPreset30Hari}
              className="px-3.5 py-2 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 text-xs font-bold transition disabled:opacity-50"
            >
              {savingBulk ? "Menyimpan 30 Hari..." : "📥 Isi / Reset 30 Hari"}
            </button>
            <button
              type="button"
              onClick={loadData}
              className="px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold transition"
            >
              🔄 Muat Ulang
            </button>
          </div>
        </div>

        {/* Tabel Jadwal 30 Hari */}
        <div className="bg-white p-6 rounded-2xl shadow-sm border border-slate-200 overflow-x-auto">
          <table className="w-full text-left text-xs text-slate-600">
            <thead className="bg-slate-50 text-slate-700 uppercase font-semibold border-b border-slate-200">
              <tr>
                <th className="p-3">Hari</th>
                <th className="p-3">Tanggal</th>
                <th className="p-3">Imsak</th>
                <th className="p-3">Subuh</th>
                <th className="p-3">Dzuhur</th>
                <th className="p-3">Ashar</th>
                <th className="p-3">Maghrib</th>
                <th className="p-3">Isya</th>
                <th className="p-3">Catatan Agenda Ramadhan</th>
                <th className="p-3 text-center">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {jadwalList.map((row) => (
                <tr key={row.hari} className="hover:bg-slate-50 transition">
                  <td className="p-3 font-extrabold text-emerald-800 whitespace-nowrap">
                    H-{row.hari}
                  </td>
                  <td className="p-3 whitespace-nowrap">
                    <div className="font-semibold text-slate-800">{row.tanggalHijriah}</div>
                    <div className="text-[11px] text-slate-400">{row.tanggalMasehi}</div>
                  </td>
                  <td className="p-3 font-mono font-bold text-emerald-700">{row.imsak}</td>
                  <td className="p-3 font-mono">{row.subuh}</td>
                  <td className="p-3 font-mono">{row.dzuhur}</td>
                  <td className="p-3 font-mono">{row.ashar}</td>
                  <td className="p-3 font-mono font-bold text-amber-700">{row.maghrib}</td>
                  <td className="p-3 font-mono">{row.isya}</td>
                  <td className="p-3 max-w-xs text-slate-600">{row.catatanProgram || "-"}</td>
                  <td className="p-3 text-center whitespace-nowrap space-x-1.5">
                    <button
                      type="button"
                      onClick={() => openEditModal(row)}
                      className="px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-600 text-white text-xs font-semibold transition"
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      disabled={deletingHari === row.hari}
                      onClick={() => handleResetSingleHari(row.hari)}
                      className="px-2.5 py-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-xs font-semibold transition disabled:opacity-50"
                      title="Kembalikan hari ini ke default"
                    >
                      {deletingHari === row.hari ? "..." : "Reset"}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal Create / Edit Jadwal Per Hari */}
      {formHari && (
        <div
          className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto"
          onClick={() => setFormHari(null)}
        >
          <div
            className="bg-white rounded-3xl max-w-lg w-full p-6 shadow-2xl border border-slate-100 space-y-4 my-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-lg font-extrabold text-[#0b1c30]">
                {isCreatingNew
                  ? "Tambah / Atur Jadwal Imsakiyah Hari Ramadhan"
                  : `Edit Jadwal Imsakiyah — Hari ke-${formHari.hari}`}
              </h3>
              <button
                type="button"
                onClick={() => setFormHari(null)}
                className="px-2.5 py-1 rounded-lg bg-slate-100 text-xs font-bold text-slate-600"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleSaveHari} className="space-y-4">
              {isCreatingNew && (
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Hari Ramadhan (1–30)
                  </label>
                  <select
                    value={formHari.hari}
                    onChange={(e) => {
                      const h = Number(e.target.value);
                      const existing = jadwalList.find((item) => item.hari === h);
                      setFormHari(existing ? { ...existing } : createEmptyHariForm(h));
                    }}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-semibold"
                  >
                    {Array.from({ length: 30 }, (_, i) => i + 1).map((h) => (
                      <option key={h} value={h}>
                        Hari ke-{h} Ramadhan
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Tanggal Hijriah
                  </label>
                  <input
                    type="text"
                    value={formHari.tanggalHijriah}
                    onChange={(e) =>
                      setFormHari({ ...formHari, tanggalHijriah: e.target.value })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Tanggal Masehi
                  </label>
                  <input
                    type="text"
                    value={formHari.tanggalMasehi}
                    onChange={(e) =>
                      setFormHari({ ...formHari, tanggalMasehi: e.target.value })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs"
                    required
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                {(
                  [
                    ["imsak", "Imsak"],
                    ["subuh", "Subuh"],
                    ["dzuhur", "Dzuhur"],
                    ["ashar", "Ashar"],
                    ["maghrib", "Maghrib"],
                    ["isya", "Isya"],
                  ] as const
                ).map(([field, label]) => (
                  <div key={field}>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      {label} (WIB)
                    </label>
                    <input
                      type="text"
                      value={formHari[field]}
                      onChange={(e) =>
                        setFormHari({ ...formHari, [field]: e.target.value })
                      }
                      placeholder="04:12"
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 font-mono text-xs"
                      required
                    />
                  </div>
                ))}
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Catatan Agenda / Program Ramadhan Hari Ini
                </label>
                <textarea
                  rows={2}
                  value={formHari.catatanProgram || ""}
                  onChange={(e) =>
                    setFormHari({ ...formHari, catatanProgram: e.target.value })
                  }
                  placeholder="Contoh: Buka puasa bersama jamaah, shalat Tarawih, dan kultum ba'da Isya"
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs"
                />
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setFormHari(null)}
                  className="px-4 py-2 rounded-xl bg-slate-100 text-xs font-semibold text-slate-700"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={savingDay}
                  className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold disabled:opacity-50"
                >
                  {savingDay ? "Menyimpan..." : "Simpan Jadwal"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </main>
  );
}
