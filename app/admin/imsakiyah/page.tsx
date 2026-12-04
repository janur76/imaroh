"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import AdminGuideBanner from "@/components/admin/AdminGuideBanner";
import { fetchImarohData } from "@/lib/api";
import {
  DEFAULT_JADWAL_IMSAKIYAH_SIDOARJO,
  DEFAULT_PROGRAM_RAMADHAN,
  isImsakiyahAktif,
  JadwalImsakiyahHari,
  normalizeImsakiyahRows,
  normalizeProgramRamadhanList,
  PROGRAM_RAMADHAN_TARGET_OPTIONS,
  ProgramRamadhanLink,
  saveProfilFastCache,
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

function isPresetTarget(href: string): boolean {
  return PROGRAM_RAMADHAN_TARGET_OPTIONS.some(
    (opt) => opt.value !== "__custom__" && opt.value === href
  );
}

export default function AdminImsakiyahPage() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [profilData, setProfilData] = useState<Record<string, any>>({});
  const [imsakiyahAktif, setImsakiyahAktif] = useState(false);
  const [savingToggle, setSavingToggle] = useState(false);
  const [savingDay, setSavingDay] = useState(false);
  const [savingBulk, setSavingBulk] = useState(false);
  const [savingPrograms, setSavingPrograms] = useState(false);
  const [deletingHari, setDeletingHari] = useState<number | null>(null);

  const [jadwalList, setJadwalList] = useState<JadwalImsakiyahHari[]>(
    DEFAULT_JADWAL_IMSAKIYAH_SIDOARJO
  );
  const [programSlots, setProgramSlots] = useState<ProgramRamadhanLink[]>(
    DEFAULT_PROGRAM_RAMADHAN
  );
  const [savedProgramSlotsJson, setSavedProgramSlotsJson] = useState<string>(() =>
    JSON.stringify(DEFAULT_PROGRAM_RAMADHAN)
  );
  const [customTargetFlags, setCustomTargetFlags] = useState<[boolean, boolean, boolean]>([
    false,
    false,
    false,
  ]);

  const [formHari, setFormHari] = useState<JadwalImsakiyahHari | null>(null);
  const [initialFormHari, setInitialFormHari] = useState<JadwalImsakiyahHari | null>(null);
  const [isCreatingNew, setIsCreatingNew] = useState(false);
  const [showBulkConfirmModal, setShowBulkConfirmModal] = useState(false);

  const hasUnsavedPrograms = JSON.stringify(programSlots) !== savedProgramSlotsJson;
  const hasUnsavedHariForm = Boolean(
    formHari &&
      initialFormHari &&
      JSON.stringify(formHari) !== JSON.stringify(initialFormHari)
  );

  const closeHariModal = useCallback(() => {
    if (savingDay) return;
    setFormHari(null);
    setInitialFormHari(null);
  }, [savingDay]);

  const syncProgramsFromRaw = useCallback((rawJson: unknown) => {
    const normalized = normalizeProgramRamadhanList(rawJson);
    setProgramSlots(normalized);
    setSavedProgramSlotsJson(JSON.stringify(normalized));
    setCustomTargetFlags([
      !isPresetTarget(normalized[0]?.targetHref || ""),
      !isPresetTarget(normalized[1]?.targetHref || ""),
      !isPresetTarget(normalized[2]?.targetHref || ""),
    ]);
  }, []);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetchImarohData("all", { allowStale: false });
      const rawProfil = Array.isArray(res?.profil) ? res.profil[0] : res?.profil;
      if (rawProfil && typeof rawProfil === "object") {
        setProfilData(rawProfil);
        setImsakiyahAktif(isImsakiyahAktif(rawProfil));
        syncProgramsFromRaw(rawProfil.program_ramadhan_json);
        saveProfilFastCache(rawProfil);
      }
      setJadwalList(normalizeImsakiyahRows((res as any)?.imsakiyah));
    } catch (err) {
      console.error("Gagal memuat data Imsakiyah:", err);
    } finally {
      setLoading(false);
    }
  }, [syncProgramsFromRaw]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  useEffect(() => {
    const hasOpenModal = Boolean(formHari || showBulkConfirmModal);
    if (!hasOpenModal) return;

    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      if (showBulkConfirmModal && !savingBulk) {
        setShowBulkConfirmModal(false);
      } else if (formHari && !savingDay) {
        closeHariModal();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [formHari, showBulkConfirmModal, savingBulk, savingDay, closeHariModal]);

  useEffect(() => {
    if (!hasUnsavedPrograms && !hasUnsavedHariForm) return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [hasUnsavedPrograms, hasUnsavedHariForm]);

  const handleToggleAktif = async () => {
    const nextVal = !imsakiyahAktif;
    setSavingToggle(true);
    setImsakiyahAktif(nextVal);
    const updatedProfil = {
      ...profilData,
      imsakiyah_aktif: nextVal ? "true" : "false",
    };
    setProfilData(updatedProfil);
    saveProfilFastCache(updatedProfil);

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

  const handleSaveProgramSlots = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingPrograms(true);
    const serialized = JSON.stringify(programSlots);
    const updatedProfil = {
      ...profilData,
      program_ramadhan_json: serialized,
    };
    setProfilData(updatedProfil);
    saveProfilFastCache(updatedProfil);

    try {
      const res = await postImarohAction({
        action: "updateProfil",
        program_ramadhan_json: serialized,
      });
      setSavedProgramSlotsJson(serialized);
      alert(res.message || "3 Kartu Program Ramadhan berhasil disimpan.");
    } catch (err) {
      alert(err instanceof Error ? err.message : "Gagal menyimpan 3 kartu Program Ramadhan.");
    } finally {
      setSavingPrograms(false);
    }
  };

  const handleResetDefaultPrograms = () => {
    setProgramSlots(DEFAULT_PROGRAM_RAMADHAN.map((p) => ({ ...p })));
    setCustomTargetFlags([false, false, false]);
  };

  const openCreateModal = () => {
    const existing = jadwalList.find((item) => item.hari === 1);
    const initial = existing ? { ...existing } : createEmptyHariForm(1);
    setIsCreatingNew(true);
    setFormHari(initial);
    setInitialFormHari({ ...initial });
  };

  const openEditModal = (row: JadwalImsakiyahHari) => {
    const copy = { ...row };
    setIsCreatingNew(false);
    setFormHari(copy);
    setInitialFormHari({ ...copy });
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
      setInitialFormHari(null);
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

  const handleSeedPreset30Hari = () => {
    setShowBulkConfirmModal(true);
  };

  const confirmSeedPreset30Hari = async () => {
    setSavingBulk(true);
    try {
      const res = await postImarohAction({
        action: "bulkSaveImsakiyah",
        items: DEFAULT_JADWAL_IMSAKIYAH_SIDOARJO,
      });
      setShowBulkConfirmModal(false);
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
              CRUD jadwal 30 hari Sidoarjo, 3 kartu Program Ramadhan di modal, dan saklar aktif/nonaktif.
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

        {/* Panduan Pengisian Collapsible */}
        <AdminGuideBanner module="imsakiyah" />

        {/* Panel CRUD 3 Kartu Program Ramadhan (Di Bawah Modal Imsakiyah) */}
        <form
          onSubmit={handleSaveProgramSlots}
          className="bg-white p-6 rounded-3xl shadow-sm border border-slate-200 space-y-4"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-3.5">
            <div>
              <span className="inline-block text-[10px] font-extrabold uppercase tracking-wider text-emerald-800 bg-emerald-100 px-2.5 py-0.5 rounded-full">
                3 Slot Papan Cepat Modal
              </span>
              <h2 className="text-base font-extrabold text-[#0b1c30] mt-1">
                Kelola 3 Kartu &ldquo;Terhubung ke Program Ramadhan&rdquo;
              </h2>
              <p className="text-xs text-slate-500">
                Atur judul, ringkasan, dan tujuan klik 3 kartu di bagian bawah modal Imsakiyah Sidoarjo.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {hasUnsavedPrograms && (
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-amber-100 text-amber-900 border border-amber-300 text-[11px] font-bold">
                  <span className="h-2 w-2 rounded-full bg-amber-500" aria-hidden="true" />
                  Perubahan belum disimpan
                </span>
              )}
              <button
                type="button"
                onClick={handleResetDefaultPrograms}
                className="px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold transition"
              >
                Reset Default 3 Kartu
              </button>
              <button
                type="submit"
                disabled={savingPrograms}
                className={`px-4 py-2 rounded-xl text-white text-xs font-extrabold transition disabled:opacity-50 ${
                  hasUnsavedPrograms
                    ? "bg-amber-600 hover:bg-amber-700 shadow-sm"
                    : "bg-emerald-600 hover:bg-emerald-700"
                }`}
              >
                {savingPrograms ? "Menyimpan..." : "💾 Simpan 3 Kartu Program"}
              </button>
            </div>
          </div>

          {hasUnsavedPrograms && (
            <div className="rounded-2xl bg-amber-50 border border-amber-200 px-4 py-2.5 text-xs text-amber-950 flex flex-wrap items-center justify-between gap-2">
              <span className="font-semibold">
                Ada perubahan pada 3 kartu Program Ramadhan yang belum disimpan ke server.
              </span>
              <span className="text-[11px] text-amber-800 font-bold">
                Klik &ldquo;Simpan 3 Kartu Program&rdquo; untuk menerapkan.
              </span>
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            {programSlots.slice(0, 3).map((slot, idx) => {
              const isCustom = customTargetFlags[idx];
              const selectValue = isCustom ? "__custom__" : slot.targetHref;

              return (
                <div
                  key={slot.id || idx}
                  className="rounded-2xl bg-slate-50/90 border border-slate-200 p-4 space-y-3"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-black text-emerald-900">
                      Kartu Program #{idx + 1}
                    </span>
                    <span className="font-mono text-[10px] text-slate-400">
                      {slot.targetHref || "#kajian"}
                    </span>
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                      Badge / Label Singkat
                    </label>
                    <input
                      type="text"
                      value={slot.badge || ""}
                      onChange={(e) => {
                        const next = [...programSlots];
                        next[idx] = { ...next[idx], badge: e.target.value };
                        setProgramSlots(next);
                      }}
                      placeholder="Contoh: Ibadah & Kajian"
                      className="w-full px-3 py-2 rounded-xl bg-white border border-slate-300 text-xs"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                      Judul Kartu
                    </label>
                    <input
                      type="text"
                      value={slot.judul}
                      onChange={(e) => {
                        const next = [...programSlots];
                        next[idx] = { ...next[idx], judul: e.target.value };
                        setProgramSlots(next);
                      }}
                      placeholder="Judul program Ramadhan"
                      className="w-full px-3 py-2 rounded-xl bg-white border border-slate-300 text-xs font-semibold"
                      required
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                      Ringkasan Singkat
                    </label>
                    <textarea
                      rows={2}
                      value={slot.ringkasan}
                      onChange={(e) => {
                        const next = [...programSlots];
                        next[idx] = { ...next[idx], ringkasan: e.target.value };
                        setProgramSlots(next);
                      }}
                      placeholder="Penjelasan singkat program untuk jamaah"
                      className="w-full px-3 py-2 rounded-xl bg-white border border-slate-300 text-xs"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                      Tujuan Saat Diklik
                    </label>
                    <select
                      value={selectValue}
                      onChange={(e) => {
                        const val = e.target.value;
                        const nextFlags = [...customTargetFlags] as [boolean, boolean, boolean];
                        if (val === "__custom__") {
                          nextFlags[idx] = true;
                          setCustomTargetFlags(nextFlags);
                        } else {
                          nextFlags[idx] = false;
                          setCustomTargetFlags(nextFlags);
                          const nextSlots = [...programSlots];
                          nextSlots[idx] = { ...nextSlots[idx], targetHref: val };
                          setProgramSlots(nextSlots);
                        }
                      }}
                      className="w-full px-3 py-2 rounded-xl bg-white border border-slate-300 text-xs font-semibold"
                    >
                      {PROGRAM_RAMADHAN_TARGET_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>

                    {isCustom && (
                      <input
                        type="text"
                        value={slot.targetHref}
                        onChange={(e) => {
                          const next = [...programSlots];
                          next[idx] = { ...next[idx], targetHref: e.target.value };
                          setProgramSlots(next);
                        }}
                        placeholder="Contoh: /syiar/takjil-ramadhan atau https://..."
                        className="mt-2 w-full px-3 py-2 rounded-xl bg-white border border-amber-400 text-xs font-mono"
                      />
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </form>

        {/* Bar Aksi CRUD Jadwal & Status */}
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
          className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4"
          onClick={closeHariModal}
          role="dialog"
          aria-modal="true"
          aria-labelledby="admin-hari-modal-title"
        >
          <div
            className="bg-white rounded-3xl max-w-lg w-full max-h-[92dvh] flex flex-col overflow-hidden shadow-2xl border border-slate-100"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="shrink-0 flex items-start justify-between gap-3 px-4 py-3.5 sm:px-6 sm:py-4 border-b border-slate-100 bg-white">
              <div className="min-w-0">
                <h3 id="admin-hari-modal-title" className="text-base sm:text-lg font-extrabold text-[#0b1c30] leading-snug">
                  {isCreatingNew
                    ? "Tambah / Atur Jadwal Imsakiyah Hari Ramadhan"
                    : `Edit Jadwal Imsakiyah — Hari ke-${formHari.hari}`}
                </h3>
                {hasUnsavedHariForm && (
                  <span className="mt-1 inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-900 border border-amber-300 text-[11px] font-bold">
                    <span className="h-1.5 w-1.5 rounded-full bg-amber-500" aria-hidden="true" />
                    Perubahan belum disimpan
                  </span>
                )}
              </div>
              <button
                type="button"
                disabled={savingDay}
                onClick={closeHariModal}
                aria-label="Tutup modal form hari"
                className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-xs font-bold text-slate-600 shrink-0 disabled:opacity-50"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleSaveHari} className="flex flex-col flex-1 min-h-0">
              <div className="flex-1 overflow-y-auto overscroll-contain px-4 py-4 sm:px-6 space-y-4">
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
                        const nextForm = existing ? { ...existing } : createEmptyHariForm(h);
                        setFormHari(nextForm);
                        setInitialFormHari({ ...nextForm });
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

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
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

                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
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
              </div>

              <div className="shrink-0 flex flex-wrap items-center justify-between gap-2 px-4 py-3.5 sm:px-6 sm:py-4 border-t border-slate-100 bg-slate-50/80">
                <span className="text-[11px] font-semibold text-slate-500">
                  {hasUnsavedHariForm ? "Perubahan siap disimpan" : "Belum ada perubahan"}
                </span>
                <div className="flex items-center gap-2 ml-auto">
                  <button
                    type="button"
                    disabled={savingDay}
                    onClick={closeHariModal}
                    className="px-4 py-2 rounded-xl bg-slate-200/80 hover:bg-slate-200 text-xs font-semibold text-slate-700 disabled:opacity-50"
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
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Konfirmasi Reset / Isi Massal 30 Hari */}
      {showBulkConfirmModal && (
        <div
          className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4"
          onClick={() => {
            if (!savingBulk) setShowBulkConfirmModal(false);
          }}
          role="dialog"
          aria-modal="true"
          aria-labelledby="bulk-confirm-title"
        >
          <div
            className="bg-white rounded-3xl max-w-md w-full p-5 sm:p-6 shadow-2xl border border-rose-100 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="space-y-1.5">
              <span className="inline-block text-[10px] font-extrabold uppercase tracking-wider text-rose-700 bg-rose-50 border border-rose-200 px-2.5 py-0.5 rounded-full">
                Konfirmasi Aksi Massal
              </span>
              <h3 id="bulk-confirm-title" className="text-base sm:text-lg font-extrabold text-[#0b1c30]">
                Isi / Reset 30 Hari ke Template Bawaan?
              </h3>
              <p className="text-xs text-slate-600 leading-relaxed">
                Seluruh jadwal Imsakiyah H-1 sampai H-30 di Google Sheets akan ditimpa dengan data template bawaan Sidoarjo. Perubahan manual per hari yang sudah ada sebelumnya akan terganti.
              </p>
            </div>

            <div className="flex flex-wrap justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                disabled={savingBulk}
                onClick={() => setShowBulkConfirmModal(false)}
                className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold transition disabled:opacity-50"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={savingBulk}
                onClick={confirmSeedPreset30Hari}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-extrabold transition disabled:opacity-50"
              >
                {savingBulk ? "Menyimpan 30 Hari..." : "Ya, Isi / Reset 30 Hari"}
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
