"use client";

import { useState, useMemo } from "react";
import {
  ZAKAT_DEFAULTS,
  PeriodePenghasilan,
  SatuanFitrah,
  hitungZakatPenghasilan,
  hitungZakatSimpanan,
  hitungZakatFitrah,
} from "@/lib/zakat";

type KalkulatorTab = "penghasilan" | "simpanan" | "fitrah";

function formatRupiah(val: number): string {
  return `Rp ${Math.round(val || 0).toLocaleString("id-ID")}`;
}

export default function ZakatCalculatorSection() {
  const [activeTab, setActiveTab] = useState<KalkulatorTab>("penghasilan");
  const [copied, setCopied] = useState<boolean>(false);

  // Acuan dinamis (dapat diubah pengguna sesuai harga pasar/SK setempat)
  const [hargaEmas, setHargaEmas] = useState<number>(
    ZAKAT_DEFAULTS.DEFAULT_HARGA_EMAS_PER_GRAM
  );

  // State Modul 1A: Zakat Penghasilan / Profesi
  const [periode, setPeriode] = useState<PeriodePenghasilan>("bulanan");
  const [penghasilanUtama, setPenghasilanUtama] = useState<number>(0);
  const [pendapatanLain, setPendapatanLain] = useState<number>(0);
  const [pengurangKewajiban, setPengurangKewajiban] = useState<number>(0);

  // State Modul 1B: Zakat Maal / Harta Simpanan
  const [saldoTabungan, setSaldoTabungan] = useState<number>(0);
  const [nilaiEmasDanAset, setNilaiEmasDanAset] = useState<number>(0);
  const [utangJatuhTempo, setUtangJatuhTempo] = useState<number>(0);
  const [memenuhiHaul, setMemenuhiHaul] = useState<boolean>(true);

  // State Modul 2: Zakat Fitrah
  const [jumlahJiwa, setJumlahJiwa] = useState<number>(1);
  const [satuanFitrah, setSatuanFitrah] = useState<SatuanFitrah>("kg");
  const [hargaBerasKg, setHargaBerasKg] = useState<number>(
    ZAKAT_DEFAULTS.DEFAULT_HARGA_BERAS_PER_KG
  );
  const [hargaBerasLiter, setHargaBerasLiter] = useState<number>(
    ZAKAT_DEFAULTS.DEFAULT_HARGA_BERAS_PER_LITER
  );

  const hasilPenghasilan = useMemo(
    () =>
      hitungZakatPenghasilan({
        periode,
        penghasilanUtama,
        pendapatanLain,
        pengurangKewajiban,
        hargaEmasPerGram: hargaEmas,
      }),
    [periode, penghasilanUtama, pendapatanLain, pengurangKewajiban, hargaEmas]
  );

  const hasilSimpanan = useMemo(
    () =>
      hitungZakatSimpanan({
        saldoTabungan,
        nilaiEmasDanAset,
        utangJatuhTempo,
        hargaEmasPerGram: hargaEmas,
        memenuhiHaul,
      }),
    [saldoTabungan, nilaiEmasDanAset, utangJatuhTempo, hargaEmas, memenuhiHaul]
  );

  const hasilFitrah = useMemo(
    () =>
      hitungZakatFitrah({
        jumlahJiwa,
        satuan: satuanFitrah,
        hargaPerSatuan: satuanFitrah === "kg" ? hargaBerasKg : hargaBerasLiter,
      }),
    [jumlahJiwa, satuanFitrah, hargaBerasKg, hargaBerasLiter]
  );

  const handleSalinRingkasan = async () => {
    let text = "";
    if (activeTab === "penghasilan") {
      text = [
        `*Simulasi Zakat Penghasilan (${periode === "bulanan" ? "Bulanan" : "Tahunan"})*`,
        `Penghasilan Bersih: ${formatRupiah(hasilPenghasilan.penghasilanBersih)}`,
        `Nishab (${periode === "bulanan" ? "85 gr emas / 12" : "85 gr emas"}): ${formatRupiah(hasilPenghasilan.nishabBerlaku)}`,
        `Status: ${hasilPenghasilan.wajibZakat ? "Wajib Zakat (2,5%)" : "Belum Mencapai Nishab"}`,
        `Kewajiban Zakat: ${formatRupiah(hasilPenghasilan.nominalZakat)}`,
      ].join("\n");
    } else if (activeTab === "simpanan") {
      text = [
        `*Simulasi Zakat Maal (Tabungan / Emas)*`,
        `Harta Bersih: ${formatRupiah(hasilSimpanan.hartaBersih)}`,
        `Nishab (85 gr emas): ${formatRupiah(hasilSimpanan.nishabTahunan)}`,
        `Status: ${hasilSimpanan.wajibZakat ? "Wajib Zakat (2,5%)" : "Belum Wajib Zakat"}`,
        `Kewajiban Zakat: ${formatRupiah(hasilSimpanan.nominalZakat)}`,
      ].join("\n");
    } else {
      text = [
        `*Simulasi Zakat Fitrah*`,
        `Jumlah Jiwa: ${hasilFitrah.jumlahJiwa} jiwa`,
        `Takaran Beras: ${hasilFitrah.totalBeras.toLocaleString("id-ID")} ${hasilFitrah.satuan}`,
        `Estimasi Nominal Uang: ${formatRupiah(hasilFitrah.nominalUang)}`,
      ].join("\n");
    }

    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Abaikan jika browser membatasi clipboard
    }
  };

  const scrollToQris = () => {
    const el = document.getElementById("qris");
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "center" });
    }
  };

  return (
    <section
      id="kalkulator-zakat"
      className="bg-white p-6 md:p-8 rounded-3xl shadow-sm border border-slate-200 space-y-6"
    >
      {/* Header Section */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-slate-100 pb-5">
        <div className="space-y-1">
          <span className="inline-block text-[10px] font-bold uppercase tracking-wider text-[#047857] bg-emerald-50 px-2.5 py-0.5 rounded-full border border-emerald-200">
            Layanan Mandiri Jamaah • Pedoman BAZNAS &amp; MUI
          </span>
          <h3 className="text-lg md:text-xl font-extrabold text-[#0b1c30]">
            Kalkulator Zakat Maal &amp; Zakat Fitrah
          </h3>
          <p className="text-xs text-slate-500 max-w-2xl">
            Hitung estimasi kewajiban zakat secara mandiri langsung di perangkat Anda tanpa menyimpan
            data pribadi ke server.
          </p>
        </div>

        {/* Segmented Tabs */}
        <div className="inline-flex flex-wrap gap-1.5 bg-slate-100/90 p-1.5 rounded-2xl border border-slate-200/80 self-start">
          {(
            [
              { id: "penghasilan", label: "Zakat Penghasilan" },
              { id: "simpanan", label: "Zakat Tabungan / Emas" },
              { id: "fitrah", label: "Zakat Fitrah" },
            ] as { id: KalkulatorTab; label: string }[]
          ).map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`px-3.5 py-2 rounded-xl text-xs font-bold transition ${
                  active
                    ? "bg-[#047857] text-white shadow-sm"
                    : "text-slate-600 hover:text-slate-900 hover:bg-white/60"
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Body Grid: Form Kiri & Panel Hasil Kanan */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Kolom Input (7 Kolom) */}
        <div className="lg:col-span-7 space-y-4">
          {activeTab === "penghasilan" && (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2 bg-slate-50 p-3 rounded-2xl border border-slate-200/80">
                <span className="text-xs font-bold text-slate-700">Periode Perhitungan:</span>
                <div className="inline-flex gap-1 bg-white p-1 rounded-xl border border-slate-200">
                  {(["bulanan", "tahunan"] as PeriodePenghasilan[]).map((p) => (
                    <button
                      key={p}
                      type="button"
                      onClick={() => setPeriode(p)}
                      className={`px-3 py-1 rounded-lg text-xs font-bold capitalize transition ${
                        periode === p
                          ? "bg-emerald-600 text-white"
                          : "text-slate-600 hover:bg-slate-50"
                      }`}
                    >
                      {p}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div className="space-y-1">
                  <label className="block text-xs font-bold text-slate-700">
                    Gaji / Penghasilan Utama ({periode === "bulanan" ? "per Bulan" : "per Tahun"})
                  </label>
                  <input
                    type="number"
                    min={0}
                    inputMode="numeric"
                    value={penghasilanUtama || ""}
                    onChange={(e) => setPenghasilanUtama(Number(e.target.value) || 0)}
                    placeholder="Contoh: 10000000"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-sm font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-600"
                  />
                </div>

                <div className="space-y-1">
                  <label className="block text-xs font-bold text-slate-700">
                    Bonus / Pendapatan Lainnya (Rp)
                  </label>
                  <input
                    type="number"
                    min={0}
                    inputMode="numeric"
                    value={pendapatanLain || ""}
                    onChange={(e) => setPendapatanLain(Number(e.target.value) || 0)}
                    placeholder="Opsional, misal: 2000000"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-sm font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-600"
                  />
                </div>

                <div className="space-y-1">
                  <label className="block text-xs font-bold text-slate-700">
                    Kebutuhan Pokok / Utang Jatuh Tempo (Rp)
                  </label>
                  <input
                    type="number"
                    min={0}
                    inputMode="numeric"
                    value={pengurangKewajiban || ""}
                    onChange={(e) => setPengurangKewajiban(Number(e.target.value) || 0)}
                    placeholder="Opsional (0 jika hitung bruto)"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-sm font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-600"
                  />
                </div>

                <div className="space-y-1">
                  <label className="block text-xs font-bold text-slate-700">
                    Acuan Harga Emas Murni / gram (Rp)
                  </label>
                  <input
                    type="number"
                    min={0}
                    inputMode="numeric"
                    value={hargaEmas || ""}
                    onChange={(e) => setHargaEmas(Number(e.target.value) || 0)}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-sm font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-600"
                  />
                </div>
              </div>
            </>
          )}

          {activeTab === "simpanan" && (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div className="space-y-1">
                  <label className="block text-xs font-bold text-slate-700">
                    Saldo Tabungan / Giro / Deposito (Rp)
                  </label>
                  <input
                    type="number"
                    min={0}
                    inputMode="numeric"
                    value={saldoTabungan || ""}
                    onChange={(e) => setSaldoTabungan(Number(e.target.value) || 0)}
                    placeholder="Contoh: 100000000"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-sm font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-600"
                  />
                </div>

                <div className="space-y-1">
                  <label className="block text-xs font-bold text-slate-700">
                    Nilai Emas / Perak / Aset Simpanan (Rp)
                  </label>
                  <input
                    type="number"
                    min={0}
                    inputMode="numeric"
                    value={nilaiEmasDanAset || ""}
                    onChange={(e) => setNilaiEmasDanAset(Number(e.target.value) || 0)}
                    placeholder="Di luar perhiasan wajar"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-sm font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-600"
                  />
                </div>

                <div className="space-y-1">
                  <label className="block text-xs font-bold text-slate-700">
                    Utang Jatuh Tempo Mendesak (Rp)
                  </label>
                  <input
                    type="number"
                    min={0}
                    inputMode="numeric"
                    value={utangJatuhTempo || ""}
                    onChange={(e) => setUtangJatuhTempo(Number(e.target.value) || 0)}
                    placeholder="Opsional"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-sm font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-600"
                  />
                </div>

                <div className="space-y-1">
                  <label className="block text-xs font-bold text-slate-700">
                    Acuan Harga Emas Murni / gram (Rp)
                  </label>
                  <input
                    type="number"
                    min={0}
                    inputMode="numeric"
                    value={hargaEmas || ""}
                    onChange={(e) => setHargaEmas(Number(e.target.value) || 0)}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-sm font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-600"
                  />
                </div>
              </div>

              <label className="flex items-center gap-2.5 p-3 rounded-2xl bg-slate-50 border border-slate-200/80 cursor-pointer">
                <input
                  type="checkbox"
                  checked={memenuhiHaul}
                  onChange={(e) => setMemenuhiHaul(e.target.checked)}
                  className="w-4 h-4 accent-[#047857] rounded"
                />
                <span className="text-xs font-semibold text-slate-700">
                  Harta simpanan ini sudah tersimpan genap 1 tahun Hijriah/Masehi (memenuhi syarat{" "}
                  <strong>Haul</strong>)
                </span>
              </label>
            </>
          )}

          {activeTab === "fitrah" && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
              <div className="space-y-1">
                <label className="block text-xs font-bold text-slate-700">
                  Jumlah Jiwa (Tanggungan)
                </label>
                <input
                  type="number"
                  min={1}
                  step={1}
                  inputMode="numeric"
                  value={jumlahJiwa}
                  onChange={(e) =>
                    setJumlahJiwa(Math.max(1, Math.floor(Number(e.target.value) || 1)))
                  }
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-sm font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-600"
                />
              </div>

              <div className="space-y-1">
                <label className="block text-xs font-bold text-slate-700">
                  Satuan Takaran Beras
                </label>
                <select
                  value={satuanFitrah}
                  onChange={(e) => setSatuanFitrah(e.target.value as SatuanFitrah)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-sm font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-600"
                >
                  <option value="kg">Kilogram (2,5 kg / jiwa)</option>
                  <option value="liter">Liter (3,5 liter / jiwa)</option>
                </select>
              </div>

              <div className="space-y-1">
                <label className="block text-xs font-bold text-slate-700">
                  Harga Beras per {satuanFitrah === "kg" ? "Kg" : "Liter"} (Rp)
                </label>
                <input
                  type="number"
                  min={0}
                  inputMode="numeric"
                  value={satuanFitrah === "kg" ? hargaBerasKg || "" : hargaBerasLiter || ""}
                  onChange={(e) => {
                    const val = Number(e.target.value) || 0;
                    if (satuanFitrah === "kg") setHargaBerasKg(val);
                    else setHargaBerasLiter(val);
                  }}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-sm font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-600"
                />
              </div>
            </div>
          )}

          {/* Catatan Dasar Ketentuan */}
          <div className="rounded-2xl bg-slate-50 border border-slate-200/80 p-3.5 text-[11px] leading-relaxed text-slate-600">
            <strong className="text-slate-800">Dasar Perhitungan:</strong> Mengacu ketentuan umum{" "}
            <strong>BAZNAS &amp; MUI</strong> (kadar zakat maal/penghasilan <strong>2,5%</strong>{" "}
            dengan nishab setara <strong>85 gram emas murni</strong>; zakat fitrah{" "}
            <strong>2,5 kg</strong> atau <strong>3,5 liter</strong> beras per jiwa). Sesuaikan nilai
            harga emas/beras di atas mengikuti harga pasar atau ketetapan SK setempat.
          </div>
        </div>

        {/* Kolom Hasil (5 Kolom) */}
        <div className="lg:col-span-5 rounded-3xl bg-gradient-to-br from-[#ecfdf5] via-[#d1fae5]/70 to-[#f0fdf4] border border-emerald-200 p-5 md:p-6 space-y-4">
          {activeTab === "penghasilan" && (
            <>
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-bold uppercase tracking-wider text-[#065f46]">
                  Hasil Zakat Penghasilan
                </span>
                <span
                  className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                    hasilPenghasilan.wajibZakat
                      ? "bg-[#047857] text-white"
                      : "bg-white text-slate-600 border border-slate-200"
                  }`}
                >
                  {hasilPenghasilan.wajibZakat ? "Wajib Zakat" : "Belum Mencapai Nishab"}
                </span>
              </div>

              <div>
                <span className="text-xs font-medium text-[#065f46]">
                  Kewajiban Zakat (2,5%)
                </span>
                <div className="text-2xl md:text-3xl font-black text-[#022c22] tabular-nums mt-0.5">
                  {formatRupiah(hasilPenghasilan.nominalZakat)}
                </div>
              </div>

              <div className="space-y-1.5 pt-3 border-t border-emerald-200/80 text-xs">
                <div className="flex justify-between text-slate-700">
                  <span>Penghasilan Terhitung:</span>
                  <strong className="tabular-nums">
                    {formatRupiah(hasilPenghasilan.penghasilanBersih)}
                  </strong>
                </div>
                <div className="flex justify-between text-slate-700">
                  <span>
                    Nishab ({periode === "bulanan" ? "85 gr emas / 12" : "85 gr emas"}):
                  </span>
                  <strong className="tabular-nums">
                    {formatRupiah(hasilPenghasilan.nishabBerlaku)}
                  </strong>
                </div>
              </div>
            </>
          )}

          {activeTab === "simpanan" && (
            <>
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-bold uppercase tracking-wider text-[#065f46]">
                  Hasil Zakat Tabungan / Emas
                </span>
                <span
                  className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                    hasilSimpanan.wajibZakat
                      ? "bg-[#047857] text-white"
                      : "bg-white text-slate-600 border border-slate-200"
                  }`}
                >
                  {hasilSimpanan.wajibZakat ? "Wajib Zakat" : "Belum Wajib Zakat"}
                </span>
              </div>

              <div>
                <span className="text-xs font-medium text-[#065f46]">
                  Kewajiban Zakat Maal (2,5%)
                </span>
                <div className="text-2xl md:text-3xl font-black text-[#022c22] tabular-nums mt-0.5">
                  {formatRupiah(hasilSimpanan.nominalZakat)}
                </div>
              </div>

              <div className="space-y-1.5 pt-3 border-t border-emerald-200/80 text-xs">
                <div className="flex justify-between text-slate-700">
                  <span>Harta Bersih Wajib Zakat:</span>
                  <strong className="tabular-nums">
                    {formatRupiah(hasilSimpanan.hartaBersih)}
                  </strong>
                </div>
                <div className="flex justify-between text-slate-700">
                  <span>Nishab Tahunan (85 gr emas):</span>
                  <strong className="tabular-nums">
                    {formatRupiah(hasilSimpanan.nishabTahunan)}
                  </strong>
                </div>
                {hasilSimpanan.alasanBelumWajib && (
                  <p className="text-[11px] text-amber-800 bg-amber-50/90 border border-amber-200 rounded-xl p-2 mt-2">
                    {hasilSimpanan.alasanBelumWajib}
                  </p>
                )}
              </div>
            </>
          )}

          {activeTab === "fitrah" && (
            <>
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-bold uppercase tracking-wider text-[#065f46]">
                  Hasil Zakat Fitrah
                </span>
                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-[#047857] text-white">
                  {hasilFitrah.jumlahJiwa} Jiwa
                </span>
              </div>

              <div>
                <span className="text-xs font-medium text-[#065f46]">
                  Estimasi Nominal Uang
                </span>
                <div className="text-2xl md:text-3xl font-black text-[#022c22] tabular-nums mt-0.5">
                  {formatRupiah(hasilFitrah.nominalUang)}
                </div>
              </div>

              <div className="space-y-1.5 pt-3 border-t border-emerald-200/80 text-xs">
                <div className="flex justify-between text-slate-700">
                  <span>Takaran Beras ({hasilFitrah.takaranPerJiwa} {hasilFitrah.satuan}/jiwa):</span>
                  <strong className="tabular-nums">
                    {hasilFitrah.totalBeras.toLocaleString("id-ID")} {hasilFitrah.satuan}
                  </strong>
                </div>
                <div className="flex justify-between text-slate-700">
                  <span>Harga Acuan Beras:</span>
                  <strong className="tabular-nums">
                    {formatRupiah(
                      satuanFitrah === "kg" ? hargaBerasKg : hargaBerasLiter
                    )}{" "}
                    / {satuanFitrah}
                  </strong>
                </div>
              </div>
            </>
          )}

          {/* Tombol Aksi */}
          <div className="pt-2 flex flex-col sm:flex-row gap-2">
            <button
              type="button"
              onClick={handleSalinRingkasan}
              className="flex-1 px-3.5 py-2.5 rounded-xl bg-white hover:bg-slate-50 text-[#047857] border border-emerald-200 text-xs font-bold transition shadow-xs"
            >
              {copied ? "✓ Hasil Tersalin" : "📋 Salin Rincian"}
            </button>
            <button
              type="button"
              onClick={scrollToQris}
              className="flex-1 px-3.5 py-2.5 rounded-xl bg-[#047857] hover:bg-emerald-800 text-white text-xs font-bold transition shadow-sm"
            >
              💳 Tunaikan via QRIS
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
