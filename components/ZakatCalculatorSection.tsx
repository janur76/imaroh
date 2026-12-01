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

const INPUT_CLASS =
  "w-full px-3.5 py-2.5 rounded-xl bg-white border border-emerald-200/90 text-sm font-semibold text-slate-900 shadow-[inset_0_1px_2px_rgba(6,78,59,0.08),0_3px_8px_-2px_rgba(6,78,59,0.08)] focus:outline-none focus:ring-2 focus:ring-amber-400/50 focus:border-emerald-600 transition";

function ZakatVisualEmblem() {
  return (
    <div className="relative flex items-center justify-center shrink-0">
      <div className="w-24 h-20 sm:w-28 sm:h-24 rounded-2xl bg-gradient-to-br from-amber-300/25 via-emerald-400/15 to-amber-500/20 border border-amber-300/40 backdrop-blur-xs p-2 shadow-[0_10px_24px_-6px_rgba(0,0,0,0.35)] flex items-center justify-center">
        <svg
          viewBox="0 0 120 96"
          className="w-full h-full overflow-visible"
          role="img"
          aria-label="Ilustrasi emas, dana zakat, dan tangan menyalurkan"
        >
          <defs>
            <linearGradient id="goldBarGrad" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#fde68a" />
              <stop offset="50%" stopColor="#f59e0b" />
              <stop offset="100%" stopColor="#b45309" />
            </linearGradient>
            <linearGradient id="cashGrad" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#a7f3d0" />
              <stop offset="100%" stopColor="#10b981" />
            </linearGradient>
            <linearGradient id="handGrad" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#fcd34d" />
              <stop offset="100%" stopColor="#f59e0b" />
            </linearGradient>
          </defs>

          {/* Lembaran Uang / Zakat */}
          <g transform="translate(10, 12) rotate(-10)">
            <rect
              x="0"
              y="0"
              width="38"
              height="22"
              rx="4"
              fill="url(#cashGrad)"
              stroke="#ecfdf5"
              strokeWidth="1.5"
            />
            <circle cx="19" cy="11" r="5" fill="#065f46" opacity="0.45" />
            <text
              x="19"
              y="13.5"
              textAnchor="middle"
              fontSize="7"
              fontWeight="800"
              fill="#ffffff"
            >
              Rp
            </text>
          </g>

          {/* Emas Batangan & Koin Emas */}
          <g transform="translate(56, 10)">
            <polygon
              points="6,20 34,20 40,34 0,34"
              fill="url(#goldBarGrad)"
              stroke="#fef3c7"
              strokeWidth="1.5"
            />
            <text
              x="20"
              y="30"
              textAnchor="middle"
              fontSize="6.5"
              fontWeight="900"
              fill="#451a03"
            >
              85g AU
            </text>
            <circle
              cx="44"
              cy="14"
              r="9"
              fill="url(#goldBarGrad)"
              stroke="#fef3c7"
              strokeWidth="1.5"
            />
            <text
              x="44"
              y="16.5"
              textAnchor="middle"
              fontSize="7"
              fontWeight="900"
              fill="#451a03"
            >
              ★
            </text>
          </g>

          {/* Tangan Menyalurkan / Memberi */}
          <g transform="translate(14, 52)">
            <path
              d="M4 22 C14 22, 22 18, 34 18 L66 18 C72 18, 76 22, 76 26 C76 30, 71 32, 65 32 L38 32 L24 38 L4 36 Z"
              fill="url(#handGrad)"
              stroke="#fef3c7"
              strokeWidth="1.5"
              strokeLinejoin="round"
            />
            <circle cx="52" cy="10" r="6.5" fill="url(#goldBarGrad)" stroke="#fef3c7" strokeWidth="1.2" />
          </g>
        </svg>
      </div>
    </div>
  );
}

export default function ZakatCalculatorSection() {
  const [activeTab, setActiveTab] = useState<KalkulatorTab>("penghasilan");
  const [copied, setCopied] = useState<boolean>(false);

  const [hargaEmas, setHargaEmas] = useState<number>(
    ZAKAT_DEFAULTS.DEFAULT_HARGA_EMAS_PER_GRAM
  );

  const [periode, setPeriode] = useState<PeriodePenghasilan>("bulanan");
  const [penghasilanUtama, setPenghasilanUtama] = useState<number>(0);
  const [pendapatanLain, setPendapatanLain] = useState<number>(0);
  const [pengurangKewajiban, setPengurangKewajiban] = useState<number>(0);

  const [saldoTabungan, setSaldoTabungan] = useState<number>(0);
  const [nilaiEmasDanAset, setNilaiEmasDanAset] = useState<number>(0);
  const [utangJatuhTempo, setUtangJatuhTempo] = useState<number>(0);
  const [memenuhiHaul, setMemenuhiHaul] = useState<boolean>(true);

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
      className="relative overflow-hidden bg-gradient-to-br from-[#ecfdf5] via-[#d1fae5]/85 to-[#fef3c7]/55 p-5 sm:p-6 md:p-8 rounded-3xl shadow-[0_22px_50px_-14px_rgba(6,78,59,0.28),0_6px_16px_-4px_rgba(180,83,9,0.12)] border-2 border-emerald-300/90 space-y-6"
    >
      {/* Aksen Cahaya Emas & Zamrud */}
      <div className="pointer-events-none absolute -right-16 -top-16 w-64 h-64 rounded-full bg-amber-300/25 blur-3xl" />
      <div className="pointer-events-none absolute -left-14 -bottom-16 w-60 h-60 rounded-full bg-emerald-400/25 blur-3xl" />

      {/* Banner Header Khusus Kalkulator Zakat */}
      <div className="relative z-10 rounded-2xl bg-gradient-to-r from-[#064e3b] via-[#047857] to-[#065f46] text-white p-5 md:p-6 shadow-[0_14px_30px_-8px_rgba(6,78,59,0.42)] border border-amber-300/35 overflow-hidden">
        <div
          className="pointer-events-none absolute inset-0 opacity-10"
          style={{
            backgroundImage:
              "radial-gradient(circle at 20% 20%, #fbbf24 1.5px, transparent 1.5px), radial-gradient(circle at 80% 70%, #fde68a 1.5px, transparent 1.5px)",
            backgroundSize: "24px 24px",
          }}
        />

        <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-start sm:items-center gap-3.5 sm:gap-4">
            <ZakatVisualEmblem />

            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="inline-flex items-center gap-1 text-[10px] font-extrabold uppercase tracking-wider text-amber-950 bg-gradient-to-r from-amber-200 via-amber-300 to-yellow-200 px-2.5 py-0.5 rounded-full shadow-xs">
                  🧮 Kalkulator Interaktif • 2,5% / Nishab 85gr Emas
                </span>
                <span className="inline-block text-[10px] font-bold uppercase tracking-wider text-emerald-100 bg-white/10 px-2.5 py-0.5 rounded-full border border-white/15">
                  Pedoman BAZNAS &amp; MUI
                </span>
              </div>

              <h3 className="text-lg sm:text-xl md:text-2xl font-black tracking-tight text-white">
                Kalkulator Zakat Maal &amp; Zakat Fitrah
              </h3>

              <p className="text-xs text-emerald-100/90 max-w-xl">
                Hitung estimasi zakat penghasilan, tabungan/emas, maupun zakat fitrah secara
                langsung di perangkat Anda—aman, cepat, dan tanpa simpan data ke server.
              </p>
            </div>
          </div>

          {/* Segmented Tabs dengan Karakter Kontras */}
          <div className="inline-flex flex-wrap gap-1.5 bg-[#022c22]/55 backdrop-blur-md p-1.5 rounded-2xl border border-amber-200/25 shadow-inner self-start lg:self-center">
            {(
              [
                { id: "penghasilan", label: "💼 Zakat Penghasilan" },
                { id: "simpanan", label: "🪙 Tabungan & Emas" },
                { id: "fitrah", label: "🌾 Zakat Fitrah" },
              ] as { id: KalkulatorTab; label: string }[]
            ).map((tab) => {
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`px-3.5 py-2 rounded-xl text-xs font-extrabold transition-all ${
                    active
                      ? "bg-gradient-to-r from-amber-300 to-amber-400 text-[#022c22] shadow-[0_6px_16px_-3px_rgba(251,191,36,0.55)]"
                      : "text-emerald-100/90 hover:text-white hover:bg-white/10"
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Body Grid: Form Kiri & Panel Hasil Kanan */}
      <div className="relative z-10 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Kolom Input (7 Kolom) */}
        <div className="lg:col-span-7 space-y-4">
          {activeTab === "penghasilan" && (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2 bg-white/95 p-3.5 rounded-2xl border border-emerald-200/90 shadow-[0_10px_22px_-6px_rgba(6,78,59,0.16),0_2px_6px_-1px_rgba(6,78,59,0.08)]">
                <span className="text-xs font-extrabold text-[#064e3b]">
                  Periode Perhitungan:
                </span>
                <div className="inline-flex gap-1 bg-emerald-50 p-1 rounded-xl border border-emerald-200/80 shadow-inner">
                  {(["bulanan", "tahunan"] as PeriodePenghasilan[]).map((p) => (
                    <button
                      key={p}
                      type="button"
                      onClick={() => setPeriode(p)}
                      className={`px-3 py-1 rounded-lg text-xs font-bold capitalize transition-all ${
                        periode === p
                          ? "bg-[#047857] text-white shadow-[0_4px_10px_-2px_rgba(4,120,87,0.45)]"
                          : "text-[#064e3b]/80 hover:bg-white"
                      }`}
                    >
                      {p}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div className="space-y-1">
                  <label className="block text-xs font-bold text-[#064e3b]">
                    Gaji / Penghasilan Utama ({periode === "bulanan" ? "per Bulan" : "per Tahun"})
                  </label>
                  <input
                    type="number"
                    min={0}
                    inputMode="numeric"
                    value={penghasilanUtama || ""}
                    onChange={(e) => setPenghasilanUtama(Number(e.target.value) || 0)}
                    placeholder="Contoh: 10000000"
                    className={INPUT_CLASS}
                  />
                </div>

                <div className="space-y-1">
                  <label className="block text-xs font-bold text-[#064e3b]">
                    Bonus / Pendapatan Lainnya (Rp)
                  </label>
                  <input
                    type="number"
                    min={0}
                    inputMode="numeric"
                    value={pendapatanLain || ""}
                    onChange={(e) => setPendapatanLain(Number(e.target.value) || 0)}
                    placeholder="Opsional, misal: 2000000"
                    className={INPUT_CLASS}
                  />
                </div>

                <div className="space-y-1">
                  <label className="block text-xs font-bold text-[#064e3b]">
                    Kebutuhan Pokok / Utang Jatuh Tempo (Rp)
                  </label>
                  <input
                    type="number"
                    min={0}
                    inputMode="numeric"
                    value={pengurangKewajiban || ""}
                    onChange={(e) => setPengurangKewajiban(Number(e.target.value) || 0)}
                    placeholder="Opsional (0 jika hitung bruto)"
                    className={INPUT_CLASS}
                  />
                </div>

                <div className="space-y-1">
                  <label className="block text-xs font-bold text-[#064e3b]">
                    Acuan Harga Emas Murni / gram (Rp)
                  </label>
                  <input
                    type="number"
                    min={0}
                    inputMode="numeric"
                    value={hargaEmas || ""}
                    onChange={(e) => setHargaEmas(Number(e.target.value) || 0)}
                    className={INPUT_CLASS}
                  />
                </div>
              </div>
            </>
          )}

          {activeTab === "simpanan" && (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div className="space-y-1">
                  <label className="block text-xs font-bold text-[#064e3b]">
                    Saldo Tabungan / Giro / Deposito (Rp)
                  </label>
                  <input
                    type="number"
                    min={0}
                    inputMode="numeric"
                    value={saldoTabungan || ""}
                    onChange={(e) => setSaldoTabungan(Number(e.target.value) || 0)}
                    placeholder="Contoh: 100000000"
                    className={INPUT_CLASS}
                  />
                </div>

                <div className="space-y-1">
                  <label className="block text-xs font-bold text-[#064e3b]">
                    Nilai Emas / Perak / Aset Simpanan (Rp)
                  </label>
                  <input
                    type="number"
                    min={0}
                    inputMode="numeric"
                    value={nilaiEmasDanAset || ""}
                    onChange={(e) => setNilaiEmasDanAset(Number(e.target.value) || 0)}
                    placeholder="Di luar perhiasan wajar"
                    className={INPUT_CLASS}
                  />
                </div>

                <div className="space-y-1">
                  <label className="block text-xs font-bold text-[#064e3b]">
                    Utang Jatuh Tempo Mendesak (Rp)
                  </label>
                  <input
                    type="number"
                    min={0}
                    inputMode="numeric"
                    value={utangJatuhTempo || ""}
                    onChange={(e) => setUtangJatuhTempo(Number(e.target.value) || 0)}
                    placeholder="Opsional"
                    className={INPUT_CLASS}
                  />
                </div>

                <div className="space-y-1">
                  <label className="block text-xs font-bold text-[#064e3b]">
                    Acuan Harga Emas Murni / gram (Rp)
                  </label>
                  <input
                    type="number"
                    min={0}
                    inputMode="numeric"
                    value={hargaEmas || ""}
                    onChange={(e) => setHargaEmas(Number(e.target.value) || 0)}
                    className={INPUT_CLASS}
                  />
                </div>
              </div>

              <label className="flex items-center gap-2.5 p-3.5 rounded-2xl bg-white/95 border border-emerald-200/90 shadow-[0_10px_22px_-6px_rgba(6,78,59,0.16),0_2px_6px_-1px_rgba(6,78,59,0.08)] cursor-pointer">
                <input
                  type="checkbox"
                  checked={memenuhiHaul}
                  onChange={(e) => setMemenuhiHaul(e.target.checked)}
                  className="w-4 h-4 accent-[#047857] rounded"
                />
                <span className="text-xs font-semibold text-[#064e3b]">
                  Harta simpanan ini sudah tersimpan genap 1 tahun Hijriah/Masehi (memenuhi syarat{" "}
                  <strong>Haul</strong>)
                </span>
              </label>
            </>
          )}

          {activeTab === "fitrah" && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
              <div className="space-y-1">
                <label className="block text-xs font-bold text-[#064e3b]">
                  Jumlah Jiwa (Tanggungan)
                </label>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    aria-label="Kurangi jumlah jiwa"
                    onClick={() => setJumlahJiwa((prev) => Math.max(1, prev - 1))}
                    className="w-10 h-10 shrink-0 rounded-xl bg-white hover:bg-emerald-50 active:scale-95 text-[#047857] border border-emerald-200/90 font-black text-base flex items-center justify-center shadow-[0_2px_6px_-1px_rgba(6,78,59,0.08)] transition"
                  >
                    −
                  </button>
                  <input
                    type="number"
                    min={1}
                    step={1}
                    inputMode="numeric"
                    value={jumlahJiwa}
                    onChange={(e) =>
                      setJumlahJiwa(Math.max(1, Math.floor(Number(e.target.value) || 1)))
                    }
                    className={`${INPUT_CLASS} text-center px-2`}
                  />
                  <button
                    type="button"
                    aria-label="Tambah jumlah jiwa"
                    onClick={() => setJumlahJiwa((prev) => prev + 1)}
                    className="w-10 h-10 shrink-0 rounded-xl bg-[#047857] hover:bg-emerald-800 active:scale-95 text-white border border-emerald-700 font-black text-base flex items-center justify-center shadow-[0_4px_10px_-2px_rgba(4,120,87,0.35)] transition"
                  >
                    +
                  </button>
                </div>
              </div>

              <div className="space-y-1">
                <label className="block text-xs font-bold text-[#064e3b]">
                  Satuan Takaran Beras
                </label>
                <select
                  value={satuanFitrah}
                  onChange={(e) => setSatuanFitrah(e.target.value as SatuanFitrah)}
                  className={INPUT_CLASS}
                >
                  <option value="kg">Kilogram (2,5 kg / jiwa)</option>
                  <option value="liter">Liter (3,5 liter / jiwa)</option>
                </select>
              </div>

              <div className="space-y-1">
                <label className="block text-xs font-bold text-[#064e3b]">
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
                  className={INPUT_CLASS}
                />
              </div>
            </div>
          )}

          {/* Catatan Dasar Ketentuan */}
          <div className="rounded-2xl bg-white/95 border border-amber-200/80 shadow-[0_10px_22px_-6px_rgba(6,78,59,0.14),0_2px_6px_-1px_rgba(180,83,9,0.08)] p-3.5 text-[11px] leading-relaxed text-[#064e3b]/90">
            <strong className="text-[#022c22]">Dasar Perhitungan:</strong> Mengacu ketentuan umum{" "}
            <strong>BAZNAS &amp; MUI</strong> (kadar zakat maal/penghasilan <strong>2,5%</strong>{" "}
            dengan nishab setara <strong>85 gram emas murni</strong>; zakat fitrah{" "}
            <strong>2,5 kg</strong> atau <strong>3,5 liter</strong> beras per jiwa). Sesuaikan nilai
            harga emas/beras di atas mengikuti harga pasar atau ketetapan SK setempat.
          </div>
        </div>

        {/* Kolom Hasil (5 Kolom) - Kartu Highlight Emas & Zamrud */}
        <div className="lg:col-span-5 rounded-3xl bg-gradient-to-b from-white via-white to-amber-50/45 border-2 border-amber-300/75 shadow-[0_20px_42px_-10px_rgba(6,78,59,0.28),0_8px_18px_-4px_rgba(217,119,6,0.16)] p-5 md:p-6 space-y-4">
          {activeTab === "penghasilan" && (
            <>
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-extrabold uppercase tracking-wider text-[#065f46]">
                  Hasil Zakat Penghasilan
                </span>
                <span
                  className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold shadow-2xs ${
                    hasilPenghasilan.wajibZakat
                      ? "bg-[#047857] text-white"
                      : "bg-amber-50 text-amber-900 border border-amber-300/80"
                  }`}
                >
                  {hasilPenghasilan.wajibZakat ? "Wajib Zakat" : "Belum Mencapai Nishab"}
                </span>
              </div>

              <div className="rounded-2xl bg-gradient-to-r from-emerald-50/90 to-amber-50/80 border border-emerald-200/80 p-3.5">
                <span className="text-xs font-semibold text-[#065f46]">
                  Kewajiban Zakat (2,5%)
                </span>
                <div className="text-2xl md:text-3xl font-black text-[#022c22] tabular-nums mt-0.5">
                  {formatRupiah(hasilPenghasilan.nominalZakat)}
                </div>
              </div>

              <div className="space-y-1.5 pt-2 border-t border-emerald-200/80 text-xs">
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
                <span className="text-[11px] font-extrabold uppercase tracking-wider text-[#065f46]">
                  Hasil Zakat Tabungan / Emas
                </span>
                <span
                  className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold shadow-2xs ${
                    hasilSimpanan.wajibZakat
                      ? "bg-[#047857] text-white"
                      : "bg-amber-50 text-amber-900 border border-amber-300/80"
                  }`}
                >
                  {hasilSimpanan.wajibZakat ? "Wajib Zakat" : "Belum Wajib Zakat"}
                </span>
              </div>

              <div className="rounded-2xl bg-gradient-to-r from-emerald-50/90 to-amber-50/80 border border-emerald-200/80 p-3.5">
                <span className="text-xs font-semibold text-[#065f46]">
                  Kewajiban Zakat Maal (2,5%)
                </span>
                <div className="text-2xl md:text-3xl font-black text-[#022c22] tabular-nums mt-0.5">
                  {formatRupiah(hasilSimpanan.nominalZakat)}
                </div>
              </div>

              <div className="space-y-1.5 pt-2 border-t border-emerald-200/80 text-xs">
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
                  <p className="text-[11px] text-amber-950 bg-amber-100/80 border border-amber-300/80 rounded-xl p-2 mt-2">
                    {hasilSimpanan.alasanBelumWajib}
                  </p>
                )}
              </div>
            </>
          )}

          {activeTab === "fitrah" && (
            <>
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-extrabold uppercase tracking-wider text-[#065f46]">
                  Hasil Zakat Fitrah
                </span>
                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-[#047857] text-white shadow-2xs">
                  {hasilFitrah.jumlahJiwa} Jiwa
                </span>
              </div>

              <div className="rounded-2xl bg-gradient-to-r from-emerald-50/90 to-amber-50/80 border border-emerald-200/80 p-3.5">
                <span className="text-xs font-semibold text-[#065f46]">
                  Estimasi Nominal Uang
                </span>
                <div className="text-2xl md:text-3xl font-black text-[#022c22] tabular-nums mt-0.5">
                  {formatRupiah(hasilFitrah.nominalUang)}
                </div>
              </div>

              <div className="space-y-1.5 pt-2 border-t border-emerald-200/80 text-xs">
                <div className="flex justify-between text-slate-700">
                  <span>
                    Takaran Beras ({hasilFitrah.takaranPerJiwa} {hasilFitrah.satuan}/jiwa):
                  </span>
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
          <div className="pt-2 flex flex-col sm:flex-row gap-2.5">
            <button
              type="button"
              onClick={handleSalinRingkasan}
              className="flex-1 px-3.5 py-2.5 rounded-xl bg-white hover:bg-amber-50/70 text-[#047857] border border-emerald-200 text-xs font-bold transition shadow-[0_4px_10px_-2px_rgba(6,78,59,0.12)]"
            >
              {copied ? "✓ Hasil Tersalin" : "📋 Salin Rincian"}
            </button>
            <button
              type="button"
              onClick={scrollToQris}
              className="flex-1 px-3.5 py-2.5 rounded-xl bg-gradient-to-r from-[#047857] to-[#065f46] hover:from-emerald-800 hover:to-[#064e3b] text-white text-xs font-bold transition shadow-[0_8px_18px_-4px_rgba(4,120,87,0.45)]"
            >
              💳 Tunaikan via QRIS
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
