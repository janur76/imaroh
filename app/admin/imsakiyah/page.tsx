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

export default function AdminImsakiyahPage() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [imsakiyahAktif, setImsakiyahAktif] = useState(false);
  const [savingToggle, setSavingToggle] = useState(false);
  const [savingDay, setSavingDay] = useState(false);
  const [savingBulk, setSavingBulk] = useState(false);

  const [jadwalList, setJadwalList] = useState<JadwalImsakiyahHari[]>(
    DEFAULT_JADWAL_IMSAKIYAH_SIDOARJO
  );
  const [editingHari, setEditingHari] = useState<JadwalImsakiyahHari | null>(null);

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

  const handleSaveHari = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingHari) return;
    setSavingDay(true);
    try {
      const res = await postImarohAction({
        action: "saveImsakiyahHari",
        hari: editingHari.hari,
        tanggal_masehi: editingHari.tanggalMasehi,
        tanggal_hijriah: editingHari.tanggalHijriah,
        imsak: editingHari.imsak,
        subuh: editingHari.subuh,
        dzuhur: editingHari.dzuhur,
        ashar: editingHari.ashar,
        maghrib: editingHari.maghrib,
        isya: editingHari.isya,
        catatan_program: editingHari.catatanProgram || "",
      });
      alert(res.message || `Jadwal hari ke-${editingHari.hari} tersimpan.`);
      setEditingHari(null);
      await loadData();
    } catch (err) {
      alert(err instanceof Error ? err.message : "Gagal menyimpan jadwal hari ini.");
    } finally {
      setSavingDay(false);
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
              Nyalakan modal Imsakiyah saat memasuki bulan Ramadhan dan matikan kembali di luar musim Ramadhan.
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

        {/* Bar Aksi & Status */}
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
              disabled={savingBulk}
              onClick={handleSeedPreset30Hari}
              className="px-3.5 py-2 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 text-xs font-bold transition disabled:opacity-50"
            >
              {savingBulk ? "Menyimpan 30 Hari..." : "📥 Isi / Reset Template 30 Hari Sidoarjo"}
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
                  <td className="p-3 text-center whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => setEditingHari({ ...row })}
                      className="px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-600 text-white text-xs font-semibold transition"
                    >
                      Edit
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal Edit Jadwal Per Hari */}
      {editingHari && (
        <div
          className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto"
          onClick={() => setEditingHari(null)}
        >
          <div
            className="bg-white rounded-3xl max-w-lg w-full p-6 shadow-2xl border border-slate-100 space-y-4 my-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-lg font-extrabold text-[#0b1c30]">
                Edit Jadwal Imsakiyah — Hari ke-{editingHari.hari}
              </h3>
              <button
                type="button"
                onClick={() => setEditingHari(null)}
                className="px-2.5 py-1 rounded-lg bg-slate-100 text-xs font-bold text-slate-600"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleSaveHari} className="space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Tanggal Hijriah
                  </label>
                  <input
                    type="text"
                    value={editingHari.tanggalHijriah}
                    onChange={(e) =>
                      setEditingHari({ ...editingHari, tanggalHijriah: e.target.value })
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
                    value={editingHari.tanggalMasehi}
                    onChange={(e) =>
                      setEditingHari({ ...editingHari, tanggalMasehi: e.target.value })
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
                      value={editingHari[field]}
                      onChange={(e) =>
                        setEditingHari({ ...editingHari, [field]: e.target.value })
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
                  value={editingHari.catatanProgram || ""}
                  onChange={(e) =>
                    setEditingHari({ ...editingHari, catatanProgram: e.target.value })
                  }
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs"
                />
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setEditingHari(null)}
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
