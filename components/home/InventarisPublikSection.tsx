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

function getPublicKondisiBadgeClass(kondisi?: string): string {
  const val = String(kondisi || "Baik").trim().toLowerCase();
  if (val === "baik") {
    return "bg-emerald-100 text-emerald-700 border border-emerald-200";
  }
  if (val === "kurang baik") {
    return "bg-blue-100 text-blue-700 border border-blue-200";
  }
  if (val === "perbaikan" || val.includes("perbaikan")) {
    return "bg-orange-100 text-orange-700 border border-orange-200";
  }
  if (val === "rusak" || val.includes("rusak")) {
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
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [showAll, setShowAll] = useState<boolean>(false);

  const normalizedItems = useMemo(() => {
    return (Array.isArray(items) ? items : [])
      .filter((row) => String(row?.nama_barang || "").trim() !== "")
      .map((row) => {
        const rawJumlah = Number(row.jumlah ?? 0);
        const jumlah = Number.isFinite(rawJumlah) ? Math.max(0, Math.round(rawJumlah)) : 0;
        return {
          id: String(row.id_barang || "-").trim(),
          nama: String(row.nama_barang || "-").trim(),
          jumlah,
          kondisi: String(row.kondisi || "Baik").trim(),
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
      const k = item.kondisi.trim().toLowerCase();
      if (k === "baik") {
        unitBaik += item.jumlah;
      } else if (k === "kurang baik") {
        unitKurangBaik += item.jumlah;
      } else if (k === "perbaikan" || k.includes("perbaikan")) {
        unitPerbaikan += item.jumlah;
      } else if (k === "rusak" || k.includes("rusak")) {
        unitRusak += item.jumlah;
      }
    });

    return {
      totalJenis: normalizedItems.length,
      totalUnit,
      unitBaik,
      unitKurangBaik,
      unitPerbaikan,
      unitRusak,
      unitNonBaik: unitKurangBaik + unitPerbaikan + unitRusak,
    };
  }, [normalizedItems]);

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return normalizedItems.filter((item) => {
      if (selectedLokasi !== "semua" && item.lokasi !== selectedLokasi) return false;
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
  }, [normalizedItems, selectedLokasi, searchQuery]);

  const displayedItems = showAll ? filteredItems : filteredItems.slice(0, 12);

  return (
    <section
      id="inventaris-masjid"
      className="scroll-mt-24 bg-white p-6 md:p-8 rounded-3xl shadow-sm border border-slate-200 space-y-5"
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <span className="inline-block text-[10px] font-extrabold uppercase tracking-wider text-emerald-800 bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 rounded-full mb-1">
            Transparansi Aset &amp; Sarana Umat
          </span>
          <h3 className="font-extrabold text-lg md:text-xl text-[#0b1c30]">
            Laporan Inventaris &amp; Perlengkapan Masjid
          </h3>
          <p className="text-xs text-slate-500">
            Daftar aset wakaf dan perlengkapan operasional masjid beserta kondisi dan lokasi penempatannya.
          </p>
        </div>

        <span className="self-start sm:self-auto text-xs font-semibold text-[#047857] bg-emerald-50 px-3 py-1 rounded-full border border-emerald-100">
          {filteredItems.length} Aset Ditampilkan
        </span>
      </div>

      {/* Ringkasan KPI Inventaris */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-2xl bg-slate-50 border border-slate-200/90 p-3.5">
          <span className="block text-[11px] font-bold text-slate-500">Jenis Barang</span>
          <strong className="block text-xl font-black text-slate-900 mt-0.5">
            {loading && normalizedItems.length === 0 ? "..." : `${stats.totalJenis} Item`}
          </strong>
        </div>
        <div className="rounded-2xl bg-emerald-50/80 border border-emerald-200 p-3.5">
          <span className="block text-[11px] font-bold text-emerald-800">Total Unit Fisik</span>
          <strong className="block text-xl font-black text-emerald-950 mt-0.5">
            {loading && normalizedItems.length === 0 ? "..." : `${stats.totalUnit} Unit`}
          </strong>
        </div>
        <div className="rounded-2xl bg-emerald-50/60 border border-emerald-200 p-3.5">
          <span className="block text-[11px] font-bold text-emerald-700">Kondisi Baik</span>
          <strong className="block text-xl font-black text-emerald-800 mt-0.5">
            {loading && normalizedItems.length === 0 ? "..." : `${stats.unitBaik} Unit`}
          </strong>
        </div>
        <div className="rounded-2xl bg-orange-50/80 border border-orange-200 p-3.5">
          <span className="block text-[11px] font-bold text-orange-800">
            Kurang Baik / Perbaikan / Rusak
          </span>
          <strong className="block text-xl font-black text-orange-950 mt-0.5">
            {loading && normalizedItems.length === 0 ? "..." : `${stats.unitNonBaik} Unit`}
          </strong>
          <span className="block text-[10px] text-orange-800/80 mt-0.5">
            Biru: {stats.unitKurangBaik} • Orange: {stats.unitPerbaikan} • Merah: {stats.unitRusak}
          </span>
        </div>
      </div>

      {/* Filter Lokasi & Pencarian */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setSelectedLokasi("semua")}
            className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition border ${
              selectedLokasi === "semua"
                ? "bg-[#047857] text-white border-[#047857] shadow-xs"
                : "bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100"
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
                className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition border ${
                  active
                    ? "bg-[#047857] text-white border-[#047857] shadow-xs"
                    : "bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100"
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
          className="w-full sm:w-64 px-3.5 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs focus:outline-none focus:border-emerald-500"
        />
      </div>

      {/* Tabel Laporan Inventaris */}
      <div className="overflow-x-auto">
        <table className="w-full text-left text-xs text-slate-600">
          <thead className="bg-slate-50 text-slate-700 uppercase font-semibold border-b border-slate-200">
            <tr>
              <th className="p-3 whitespace-nowrap">Kode Aset</th>
              <th className="p-3">Nama Barang / Perlengkapan</th>
              <th className="p-3 whitespace-nowrap">Lokasi</th>
              <th className="p-3 text-center whitespace-nowrap">Jumlah</th>
              <th className="p-3 text-center whitespace-nowrap">Kondisi</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {loading && normalizedItems.length === 0 ? (
              <tr>
                <td colSpan={5} className="p-8 text-center text-slate-400">
                  Memuat data inventaris masjid...
                </td>
              </tr>
            ) : displayedItems.length > 0 ? (
              displayedItems.map((item, idx) => (
                <tr key={`${item.id}-${idx}`} className="hover:bg-slate-50 transition">
                  <td className="p-3 whitespace-nowrap font-mono font-semibold text-emerald-700">
                    {item.id}
                  </td>
                  <td className="p-3 font-semibold text-slate-900">{item.nama}</td>
                  <td className="p-3 whitespace-nowrap text-slate-600">{item.lokasi}</td>
                  <td className="p-3 text-center font-bold text-slate-900 whitespace-nowrap">
                    {item.jumlah} Unit
                  </td>
                  <td className="p-3 text-center whitespace-nowrap">
                    <span
                      className={`px-2.5 py-1 rounded-full font-semibold text-[10px] ${getPublicKondisiBadgeClass(
                        item.kondisi
                      )}`}
                    >
                      {item.kondisi}
                    </span>
                  </td>
                </tr>
              ))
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

      {filteredItems.length > 12 && (
        <div className="flex justify-center pt-1">
          <button
            type="button"
            onClick={() => setShowAll((prev) => !prev)}
            className="px-4 py-2 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 text-xs font-bold transition"
          >
            {showAll
              ? "Tampilkan Lebih Ringkas"
              : `Lihat Semua Inventaris (${filteredItems.length} Item)`}
          </button>
        </div>
      )}
    </section>
  );
}
