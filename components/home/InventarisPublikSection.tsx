"use client";

import { useMemo, useState } from "react";

export interface InventarisPublicRecord {
  id_barang?: string;
  nama_barang?: string;
  jumlah?: number | string;
  kondisi?: string;
  lokasi?: string;
  [key: string]: any;
}

type CardKondisiFilter = "semua" | "layak" | "perhatian";

function normalizeKondisiKind(
  kondisi?: string
): "baik" | "kurang_baik" | "perbaikan" | "rusak" | "lainnya" {
  const val = String(kondisi || "Baik").trim().toLowerCase();
  if (val === "baik") return "baik";
  if (val === "kurang baik") return "kurang_baik";
  if (val === "perbaikan" || val.includes("perbaikan")) return "perbaikan";
  if (val === "rusak" || val.includes("rusak")) return "rusak";
  return "lainnya";
}

function getPublicKondisiBadgeClass(kondisi?: string): string {
  const kind = normalizeKondisiKind(kondisi);
  if (kind === "baik") {
    return "bg-emerald-100 text-emerald-700 border border-emerald-200";
  }
  if (kind === "kurang_baik") {
    return "bg-blue-100 text-blue-700 border border-blue-200";
  }
  if (kind === "perbaikan") {
    return "bg-orange-100 text-orange-700 border border-orange-200";
  }
  if (kind === "rusak") {
    return "bg-rose-100 text-rose-700 border border-rose-200";
  }
  return "bg-slate-100 text-slate-700 border border-slate-200";
}

export default function InventarisPublikSection({
  items,
  loading = false,
}: {
  items: InventarisPublicRecord[];
  loading?: boolean;
}) {
  const [selectedLokasi, setSelectedLokasi] = useState<string>("semua");
  const [cardFilter, setCardFilter] = useState<CardKondisiFilter>("semua");
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [hideMascot, setHideMascot] = useState<boolean>(false);

  const normalizedItems = useMemo(() => {
    return (Array.isArray(items) ? items : [])
      .filter((row) => String(row?.nama_barang || "").trim() !== "")
      .map((row) => {
        const rawJumlah = Number(row.jumlah ?? 0);
        const jumlah = Number.isFinite(rawJumlah) ? Math.max(0, Math.round(rawJumlah)) : 0;
        const kondisi = String(row.kondisi || "Baik").trim();
        return {
          id: String(row.id_barang || "-").trim(),
          nama: String(row.nama_barang || "-").trim(),
          jumlah,
          kondisi,
          kind: normalizeKondisiKind(kondisi),
          lokasi: String(row.lokasi || "Ruang Utama Masjid").trim(),
        };
      });
  }, [items]);

  const lokasiOptions = useMemo(() => {
    return Array.from(new Set(normalizedItems.map((i) => i.lokasi))).sort((a, b) =>
      a.localeCompare(b, "id")
    );
  }, [normalizedItems]);

  const stats = useMemo(() => {
    let totalUnit = 0;
    let unitBaik = 0;
    let unitKurangBaik = 0;
    let unitPerbaikan = 0;
    let unitRusak = 0;

    normalizedItems.forEach((item) => {
      totalUnit += item.jumlah;
      if (item.kind === "baik") {
        unitBaik += item.jumlah;
      } else if (item.kind === "kurang_baik") {
        unitKurangBaik += item.jumlah;
      } else if (item.kind === "perbaikan") {
        unitPerbaikan += item.jumlah;
      } else if (item.kind === "rusak") {
        unitRusak += item.jumlah;
      }
    });

    return {
      totalJenis: normalizedItems.length,
      totalUnit,
      unitBaik,
      unitKurangBaik,
      unitLayak: unitBaik + unitKurangBaik,
      unitPerbaikan,
      unitRusak,
      unitPerhatian: unitPerbaikan + unitRusak,
    };
  }, [normalizedItems]);

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return normalizedItems.filter((item) => {
      if (selectedLokasi !== "semua" && item.lokasi !== selectedLokasi) return false;

      if (cardFilter === "layak" && item.kind !== "baik" && item.kind !== "kurang_baik") {
        return false;
      }
      if (cardFilter === "perhatian" && item.kind !== "perbaikan" && item.kind !== "rusak") {
        return false;
      }

      if (
        q &&
        !item.nama.toLowerCase().includes(q) &&
        !item.id.toLowerCase().includes(q) &&
        !item.lokasi.toLowerCase().includes(q) &&
        !item.kondisi.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [normalizedItems, selectedLokasi, cardFilter, searchQuery]);

  const handleShowAllInventory = () => {
    setCardFilter("semua");
    setSelectedLokasi("semua");
    setSearchQuery("");
  };

  const toggleCardFilter = (target: Exclude<CardKondisiFilter, "semua">) => {
    setCardFilter((prev) => (prev === target ? "semua" : target));
  };

  return (
    <div id="inventaris-masjid" className="scroll-mt-24 relative pt-8 md:pt-10">
      <section className="relative overflow-visible bg-gradient-to-br from-[#e0f2fe] via-[#eff6ff] to-[#bae6fd]/80 p-6 md:p-8 rounded-3xl shadow-[0_16px_38px_-10px_rgba(3,105,161,0.18)] border border-sky-200/90 space-y-5">
        {/* Dekorasi Cahaya Halus */}
        <div className="pointer-events-none overflow-hidden rounded-3xl absolute inset-0">
          <div className="pointer-events-none absolute -right-14 -top-14 w-56 h-56 rounded-full bg-sky-400/20 blur-3xl" />
          <div className="pointer-events-none absolute -left-12 -bottom-16 w-52 h-52 rounded-full bg-teal-400/20 blur-3xl" />
        </div>

        {/* Header: Maskot di Sisi Kiri Menyembul ke Atas, Judul Bergeser ke Kanan */}
        <div className="relative z-10 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex flex-col sm:flex-row items-center sm:items-end gap-3 sm:gap-5 min-w-0">
            {!hideMascot && (
              <div className="pointer-events-none select-none shrink-0 -mt-14 sm:-mt-16 md:-mt-20">
                <img
                  src="/inventaris-mbm.png"
                  alt="Ilustrasi Inventaris Masjid Baitul Mu'minin"
                  onError={() => setHideMascot(true)}
                  className="h-24 sm:h-28 md:h-32 w-auto object-contain drop-shadow-[0_12px_18px_rgba(3,105,161,0.28)]"
                />
              </div>
            )}

            <div className="text-center sm:text-left min-w-0">
              <span className="inline-block text-[10px] font-extrabold uppercase tracking-wider text-sky-50 bg-[#0369a1]/90 backdrop-blur-xs px-2.5 py-0.5 rounded-full border border-sky-300/40 shadow-[0_2px_8px_rgba(3,105,161,0.22)] mb-1.5">
                Transparansi Aset &amp; Sarana Umat
              </span>
              <h3 className="font-extrabold text-lg md:text-xl text-[#0c4a6e]">
                Laporan Inventaris &amp; Perlengkapan Masjid
              </h3>
              <p className="text-xs font-medium text-[#0c4a6e]/85">
                Daftar aset wakaf dan perlengkapan operasional masjid beserta kondisi dan lokasi penempatannya.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 self-center sm:self-start shrink-0">
            {cardFilter !== "semua" && (
              <button
                type="button"
                onClick={() => setCardFilter("semua")}
                className="text-xs font-bold text-sky-950 bg-white/95 hover:bg-white px-3 py-1.5 rounded-full border border-sky-200 shadow-2xs transition"
              >
                ✕ Reset Kartu
              </button>
            )}
            <span className="text-xs font-bold text-[#0369a1] bg-white/85 backdrop-blur-xs px-3.5 py-1.5 rounded-full border border-white shadow-[0_4px_12px_-2px_rgba(3,105,161,0.16)]">
              {filteredItems.length} Aset Ditampilkan
            </span>
          </div>
        </div>

        {/* Ringkasan KPI Inventaris dengan Filter Interaktif */}
        <div className="relative z-10 grid grid-cols-2 lg:grid-cols-4 gap-3.5">
          <button
            type="button"
            onClick={handleShowAllInventory}
            className={`group text-left rounded-2xl backdrop-blur-md p-4 transition-all duration-200 hover:-translate-y-0.5 ${
              cardFilter === "semua" && selectedLokasi === "semua" && !searchQuery.trim()
                ? "bg-white border-2 border-[#0369a1] ring-2 ring-sky-500/25 shadow-[0_14px_28px_-6px_rgba(3,105,161,0.28)]"
                : "bg-white/90 hover:bg-white border border-white shadow-[0_12px_26px_-6px_rgba(3,105,161,0.20),0_4px_10px_-3px_rgba(15,23,42,0.08)]"
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="block text-[11px] font-bold text-sky-900">Jenis Barang</span>
              <span className="w-2 h-2 rounded-full bg-sky-500 shrink-0" />
            </div>
            <strong className="block text-xl md:text-2xl font-black text-[#0c4a6e] mt-1">
              {loading && normalizedItems.length === 0 ? "..." : `${stats.totalJenis} Item`}
            </strong>
            <span className="block text-[10px] font-semibold text-sky-700/85 mt-0.5">
              Klik untuk tampilkan semua inventaris
            </span>
          </button>

          <button
            type="button"
            onClick={handleShowAllInventory}
            className={`group text-left rounded-2xl backdrop-blur-md p-4 transition-all duration-200 hover:-translate-y-0.5 ${
              cardFilter === "semua" && selectedLokasi === "semua" && !searchQuery.trim()
                ? "bg-white border-2 border-teal-600 ring-2 ring-teal-500/25 shadow-[0_14px_28px_-6px_rgba(15,118,110,0.28)]"
                : "bg-white/90 hover:bg-white border border-white shadow-[0_12px_26px_-6px_rgba(3,105,161,0.20),0_4px_10px_-3px_rgba(15,23,42,0.08)]"
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="block text-[11px] font-bold text-teal-900">Total Unit Fisik</span>
              <span className="w-2 h-2 rounded-full bg-teal-500 shrink-0" />
            </div>
            <strong className="block text-xl md:text-2xl font-black text-teal-950 mt-1">
              {loading && normalizedItems.length === 0 ? "..." : `${stats.totalUnit} Unit`}
            </strong>
            <span className="block text-[10px] font-semibold text-teal-700/85 mt-0.5">
              Klik untuk tampilkan semua inventaris
            </span>
          </button>

          <button
            type="button"
            onClick={() => toggleCardFilter("layak")}
            className={`group text-left rounded-2xl backdrop-blur-md p-4 transition-all duration-200 hover:-translate-y-0.5 ${
              cardFilter === "layak"
                ? "bg-white border-2 border-emerald-600 ring-2 ring-emerald-500/25 shadow-[0_14px_28px_-6px_rgba(4,120,87,0.28)]"
                : "bg-white/90 hover:bg-white border border-white shadow-[0_12px_26px_-6px_rgba(4,120,87,0.18),0_4px_10px_-3px_rgba(15,23,42,0.08)]"
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="block text-[11px] font-bold text-emerald-800">Kondisi Baik</span>
              <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0" />
            </div>
            <strong className="block text-xl md:text-2xl font-black text-emerald-900 mt-1">
              {loading && normalizedItems.length === 0 ? "..." : `${stats.unitBaik} Unit`}
            </strong>
            <span className="block text-[10px] font-semibold text-emerald-700/85 mt-0.5">
              {cardFilter === "layak"
                ? "Filter: Baik & Kurang Baik (klik batal)"
                : `Klik: Baik (${stats.unitBaik}) & Kurang Baik (${stats.unitKurangBaik})`}
            </span>
          </button>

          <button
            type="button"
            onClick={() => toggleCardFilter("perhatian")}
            className={`group text-left rounded-2xl backdrop-blur-md p-4 transition-all duration-200 hover:-translate-y-0.5 ${
              cardFilter === "perhatian"
                ? "bg-white border-2 border-orange-600 ring-2 ring-orange-500/25 shadow-[0_14px_28px_-6px_rgba(234,88,12,0.28)]"
                : "bg-white/90 hover:bg-white border border-white shadow-[0_12px_26px_-6px_rgba(234,88,12,0.18),0_4px_10px_-3px_rgba(15,23,42,0.08)]"
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="block text-[11px] font-bold text-orange-800">
                Perlu Perhatian
              </span>
              <span className="w-2 h-2 rounded-full bg-orange-500 shrink-0" />
            </div>
            <strong className="block text-xl md:text-2xl font-black text-orange-950 mt-1">
              {loading && normalizedItems.length === 0 ? "..." : `${stats.unitPerhatian} Unit`}
            </strong>
            <span className="block text-[10px] font-semibold text-orange-800/85 mt-0.5">
              {cardFilter === "perhatian"
                ? "Filter: Perbaikan & Rusak (klik batal)"
                : `Klik: Perbaikan (${stats.unitPerbaikan}) & Rusak (${stats.unitRusak})`}
            </span>
          </button>
        </div>

        {/* Banner Ajakan Infak / Bantuan Saat Filter Perlu Perhatian Aktif */}
        {cardFilter === "perhatian" && filteredItems.length > 0 && (
          <div className="relative z-10 rounded-2xl bg-orange-50/95 border border-orange-200 px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs text-orange-950 shadow-2xs">
            <p className="font-medium leading-relaxed">
              Menampilkan aset berstatus <strong>Perbaikan</strong> atau <strong>Rusak</strong>. Jamaah yang ingin membantu perbaikan sarana masjid dapat menyalurkan infak/donasi.
            </p>
            <a
              href="#qris"
              className="self-start sm:self-auto shrink-0 px-3.5 py-1.5 rounded-xl bg-orange-600 hover:bg-orange-700 text-white font-bold transition shadow-2xs"
            >
              Salurkan Infak →
            </a>
          </div>
        )}

        {/* Filter Lokasi & Pencarian */}
        <div className="relative z-10 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pt-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setSelectedLokasi("semua")}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition border ${
                selectedLokasi === "semua"
                  ? "bg-[#0369a1] text-white border-[#0369a1] shadow-[0_6px_14px_-3px_rgba(3,105,161,0.4)]"
                  : "bg-white/80 text-sky-950 border-white/90 hover:bg-white shadow-2xs"
              }`}
            >
              Semua Lokasi
            </button>
            {lokasiOptions.map((lok) => {
              const active = selectedLokasi === lok;
              return (
                <button
                  key={lok}
                  type="button"
                  onClick={() => setSelectedLokasi(active ? "semua" : lok)}
                  className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition border ${
                    active
                      ? "bg-[#0369a1] text-white border-[#0369a1] shadow-[0_6px_14px_-3px_rgba(3,105,161,0.4)]"
                      : "bg-white/80 text-sky-950 border-white/90 hover:bg-white shadow-2xs"
                  }`}
                >
                  {lok}
                </button>
              );
            })}
          </div>

          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Cari nama barang / kode / kondisi..."
            className="w-full sm:w-64 px-3.5 py-2 rounded-xl bg-white/90 border border-white text-xs text-slate-800 placeholder:text-slate-400 shadow-2xs focus:outline-none focus:ring-2 focus:ring-sky-500/40"
          />
        </div>

        {/* Tabel Laporan Inventaris dengan Scroll Vertikal (~10 Baris Terlihat) */}
        <div className="relative z-10 max-h-[460px] overflow-y-auto overflow-x-auto rounded-2xl bg-white/95 backdrop-blur-md border border-white shadow-[0_10px_28px_-8px_rgba(3,105,161,0.16)]">
          <table className="w-full text-left text-xs text-slate-600">
            <thead className="sticky top-0 z-10 bg-sky-50 text-[#0c4a6e] uppercase font-bold border-b border-sky-100">
              <tr>
                <th className="p-3.5 whitespace-nowrap">Kode Aset</th>
                <th className="p-3.5">Nama Barang / Perlengkapan</th>
                <th className="p-3.5 whitespace-nowrap">Lokasi</th>
                <th className="p-3.5 text-center whitespace-nowrap">Jumlah</th>
                <th className="p-3.5 text-center whitespace-nowrap">Kondisi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading && normalizedItems.length === 0 ? (
                <tr>
                  <td colSpan={5} className="p-8 text-center text-slate-400">
                    Memuat data inventaris masjid...
                  </td>
                </tr>
              ) : filteredItems.length > 0 ? (
                filteredItems.map((item, idx) => {
                  const needsAction = item.kind === "perbaikan" || item.kind === "rusak";
                  return (
                    <tr
                      key={`${item.id}-${idx}`}
                      className={`transition ${
                        needsAction ? "bg-orange-50/30 hover:bg-orange-50/60" : "hover:bg-sky-50/50"
                      }`}
                    >
                      <td className="p-3.5 whitespace-nowrap font-mono font-bold text-[#0369a1]">
                        {item.id}
                      </td>
                      <td className="p-3.5">
                        <div className="font-semibold text-slate-900">{item.nama}</div>
                        {needsAction && (
                          <span className="inline-block mt-0.5 text-[10px] font-semibold text-orange-800">
                            Sarana membutuhkan perhatian / bantuan perbaikan
                          </span>
                        )}
                      </td>
                      <td className="p-3.5 whitespace-nowrap text-slate-600">{item.lokasi}</td>
                      <td className="p-3.5 text-center font-bold text-slate-900 whitespace-nowrap">
                        {item.jumlah} Unit
                      </td>
                      <td className="p-3.5 text-center whitespace-nowrap">
                        <span
                          className={`px-2.5 py-1 rounded-full font-semibold text-[10px] ${getPublicKondisiBadgeClass(
                            item.kondisi
                          )}`}
                        >
                          {item.kondisi}
                        </span>
                      </td>
                    </tr>
                  );
                })
              ) : (
                <tr>
                  <td colSpan={5} className="p-8 text-center text-slate-400">
                    Belum ada data inventaris yang sesuai dengan filter ini.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {filteredItems.length > 10 && (
          <p className="relative z-10 text-center text-[11px] font-semibold text-[#0369a1]/85">
            Menampilkan {filteredItems.length} aset — gulir tabel ke atas atau bawah untuk melihat seluruh baris.
          </p>
        )}
      </section>
    </div>
  );
}
