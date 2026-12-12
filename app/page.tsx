"use client";

import { useState, useEffect, useMemo, useCallback } from "react";
import { fetchImarohData, ImarohApiResponse } from "@/lib/api";
import {
  derivePeriodeFromDate,
  normalizeDateIso,
  normalizeJenisKas,
  normalizeKasRecord,
  parseNominal,
} from "@/lib/kas-parser";
import ZakatCalculatorSection from "@/components/ZakatCalculatorSection";
import SyiarMasjidSection, { SyiarItem } from "@/components/SyiarMasjidSection";
import PhbiSection from "@/components/home/PhbiSection";
import BaitulMumininNewsSection from "@/components/BaitulMumininNewsSection";
import ImarohMobileNav from "@/components/home/ImarohMobileNav";
import InventarisPublikSection, {
  InventarisPublicRecord,
} from "@/components/home/InventarisPublikSection";
import ImsakiyahSidoarjoModal from "@/components/ImsakiyahSidoarjoModal";
import KasQrisShareActions from "@/components/KasQrisShareActions";
import { DEFAULT_SYIAR_PROGRAMS, SyiarProgramRecord } from "@/lib/syiar";
import {
  DEFAULT_JADWAL_IMSAKIYAH_SIDOARJO,
  isImsakiyahAktif,
  JadwalImsakiyahHari,
  normalizeImsakiyahRows,
  normalizeProgramRamadhanList,
  readProfilFastCache,
  saveProfilFastCache,
} from "@/lib/imsakiyah-sidoarjo";

type FilterMutasi = "semua" | "masuk" | "keluar" | "tunai" | "qris" | "phbi";

interface KajianRecord {
  id_kajian?: string;
  tanggal?: string;
  waktu?: string;
  tema?: string;
  pemateri?: string;
  tempat?: string;
  foto_url?: string;
  deskripsi?: string;
  [key: string]: any;
}

const POS_DANA_LIST = [
  "Operasional & Infak Umum",
  "Pembangunan & Renovasi",
  "Sosial, Yatim & Dhuafa",
  "Program Khusus — Qurban",
  "Program Khusus — PHBI",
  "Program Khusus — Kajian & Syiar",
] as const;

function parseNominalClient(value: unknown): number {
  return parseNominal(value);
}

function getItemNominal(item: any): number {
  const raw = item?.nominal ?? item?.jumlah ?? item?.amount ?? item?.nilai ?? 0;
  return Math.abs(parseNominalClient(raw));
}

function getItemDateDisplay(item: any): string {
  const normalized = normalizeDateIso(item?.tanggal ?? item?.tgl ?? item?.date ?? "", {
    fallbackToday: false,
    periodeHint: item?.periode || item?.id_transaksi || item?.id,
  });
  return normalized || "-";
}

function isVoidedKas(item: any): boolean {
  const status = String(item?.status_buku || "").trim().toUpperCase();
  const ket = String(item?.keterangan || "").trim().toUpperCase();
  return status === "VOID" || ket.startsWith("[VOID]");
}

function isEmptyKasRow(item: any): boolean {
  const idVal = String(item?.id_transaksi || item?.id || "").trim();
  const tglVal = String(item?.tanggal || "").trim();
  const ketVal = String(item?.keterangan || "").trim();
  const nomVal = getItemNominal(item);

  const hasId = idVal !== "" && idVal !== "-";
  const hasTgl = tglVal !== "" && tglVal !== "-";
  const hasKet = ketVal !== "" && ketVal !== "-";

  return !hasId && !hasTgl && !hasKet && nomVal === 0;
}

function resolvePeriodeKas(item: any): string {
  const explicit = String(item?.periode || "").trim();
  if (/^\d{4}-\d{2}$/.test(explicit)) return explicit;

  const tglNormalized = normalizeDateIso(item?.tanggal ?? item?.tgl ?? item?.date ?? "", {
    fallbackToday: false,
    periodeHint: explicit || item?.id_transaksi || item?.id,
  });
  if (!tglNormalized || tglNormalized === "-") return "";
  const derived = derivePeriodeFromDate(tglNormalized, explicit);
  return /^\d{4}-\d{2}$/.test(derived) ? derived : "";
}

function resolvePosDana(item: any): string {
  const kat = String(item?.kategori || "").trim();
  if ((POS_DANA_LIST as readonly string[]).includes(kat)) {
    return kat;
  }

  const combined = `${kat} ${String(item?.keterangan || "")}`.toLowerCase();
  if (
    combined.includes("pembangunan") ||
    combined.includes("renovasi") ||
    combined.includes("[pembangunan]")
  ) {
    return "Pembangunan & Renovasi";
  }
  if (
    combined.includes("sosial") ||
    combined.includes("yatim") ||
    combined.includes("dhuafa") ||
    combined.includes("[yatim]") ||
    combined.includes("[sosial]")
  ) {
    return "Sosial, Yatim & Dhuafa";
  }
  if (combined.includes("qurban") || combined.includes("kurban") || combined.includes("[qurban]")) {
    return "Program Khusus — Qurban";
  }
  if (
    combined.includes("phbi") ||
    combined.includes("isra") ||
    combined.includes("maulid") ||
    combined.includes("[phbi")
  ) {
    return "Program Khusus — PHBI";
  }
  if (combined.includes("kajian") || combined.includes("syiar") || combined.includes("program")) {
    return "Program Khusus — Kajian & Syiar";
  }
  return "Operasional & Infak Umum";
}

function resolveAkunKas(item: any): "Tunai / Brankas" | "Bank / QRIS" {
  const akun = String(item?.akun || "").trim().toLowerCase();
  if (
    akun.includes("bank") ||
    akun.includes("qris") ||
    akun.includes("transfer") ||
    akun.includes("rekening")
  ) {
    return "Bank / QRIS";
  }
  if (akun.includes("tunai") || akun.includes("brankas") || akun.includes("cash")) {
    return "Tunai / Brankas";
  }

  const ket = String(item?.keterangan || "").trim().toLowerCase();
  if (ket.includes("[qris]") || /\bqris\b/.test(ket)) {
    return "Bank / QRIS";
  }
  return "Tunai / Brankas";
}

function resolveHeaderDanAlamat(rawNama?: string, rawAlamat?: string) {
  const cleanNama = String(rawNama || "Masjid Baitul Mu'minin").trim();
  const cleanAlamat = String(rawAlamat || "").trim();

  const marker = "Citra Mandiri Regency";
  const idx = cleanNama.toLowerCase().indexOf(marker.toLowerCase());
  if (idx > 0 && !cleanAlamat) {
    const namaSaja = cleanNama.slice(0, idx).trim();
    const lokasiSaja = cleanNama.slice(idx).trim();
    if (namaSaja && lokasiSaja) {
      return {
        nama: namaSaja,
        lokasi: lokasiSaja,
        alamatLengkap: lokasiSaja,
      };
    }
  }

  if (cleanAlamat) {
    const firstSegment = cleanAlamat.split(",")[0]?.trim() || "";
    return {
      nama: cleanNama,
      lokasi: firstSegment,
      alamatLengkap: cleanAlamat,
    };
  }

  return {
    nama: cleanNama,
    lokasi: "",
    alamatLengkap: "Perum Citra Mandiri Regency, Sidoarjo",
  };
}

function extractDriveFileId(rawUrl: string): string | null {
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;

  const filePathMatch = trimmed.match(/\/file\/d\/([a-zA-Z0-9_-]+)/);
  if (filePathMatch?.[1]) return filePathMatch[1];

  const dPathMatch = trimmed.match(/\/d\/([a-zA-Z0-9_-]+)/);
  if (dPathMatch?.[1] && trimmed.includes("drive.google.com")) return dPathMatch[1];

  const idParamMatch = trimmed.match(/[?&]id=([a-zA-Z0-9_-]+)/);
  if (
    idParamMatch?.[1] &&
    (trimmed.includes("drive.google.com") || trimmed.includes("googleusercontent.com"))
  ) {
    return idParamMatch[1];
  }

  const lhMatch = trimmed.match(/lh3\.googleusercontent\.com\/d\/([a-zA-Z0-9_-]+)/);
  if (lhMatch?.[1]) return lhMatch[1];

  return null;
}

function buildPhotoCandidates(rawUrl: string): string[] {
  const trimmed = rawUrl.trim();
  if (!trimmed) return [];

  const fileId = extractDriveFileId(trimmed);
  if (!fileId) {
    return [trimmed];
  }

  const primary = `https://lh3.googleusercontent.com/d/${fileId}`;
  const thumb = `https://drive.google.com/thumbnail?id=${fileId}&sz=w1200`;
  const ucView = `https://drive.google.com/uc?export=view&id=${fileId}`;

  return Array.from(new Set([primary, thumb, ucView, trimmed]));
}

function splitRawFotoUrls(item?: KajianRecord): string[] {
  if (!item) return [];
  const raw = String(item?.foto_url || item?.foto || item?.dokumentasi_url || "").trim();
  if (!raw) return [];
  return raw
    .split(/[\n,]+/)
    .map((s) => s.trim())
    .filter(Boolean);
}

function getDeskripsiKajian(item: KajianRecord, namaMasjid: string): string {
  const isiDeskripsi = String(item.deskripsi || "").trim();
  if (isiDeskripsi) return isiDeskripsi;

  const tema = String(item.tema || "Kajian Rutin").trim();
  const pemateri = String(item.pemateri || "Ustadz").trim();
  const tempat = String(item.tempat || namaMasjid).trim();
  return `Sesi kajian "${tema}" bersama ${pemateri} di ${tempat} yang membahas materi utama kajian serta hikmah penerapannya bagi jamaah.`;
}

function readInitialCachedAllData(): ImarohApiResponse | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.sessionStorage.getItem("imaroh_cache_v1_all");
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { data?: ImarohApiResponse };
    if (parsed?.data && parsed.data.status !== "error") {
      return {
        ...parsed.data,
        kas: Array.isArray(parsed.data.kas)
          ? parsed.data.kas.map((item: any, idx: number) =>
              item && typeof item === "object" ? normalizeKasRecord(item, idx + 2) : item
            )
          : [],
      };
    }
  } catch {
    // Abaikan error akses sessionStorage
  }
  return null;
}

export default function PublicPortal() {
  const initialCached = useMemo(() => readInitialCachedAllData(), []);

  const [profil, setProfil] = useState<any>(() => {
    if (Array.isArray(initialCached?.profil) && initialCached.profil.length > 0) {
      return initialCached.profil[0];
    }
    return readProfilFastCache() || {};
  });
  const [kasList, setKasList] = useState<any[]>(() =>
    Array.isArray(initialCached?.kas) ? [...initialCached.kas].reverse() : []
  );
  const [kajianList, setKajianList] = useState<KajianRecord[]>(() =>
    Array.isArray(initialCached?.kajian) ? initialCached.kajian : []
  );
  const [inventarisList, setInventarisList] = useState<InventarisPublicRecord[]>(() =>
    Array.isArray((initialCached as any)?.inventaris) ? (initialCached as any).inventaris : []
  );
  const [imsakiyahList, setImsakiyahList] = useState<JadwalImsakiyahHari[]>(() =>
    normalizeImsakiyahRows((initialCached as any)?.imsakiyah)
  );
  const [showImsakiyahModal, setShowImsakiyahModal] = useState(false);

  const [syiarRecords, setSyiarRecords] = useState<SyiarProgramRecord[]>([]);
  const [loading, setLoading] = useState<boolean>(() => !initialCached);
  const [filterMutasi, setFilterMutasi] = useState<FilterMutasi>("semua");
  const [filterPosPublik, setFilterPosPublik] = useState<string>("semua");
  const [filterPeriodePublik, setFilterPeriodePublik] = useState<string>("semua");
  const [searchMutasi, setSearchMutasi] = useState<string>("");
  const [visibleMutasiCount, setVisibleMutasiCount] = useState<number>(20);
  const [copiedRek, setCopiedRek] = useState<boolean>(false);
  const [showScrollTop, setShowScrollTop] = useState<boolean>(false);
  const [activeDock, setActiveDock] = useState<string>("qris");

  useEffect(() => {
    const dockIds = [
      "ringkasan-kas",
      "qris",
      "inventaris-publik",
      "berita-mbm",
      "phbi-section",
      "syiar-masjid",
      "kalkulator-zakat",
    ];

    const updateActiveByScroll = () => {
      const markerY = window.scrollY + window.innerHeight * 0.35;
      let current = "ringkasan-kas";

      for (const id of dockIds) {
        const el = document.getElementById(id);
        if (!el) continue;
        const top = el.getBoundingClientRect().top + window.scrollY;
        if (top <= markerY) {
          current = id;
        }
      }
      setActiveDock(current);
    };

    updateActiveByScroll();
    window.addEventListener("scroll", updateActiveByScroll, { passive: true });
    return () => window.removeEventListener("scroll", updateActiveByScroll);
  }, []);

  const [selectedKajian, setSelectedKajian] = useState<KajianRecord | null>(null);
  const [zoomedPhoto, setZoomedPhoto] = useState<{ url: string; judul: string } | null>(null);
  const [viewingNota, setViewingNota] = useState<{
    url: string;
    title: string;
    id: string;
  } | null>(null);
  const [notaFallbackIdx, setNotaFallbackIdx] = useState<number>(0);
  const [photoFallbackIdx, setPhotoFallbackIdx] = useState<Record<string, number>>({});

  const applyPayloadToState = useCallback(
    (data?: ImarohApiResponse | null, preserveKasFromApi = false) => {
      if (!data || data.status === "error") return;
      if (Array.isArray(data.profil) && data.profil.length > 0) {
        setProfil(data.profil[0]);
        saveProfilFastCache(data.profil[0]);
      }
      if (Array.isArray(data.kas)) {
        const incomingKas = [...data.kas]
          .reverse()
          .map((item: any, idx: number) =>
            item && typeof item === "object" ? normalizeKasRecord(item, idx + 2) : item
          );
        const hasAnyNominal = incomingKas.some((tx) => getItemNominal(tx) > 0);

        if (!preserveKasFromApi) {
          if (incomingKas.length > 0) {
            setKasList(incomingKas);
          }
        } else if (hasAnyNominal) {
          const incomingById = new Map(
            incomingKas
              .filter((tx) => String(tx?.id_transaksi || tx?.id || "").trim() !== "")
              .map((tx) => [String(tx?.id_transaksi || tx?.id || "").trim(), tx])
          );
          setKasList((prev) =>
            prev.map((item) => {
              const key = String(item?.id_transaksi || item?.id || "").trim();
              const alt = key ? incomingById.get(key) : undefined;
              if (!alt) return item;
              return {
                ...item,
                nominal: getItemNominal(item) > 0 ? getItemNominal(item) : getItemNominal(alt),
                bukti_url: item.bukti_url || alt.bukti_url || "",
              };
            })
          );
        }
      }
      if (Array.isArray(data.kajian)) {
        setKajianList(data.kajian);
      }
      if (Array.isArray((data as any).inventaris)) {
        setInventarisList((data as any).inventaris);
      }
      if (Array.isArray((data as any).imsakiyah)) {
        setImsakiyahList(normalizeImsakiyahRows((data as any).imsakiyah));
      }
    },
    []
  );

  const loadPublicData = useCallback(async () => {
    let kasLoadedFromApi = false;
    try {
      const kasRes = await fetch("/api/kas", { cache: "no-store" })
        .then((r) => (r.ok ? r.json() : null))
        .catch(() => null);

      const rawApiKas =
        kasRes?.ok && Array.isArray(kasRes.transactions)
          ? kasRes.transactions
          : Array.isArray(kasRes?.kas)
          ? kasRes.kas
          : null;

      if (rawApiKas && rawApiKas.length > 0) {
        const normalizedApiKas = [...rawApiKas]
          .reverse()
          .map((item: any, idx: number) =>
            item && typeof item === "object" ? normalizeKasRecord(item, idx + 2) : item
          );
        setKasList(normalizedApiKas);
        kasLoadedFromApi = true;
      }

      const data = await fetchImarohData("all", {
        allowStale: false,
        onBackgroundUpdate: (fresh) => {
          applyPayloadToState(fresh, kasLoadedFromApi);
        },
      }).catch(() => null);

      applyPayloadToState(data, kasLoadedFromApi);
    } catch (error) {
      console.error("Gagal memuat data portal:", error);
    } finally {
      setLoading(false);
    }
  }, [applyPayloadToState]);

  useEffect(() => {
    loadPublicData();
    fetch("/api/syiar", { cache: "no-store" })
      .then((res) => res.json())
      .then((data) => {
        if (data?.ok && Array.isArray(data.items) && data.items.length > 0) {
          setSyiarRecords(data.items);
        }
      })
      .catch(() => {});
  }, [loadPublicData]);

  useEffect(() => {
    const handleScroll = () => {
      setShowScrollTop(window.scrollY > 280);
    };
    handleScroll();
    window.addEventListener("scroll", handleScroll, { passive: true });
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  const activeKasList = useMemo(() => {
    return kasList.filter((item) => !isVoidedKas(item) && !isEmptyKasRow(item));
  }, [kasList]);

  const periodeKasOptions = useMemo(() => {
    const setPeriode = new Set<string>();
    activeKasList.forEach((item) => {
      const p = resolvePeriodeKas(item);
      if (p) setPeriode.add(p);
    });
    return Array.from(setPeriode).sort().reverse();
  }, [activeKasList]);

  const { totalMasuk, totalKeluar, saldoBersih, saldoTunai, saldoBank, posBalances } =
    useMemo(() => {
      let masuk = 0;
      let keluar = 0;
      let tunai = 0;
      let bank = 0;
      const perPos: Record<string, number> = {
        "Operasional & Infak Umum": 0,
        "Pembangunan & Renovasi": 0,
        "Sosial, Yatim & Dhuafa": 0,
        "Program Khusus — Qurban": 0,
        "Program Khusus — PHBI": 0,
        "Program Khusus — Kajian & Syiar": 0,
      };

      activeKasList.forEach((item) => {
        const nom = getItemNominal(item);
        const jenisNorm = normalizeJenisKas(item.jenis);
        const isMasuk = jenisNorm === "Masuk";
        const isKeluar = jenisNorm === "Keluar";
        const signed = isMasuk ? nom : isKeluar ? -nom : 0;

        if (isMasuk) masuk += nom;
        if (isKeluar) keluar += nom;

        const akun = resolveAkunKas(item);
        if (akun === "Bank / QRIS") {
          bank += signed;
        } else {
          tunai += signed;
        }

        const pos = resolvePosDana(item);
        perPos[pos] = (perPos[pos] || 0) + signed;
      });

      return {
        totalMasuk: masuk,
        totalKeluar: keluar,
        saldoBersih: masuk - keluar,
        saldoTunai: tunai,
        saldoBank: bank,
        posBalances: perPos,
      };
    }, [activeKasList]);

  const filteredKasList = useMemo(() => {
    const q = searchMutasi.trim().toLowerCase();
    return activeKasList.filter((item) => {
      const jenisNorm = normalizeJenisKas(item.jenis);
      const ket = String(item.keterangan || "").toLowerCase();
      const idTx = String(item.id_transaksi || item.id || "").toLowerCase();
      const pos = resolvePosDana(item);
      const periode = resolvePeriodeKas(item);
      const akun = resolveAkunKas(item);

      if (filterMutasi === "masuk" && jenisNorm !== "Masuk") return false;
      if (filterMutasi === "keluar" && jenisNorm !== "Keluar") return false;
      if (filterMutasi === "tunai" && akun !== "Tunai / Brankas") return false;
      if (filterMutasi === "qris" && akun !== "Bank / QRIS" && !ket.includes("qris")) {
        return false;
      }
      if (
        filterMutasi === "phbi" &&
        pos !== "Program Khusus — PHBI" &&
        !ket.includes("[phbi") &&
        !ket.includes("phbi")
      ) {
        return false;
      }

      if (filterPosPublik !== "semua" && pos !== filterPosPublik) return false;
      if (filterPeriodePublik !== "semua" && periode !== filterPeriodePublik) return false;

      if (q && !ket.includes(q) && !idTx.includes(q) && !pos.toLowerCase().includes(q)) {
        return false;
      }

      return true;
    });
  }, [activeKasList, filterMutasi, filterPosPublik, filterPeriodePublik, searchMutasi]);

  const filteredSummary = useMemo(() => {
    let masuk = 0;
    let keluar = 0;
    let bruto = 0;

    filteredKasList.forEach((item) => {
      const nom = getItemNominal(item);
      const jenisNorm = normalizeJenisKas(item.jenis);
      bruto += nom;
      if (jenisNorm === "Masuk") masuk += nom;
      if (jenisNorm === "Keluar") keluar += nom;
    });

    const net = masuk - keluar;
    let headlineLabel = "Total Saldo Filter";
    let headlineValue = net;

    if (filterMutasi === "masuk") {
      headlineLabel = "Total Kas Masuk";
      headlineValue = masuk;
    } else if (filterMutasi === "keluar") {
      headlineLabel = "Total Kas Keluar";
      headlineValue = keluar;
    } else if (filterMutasi === "tunai") {
      headlineLabel = "Saldo Tunai / Brankas (Filter)";
      headlineValue = net;
    } else if (filterMutasi === "qris") {
      headlineLabel = "Saldo Bank / QRIS (Filter)";
      headlineValue = net;
    } else if (filterMutasi === "phbi") {
      headlineLabel = "Saldo PHBI (Filter)";
      headlineValue = net;
    }

    return {
      masuk,
      keluar,
      bruto,
      net,
      headlineLabel,
      headlineValue,
    };
  }, [filteredKasList, filterMutasi]);

  useEffect(() => {
    setVisibleMutasiCount(20);
  }, [filterMutasi, filterPosPublik, filterPeriodePublik, searchMutasi]);

  const visibleKasList = useMemo(
    () => filteredKasList.slice(0, visibleMutasiCount),
    [filteredKasList, visibleMutasiCount]
  );

  const hasAnyMutasiFilter =
    filterMutasi !== "semua" ||
    filterPosPublik !== "semua" ||
    filterPeriodePublik !== "semua" ||
    searchMutasi.trim() !== "";

  const {
    nama: namaMasjidHeader,
    lokasi: lokasiMasjidHeader,
    alamatLengkap: alamatMasjidLengkap,
  } = resolveHeaderDanAlamat(profil.nama_masjid, profil.alamat);

  const imsakiyahAktif = isImsakiyahAktif(profil);

  const syiarItemsWithPhotos = useMemo<SyiarItem[]>(() => {
    const sourcePrograms =
      syiarRecords.length > 0 ? syiarRecords : DEFAULT_SYIAR_PROGRAMS;

    return sourcePrograms.map((prog) => {
      const programGaleri = Array.isArray(prog.galeri_foto)
        ? prog.galeri_foto.filter((u): u is string => typeof u === "string" && u.trim().length > 0)
        : [];

      return {
        id: prog.id || prog.slug,
        badge: prog.badge,
        judul: prog.judul,
        ringkasan: prog.ringkasan,
        posterUrl: prog.poster_url || "/kajian-rutin.jpg",
        href: `/syiar/${prog.slug}`,
        galeriFoto: programGaleri,
      };
    });
  }, [syiarRecords]);

  const handleKajianPhotoError = (key: string, totalCandidates: number) => {
    setPhotoFallbackIdx((prev) => {
      const next = (prev[key] ?? 0) + 1;
      if (next > totalCandidates) return prev;
      return { ...prev, [key]: next };
    });
  };

  const selectedKajianPhotos = useMemo(() => {
    if (!selectedKajian) return [];
    const rawUrls = splitRawFotoUrls(selectedKajian);
    const baseKey = selectedKajian.id_kajian || selectedKajian.tema || "kajian";

    return rawUrls
      .map((rawUrl, idx) => {
        const candidates = buildPhotoCandidates(rawUrl);
        const key = `${baseKey}-${idx}`;
        const currentIdx = photoFallbackIdx[key] ?? 0;
        if (currentIdx >= candidates.length) return null;
        return {
          key,
          url: candidates[currentIdx],
          totalCandidates: candidates.length,
        };
      })
      .filter((entry): entry is NonNullable<typeof entry> => entry !== null);
  }, [selectedKajian, photoFallbackIdx]);

  const handleSalinRekening = async () => {
    try {
      await navigator.clipboard.writeText("7309779368");
      setCopiedRek(true);
      setTimeout(() => setCopiedRek(false), 2000);
    } catch {
      // Abaikan jika browser membatasi clipboard
    }
  };

  const handleScrollToTop = () => {
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  return (
    <main className="min-h-screen pb-24 bg-gradient-to-b from-[#f0fdf4] via-[#f8f9ff] to-[#f0fdf4] text-[#0b1c30]">
      {/* Top Navbar Publik — Dark Emerald & Gold Accent untuk Logo Putih */}
      <header className="sticky top-0 z-50 bg-gradient-to-r from-[#022c22]/95 via-[#064e3b]/95 to-[#047857]/95 backdrop-blur-md border-b border-emerald-700/60 shadow-[0_10px_28px_-10px_rgba(2,44,34,0.55)]">
        <div className="h-1 w-full bg-gradient-to-r from-amber-400/90 via-emerald-400 to-amber-300/90" />
        <div className="max-w-7xl mx-auto px-4 md:px-8 py-3 md:py-3.5 flex items-center justify-between gap-3.5">
          <div className="flex items-center gap-4 sm:gap-5 min-w-0">
            <div className="relative shrink-0 flex items-center justify-center w-[47px] h-[47px] sm:w-[51px] sm:h-[51px]">
              {profil.logo_url ? (
                <img
                  src={profil.logo_url}
                  alt="Logo Masjid"
                  className="w-[47px] h-[47px] sm:w-[51px] sm:h-[51px] object-contain drop-shadow-[0_4px_12px_rgba(0,0,0,0.45)]"
                />
              ) : (
                <span className="text-3xl sm:text-4xl leading-none drop-shadow-[0_4px_12px_rgba(0,0,0,0.45)]">
                  🕌
                </span>
              )}
            </div>

            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <span className="inline-flex items-center gap-1.5 text-[9px] sm:text-[10px] font-extrabold tracking-wider text-amber-200 uppercase bg-amber-400/15 px-2.5 py-0.5 rounded-full border border-amber-300/30 truncate max-w-full">
                  <span className="w-1.5 h-1.5 rounded-full bg-amber-300 inline-block" />
                  Portal Resmi Masjid Digital
                </span>
              </div>
              <h1 className="text-base sm:text-xl md:text-2xl font-black tracking-tight text-white mt-0.5 leading-tight truncate">
                {namaMasjidHeader}
              </h1>
              {lokasiMasjidHeader && (
                <p className="text-[11px] sm:text-xs font-medium text-emerald-200/90 leading-tight mt-0.5 truncate">
                  {lokasiMasjidHeader}
                </p>
              )}
            </div>
          </div>

          <div className="flex items-center shrink-0">
            <ImarohMobileNav
              namaMasjid={namaMasjidHeader}
              lokasiSingkat={lokasiMasjidHeader}
              logoUrl={profil.logo_url}
            />
          </div>
        </div>
      </header>

      {/* Running Text Berjalan Rapat & Mulus */}
      {profil.running_text && (
        <div className="bg-[#011f18] text-emerald-100 text-xs py-2 px-4 overflow-hidden relative border-b border-emerald-900/80 shadow-inner">
          <style jsx>{`
            @keyframes ticker {
              0% {
                transform: translateX(0);
              }
              100% {
                transform: translateX(-50%);
              }
            }
            .ticker-wrap {
              display: flex;
              width: max-content;
              animation: ticker 25s linear infinite;
            }
            .ticker-wrap:hover {
              animation-play-state: paused;
            }
          `}</style>

          <div className="ticker-wrap font-medium">
            <div className="flex items-center shrink-0">
              <span>📢 {profil.running_text}</span>
              <span className="mx-8 text-amber-400">&bull;</span>
              <span>📍 {alamatMasjidLengkap}</span>
              <span className="mx-8 text-amber-400">&bull;</span>
              <span>🕌 Selamat Datang di Portal Resmi Masjid Digital Baitul Mu&apos;minin</span>
              <span className="mx-8 text-amber-400">&bull;</span>
            </div>
            <div className="flex items-center shrink-0" aria-hidden="true">
              <span>📢 {profil.running_text}</span>
              <span className="mx-8 text-amber-400">&bull;</span>
              <span>📍 {alamatMasjidLengkap}</span>
              <span className="mx-8 text-amber-400">&bull;</span>
              <span>🕌 Selamat Datang di Portal Resmi Masjid Digital Baitul Mu&apos;minin</span>
              <span className="mx-8 text-amber-400">&bull;</span>
            </div>
          </div>
        </div>
      )}

      {/* Hero Section & Ringkasan Saldo */}
      <div id="ringkasan-kas" className="scroll-mt-24 max-w-7xl mx-auto px-4 md:px-8 py-8 space-y-6">
        <div className="bg-gradient-to-br from-[#064e3b] via-[#047857] to-[#022c22] text-white p-8 md:p-10 rounded-3xl shadow-xl relative overflow-hidden">
          <div className="absolute right-0 top-0 translate-x-8 -translate-y-8 w-64 h-64 bg-emerald-500/10 rounded-full blur-3xl pointer-events-none"></div>

          <div className="relative z-10 grid grid-cols-1 md:grid-cols-3 gap-6 items-center">
            <div className="md:col-span-2 space-y-3">
              <span className="text-xs uppercase tracking-widest font-semibold text-emerald-200 bg-white/10 px-3 py-1 rounded-full border border-white/10">
                Transparansi Keuangan Umat • Citra Mandiri Regency
              </span>
              <h2 className="text-3xl md:text-4xl font-extrabold tracking-tight">
                Akuntabilitas &amp; Keterbukaan Kas Masjid
              </h2>
              <p className="text-sm text-emerald-100/90 max-w-xl">
                Seluruh catatan infak, donasi jamaah, dan alokasi belanja operasional dikelola secara
                transparan per pos dana dan dapat dipantau langsung oleh warga secara real-time.
              </p>

              {imsakiyahAktif && (
                <div className="pt-2 flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => setShowImsakiyahModal(true)}
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-2xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs sm:text-sm font-extrabold shadow-md transition"
                  >
                    <span>🌙 Jadwal Imsakiyah Sidoarjo &amp; Program Ramadhan</span>
                    <span aria-hidden="true">→</span>
                  </button>
                </div>
              )}
            </div>

            <div className="bg-white/10 backdrop-blur-md p-6 rounded-2xl border border-white/20 text-center shadow-lg">
              <span className="text-xs text-emerald-200 font-semibold uppercase tracking-wider">
                Saldo Kas Bersih Saat Ini
              </span>
              <h3 className="text-3xl md:text-4xl font-black mt-2 text-white">
                {loading && kasList.length === 0
                  ? "Memuat..."
                  : `Rp ${saldoBersih.toLocaleString("id-ID")}`}
              </h3>
              <div className="mt-3 pt-3 border-t border-white/10 flex justify-between gap-2 text-xs">
                <span className="text-[#7dd3fc] font-semibold">
                  Masuk: Rp {totalMasuk.toLocaleString("id-ID")}
                </span>
                <span className="text-[#ff7a45] font-semibold">
                  Keluar: Rp {totalKeluar.toLocaleString("id-ID")}
                </span>
              </div>
              <div className="mt-2 pt-2 border-t border-white/10 flex justify-between gap-2 text-[11px] text-emerald-100/90">
                <span>Tunai: Rp {saldoTunai.toLocaleString("id-ID")}</span>
                <span>Bank/QRIS: Rp {saldoBank.toLocaleString("id-ID")}</span>
              </div>
            </div>
          </div>
        </div>

        {/* Transparansi Saldo per Pos Dana (ISAK 35) */}
        <div
          id="pos-dana"
          className="scroll-mt-24 relative overflow-hidden bg-gradient-to-br from-[#a7f3d0] via-[#d1fae5] to-[#6ee7b7]/75 p-4 sm:p-5 md:p-7 rounded-3xl shadow-[0_12px_30px_-8px_rgba(6,78,59,0.16)] border border-emerald-300/80 space-y-4"
        >
          <div className="pointer-events-none absolute -right-12 -top-12 w-52 h-52 rounded-full bg-emerald-400/25 blur-2xl" />
          <div className="pointer-events-none absolute -left-10 -bottom-14 w-48 h-48 rounded-full bg-teal-400/25 blur-2xl" />

          <div className="relative z-10 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <span className="inline-block text-[10px] font-bold uppercase tracking-wider text-emerald-50 bg-[#065f46]/90 backdrop-blur-xs px-2.5 py-0.5 rounded-full border border-emerald-400/40 shadow-[0_2px_8px_rgba(6,78,59,0.22)] mb-1">
                Alokasi Dana Syariah &amp; ISAK 35
              </span>
              <h3 className="font-extrabold text-base md:text-lg text-[#064e3b]">
                Rincian Amanah Saldo per Pos Dana
              </h3>
              <p className="text-xs font-medium text-[#064e3b]/90">
                Dana terikat (pembangunan, sosial/yatim, dan program khusus) dipisahkan dari kas operasional harian.
              </p>
            </div>
            {filterPosPublik !== "semua" && (
              <button
                type="button"
                onClick={() => setFilterPosPublik("semua")}
                className="self-start sm:self-auto px-3 py-1.5 rounded-xl bg-white/85 hover:bg-white text-xs font-bold text-[#047857] border border-white shadow-[0_4px_12px_-2px_rgba(6,78,59,0.14)] transition"
              >
                Reset Filter Pos Dana
              </button>
            )}
          </div>

          <div className="relative z-10 grid grid-rows-2 grid-flow-col auto-cols-[minmax(210px,72%)] sm:auto-cols-[minmax(240px,46%)] md:auto-cols-auto md:grid-flow-row md:grid-rows-none md:grid-cols-2 lg:grid-cols-3 gap-3 md:gap-3.5 pt-1 overflow-x-auto md:overflow-visible snap-x snap-mandatory touch-pan-x pb-2 md:pb-0 -mx-1 px-1 md:mx-0 md:px-0">
            {POS_DANA_LIST.map((posName) => {
              const active = filterPosPublik === posName;
              const val = posBalances[posName] || 0;
              return (
                <button
                  key={posName}
                  type="button"
                  onClick={() => setFilterPosPublik(active ? "semua" : posName)}
                  className={`h-full flex flex-col justify-between min-w-0 snap-start group p-3.5 md:p-4 rounded-2xl text-left transition-all duration-200 backdrop-blur-md ${
                    active
                      ? "bg-white/95 border-2 border-[#047857] shadow-[0_12px_24px_-6px_rgba(4,120,87,0.25)] ring-2 ring-emerald-500/25 -translate-y-0.5"
                      : "bg-white/75 hover:bg-white/90 border border-white/95 shadow-[0_8px_20px_-6px_rgba(6,78,59,0.16),0_2px_6px_-1px_rgba(6,78,59,0.08)] hover:shadow-[0_12px_24px_-6px_rgba(6,78,59,0.22)] hover:-translate-y-0.5"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="block text-[11px] font-bold text-[#064e3b] line-clamp-1">
                      {posName}
                    </span>
                    <span
                      className={`w-2 h-2 rounded-full shrink-0 transition ${
                        active ? "bg-[#047857]" : "bg-[#059669]/65 group-hover:bg-[#047857]"
                      }`}
                    />
                  </div>
                  <strong className="block text-lg md:text-xl font-black tracking-tight text-[#022c22] mt-1.5">
                    {loading && kasList.length === 0
                      ? "..."
                      : `Rp ${val.toLocaleString("id-ID")}`}
                  </strong>
                  <span className="block text-[10px] font-semibold text-[#047857] mt-1">
                    {active ? "Menampilkan mutasi pos ini" : "Klik untuk filter mutasi"}
                  </span>
                </button>
              );
            })}
          </div>
          <p className="relative z-10 md:hidden text-[11px] font-semibold text-[#065f46]/85 text-center">
            Geser ke samping untuk melihat seluruh pos dana →
          </p>
        </div>

        {/* Tabel Mutasi Kas Publik & Sidebar */}
        <div id="mutasi" className="scroll-mt-24 grid grid-cols-1 lg:grid-cols-3 gap-8">
          <div className="lg:col-span-2 bg-white p-4 sm:p-6 md:p-8 rounded-3xl shadow-sm border border-slate-200 space-y-5">
            <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center gap-2">
              <div>
                <h3 className="font-extrabold text-lg text-[#0b1c30]">Mutasi Kas Terbaru</h3>
                <p className="text-xs text-slate-500">
                  Daftar transaksi kas masuk dan keluar masjid.
                </p>
              </div>
              <div className="flex items-center gap-2 self-start sm:self-auto">
                <KasQrisShareActions
                  mode="kas"
                  namaMasjid={namaMasjidHeader}
                  saldoAkhir={hasAnyMutasiFilter ? filteredSummary.net : saldoBersih}
                  kasMasuk={hasAnyMutasiFilter ? filteredSummary.masuk : totalMasuk}
                  kasKeluar={hasAnyMutasiFilter ? filteredSummary.keluar : totalKeluar}
                  saldoTunai={saldoTunai}
                  saldoBank={saldoBank}
                  periodeLabel={filterPeriodePublik !== "semua" ? filterPeriodePublik : ""}
                />
                {hasAnyMutasiFilter && (
                  <button
                    type="button"
                    onClick={() => {
                      setFilterMutasi("semua");
                      setFilterPosPublik("semua");
                      setFilterPeriodePublik("semua");
                      setSearchMutasi("");
                    }}
                    className="text-xs font-bold text-slate-600 hover:text-slate-900 bg-slate-100 px-2.5 py-1 rounded-full transition"
                  >
                    ✕ Reset
                  </button>
                )}
                <span className="text-xs font-semibold text-[#047857] bg-emerald-50 px-3 py-1 rounded-full border border-emerald-100">
                  {visibleKasList.length < filteredKasList.length
                    ? `${visibleKasList.length} dari ${filteredKasList.length} Transaksi`
                    : `${filteredKasList.length} Transaksi Ditampilkan`}
                </span>
              </div>
            </div>

            {filterPosPublik !== "semua" && (
              <div className="flex items-center justify-between gap-2 px-3.5 py-2 rounded-xl bg-emerald-50/90 border border-emerald-200 text-xs">
                <span className="text-emerald-900 font-medium">
                  Filter Pos Dana: <strong className="font-bold">{filterPosPublik}</strong>
                </span>
                <button
                  type="button"
                  onClick={() => setFilterPosPublik("semua")}
                  className="text-[11px] font-bold text-[#047857] hover:underline shrink-0"
                >
                  Tampilkan Semua Pos
                </button>
              </div>
            )}

            {/* Blok Filter Khusus — Biru Lebih Hidup & Tombol Berkedalaman Shadow */}
            <div className="rounded-2xl bg-gradient-to-br from-sky-200/95 via-blue-100/95 to-cyan-200/90 border border-sky-300 p-3.5 sm:p-4 shadow-[0_10px_26px_-6px_rgba(3,105,161,0.22),inset_0_1px_0_0_rgba(255,255,255,0.85)] space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10px] font-extrabold uppercase tracking-wider text-sky-950 bg-white px-2.5 py-0.5 rounded-full border border-sky-300/90 shadow-[0_3px_8px_-2px_rgba(2,132,199,0.2)]">
                  🔎 Filter &amp; Pencarian Mutasi Kas
                </span>
                {hasAnyMutasiFilter && (
                  <button
                    type="button"
                    onClick={() => {
                      setFilterMutasi("semua");
                      setFilterPosPublik("semua");
                      setFilterPeriodePublik("semua");
                      setSearchMutasi("");
                    }}
                    className="text-[11px] font-bold text-sky-900 hover:text-sky-950 bg-white/85 hover:bg-white px-2.5 py-0.5 rounded-lg border border-sky-300/80 shadow-2xs transition"
                  >
                    Reset semua filter
                  </button>
                )}
              </div>

              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                <div className="flex flex-wrap items-center gap-2">
                  {(
                    [
                      { id: "semua", label: "Semua" },
                      { id: "masuk", label: "Kas Masuk" },
                      { id: "keluar", label: "Kas Keluar" },
                      { id: "tunai", label: "Tunai / Brankas" },
                      { id: "qris", label: "Bank / QRIS" },
                      { id: "phbi", label: "PHBI" },
                    ] as { id: FilterMutasi; label: string }[]
                  ).map((tab) => {
                    const active = filterMutasi === tab.id;
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => setFilterMutasi(tab.id)}
                        className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all duration-150 border ${
                          active
                            ? "bg-gradient-to-b from-[#059669] to-[#047857] text-white border-[#065f46] shadow-[0_6px_14px_-2px_rgba(4,120,87,0.48),inset_0_1px_0_0_rgba(255,255,255,0.25)] -translate-y-0.5"
                            : "bg-white text-sky-950 border-sky-300/90 shadow-[0_4px_10px_-2px_rgba(2,132,199,0.24),0_2px_4px_-1px_rgba(15,23,42,0.08)] hover:bg-sky-50 hover:border-sky-400 hover:-translate-y-0.5 hover:shadow-[0_7px_14px_-2px_rgba(2,132,199,0.32)] active:translate-y-0 active:shadow-[0_2px_5px_-1px_rgba(2,132,199,0.2)]"
                        }`}
                      >
                        {tab.label}
                      </button>
                    );
                  })}
                </div>

                <div className="flex flex-wrap sm:flex-nowrap items-center gap-2">
                  {periodeKasOptions.length > 0 && (
                    <select
                      value={filterPeriodePublik}
                      onChange={(e) => setFilterPeriodePublik(e.target.value)}
                      aria-label="Filter periode mutasi kas"
                      className="px-3 py-1.5 rounded-xl bg-white border border-sky-300/90 text-xs font-bold text-sky-950 shadow-[0_4px_10px_-2px_rgba(2,132,199,0.22),0_2px_4px_-1px_rgba(15,23,42,0.06)] focus:outline-none focus:border-sky-500 focus:ring-2 focus:ring-sky-400/30"
                    >
                      <option value="semua">Semua Bulan</option>
                      {periodeKasOptions.map((per) => (
                        <option key={per} value={per}>
                          {per}
                        </option>
                      ))}
                    </select>
                  )}

                  <input
                    type="text"
                    value={searchMutasi}
                    onChange={(e) => setSearchMutasi(e.target.value)}
                    placeholder="Cari uraian / ID..."
                    className="w-full sm:w-44 px-3 py-1.5 rounded-xl bg-white border border-sky-300/90 text-xs text-slate-800 placeholder:text-sky-800/50 shadow-[0_4px_10px_-2px_rgba(2,132,199,0.22),0_2px_4px_-1px_rgba(15,23,42,0.06)] focus:outline-none focus:border-sky-500 focus:ring-2 focus:ring-sky-400/30"
                  />
                </div>
              </div>

              {/* Ringkasan Nilai Total Sesuai Filter Aktif */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-1">
                <div className="rounded-xl bg-white/95 border border-sky-300/80 px-3 py-2 shadow-[0_3px_8px_-2px_rgba(2,132,199,0.16)] flex sm:flex-col items-center sm:items-start justify-between gap-1">
                  <span className="text-[10px] font-bold uppercase tracking-wide text-sky-800">
                    {filteredSummary.headlineLabel}
                  </span>
                  <strong
                    className={`text-sm font-black tabular-nums ${
                      filterMutasi === "keluar"
                        ? "text-rose-700"
                        : filteredSummary.headlineValue < 0
                        ? "text-rose-700"
                        : "text-[#047857]"
                    }`}
                  >
                    {loading && kasList.length === 0
                      ? "..."
                      : `Rp ${filteredSummary.headlineValue.toLocaleString("id-ID")}`}
                  </strong>
                </div>

                <div className="rounded-xl bg-white/85 border border-sky-200/90 px-3 py-2 flex sm:flex-col items-center sm:items-start justify-between gap-1">
                  <span className="text-[10px] font-semibold uppercase tracking-wide text-slate-600">
                    Total Masuk ({filteredKasList.length} tx)
                  </span>
                  <strong className="text-xs sm:text-sm font-extrabold text-[#047857] tabular-nums">
                    {loading && kasList.length === 0
                      ? "..."
                      : `Rp ${filteredSummary.masuk.toLocaleString("id-ID")}`}
                  </strong>
                </div>

                <div className="rounded-xl bg-white/85 border border-sky-200/90 px-3 py-2 flex sm:flex-col items-center sm:items-start justify-between gap-1">
                  <span className="text-[10px] font-semibold uppercase tracking-wide text-slate-600">
                    Total Keluar ({filteredKasList.length} tx)
                  </span>
                  <strong className="text-xs sm:text-sm font-extrabold text-rose-700 tabular-nums">
                    {loading && kasList.length === 0
                      ? "..."
                      : `Rp ${filteredSummary.keluar.toLocaleString("id-ID")}`}
                  </strong>
                </div>
              </div>
            </div>

            {/* Tampilan Tabel Mutasi Kas Terbaru (Identik di HP & Desktop, 9 Kolom tanpa Aksi) */}
            <div className="space-y-2">
              <div className="overflow-x-auto max-h-[480px] overflow-y-auto rounded-2xl border border-slate-200 bg-white">
                <table className="w-full min-w-[920px] text-left text-xs text-slate-600">
                  <thead className="sticky top-0 z-10 bg-slate-50 text-slate-700 uppercase font-semibold border-b border-slate-200 shadow-[0_1px_0_0_rgba(226,232,240,1)]">
                    <tr>
                      <th className="p-3 bg-slate-50 whitespace-nowrap">ID Transaksi</th>
                      <th className="p-3 bg-slate-50 whitespace-nowrap">Tanggal</th>
                      <th className="p-3 bg-slate-50 whitespace-nowrap">Jenis</th>
                      <th className="p-3 bg-slate-50 whitespace-nowrap">Pos Dana</th>
                      <th className="p-3 bg-slate-50 whitespace-nowrap">Akun Kas</th>
                      <th className="p-3 bg-slate-50 min-w-[200px]">Keterangan / Uraian</th>
                      <th className="p-3 bg-slate-50 whitespace-nowrap">Nota</th>
                      <th className="p-3 bg-slate-50 text-right whitespace-nowrap">Nominal (Rp)</th>
                      <th className="p-3 bg-slate-50 whitespace-nowrap">Periode &amp; Buku</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {loading && kasList.length === 0 ? (
                      <tr>
                        <td colSpan={9} className="p-8 text-center text-slate-400">
                          Memuat data mutasi kas...
                        </td>
                      </tr>
                    ) : visibleKasList.length > 0 ? (
                      visibleKasList.map((item, idx) => {
                        const jenisNorm = normalizeJenisKas(item.jenis);
                        const isMasuk = jenisNorm === "Masuk";
                        const akunKas = resolveAkunKas(item);
                        const posDana = resolvePosDana(item);
                        const tglLabel = getItemDateDisplay(item);
                        const periodeLabel = resolvePeriodeKas(item) || "-";
                        const statusBuku =
                          String(item.status_buku || "OPEN").trim().toUpperCase() === "CLOSED"
                            ? "CLOSED"
                            : "OPEN";

                        return (
                          <tr
                            key={item.id_transaksi || item.id || `kas-${idx}`}
                            className="hover:bg-slate-50 transition"
                          >
                            <td className="p-3 font-mono font-semibold text-emerald-700 whitespace-nowrap">
                              {item.id_transaksi || item.id || "-"}
                            </td>
                            <td className="p-3 whitespace-nowrap font-medium text-slate-700">
                              {tglLabel}
                            </td>
                            <td className="p-3 whitespace-nowrap">
                              <span
                                className={`px-2.5 py-1 rounded-full font-semibold text-[10px] ${
                                  isMasuk
                                    ? "bg-emerald-100 text-emerald-800"
                                    : "bg-rose-100 text-rose-800"
                                }`}
                              >
                                {jenisNorm}
                              </span>
                            </td>
                            <td className="p-3 whitespace-nowrap">
                              <span className="font-semibold text-slate-700">{posDana}</span>
                            </td>
                            <td className="p-3 whitespace-nowrap">
                              <span
                                className={`px-2 py-0.5 rounded-md text-[10px] font-semibold ${
                                  akunKas === "Bank / QRIS"
                                    ? "bg-sky-50 text-sky-800 border border-sky-200"
                                    : "bg-amber-50 text-amber-800 border border-amber-200"
                                }`}
                              >
                                {akunKas}
                              </span>
                            </td>
                            <td className="p-3 min-w-[200px] max-w-[300px]">
                              <div className="font-medium text-slate-800 leading-snug">
                                {item.keterangan || "-"}
                              </div>
                            </td>
                            <td className="p-3 whitespace-nowrap">
                              {item.bukti_url ? (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setNotaFallbackIdx(0);
                                    setViewingNota({
                                      url: String(item.bukti_url),
                                      title: String(item.keterangan || "Bukti Nota"),
                                      id: String(item.id_transaksi || item.id || "-"),
                                    });
                                  }}
                                  className="px-2.5 py-1 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-[#047857] border border-emerald-200 text-[11px] font-semibold transition"
                                >
                                  🧾 Lihat Nota
                                </button>
                              ) : (
                                <span className="text-[11px] text-slate-400">-</span>
                              )}
                            </td>
                            <td
                              className={`p-3 text-right font-bold whitespace-nowrap ${
                                isMasuk ? "text-[#047857]" : "text-rose-700"
                              }`}
                            >
                              Rp {getItemNominal(item).toLocaleString("id-ID")}
                            </td>
                            <td className="p-3 whitespace-nowrap">
                              <div className="flex items-center gap-1.5">
                                <span className="font-mono text-[11px] text-slate-700">
                                  {periodeLabel}
                                </span>
                                <span
                                  className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                    statusBuku === "CLOSED"
                                      ? "bg-slate-800 text-white"
                                      : "bg-emerald-100 text-emerald-800"
                                  }`}
                                >
                                  {statusBuku}
                                </span>
                              </div>
                            </td>
                          </tr>
                        );
                      })
                    ) : (
                      <tr>
                        <td colSpan={9} className="p-8 text-center text-slate-400">
                          Belum ada data kas yang sesuai dengan filter ini.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
              <p className="md:hidden text-[11px] text-slate-500 text-center">
                Geser tabel ke kiri/kanan untuk melihat seluruh kolom, atau gulir atas/bawah di dalam kotak.
              </p>
            </div>

            {filteredKasList.length > 20 && (
              <div className="pt-2 flex flex-wrap items-center justify-center gap-2">
                {visibleKasList.length < filteredKasList.length ? (
                  <>
                    <button
                      type="button"
                      onClick={() => setVisibleMutasiCount((prev) => prev + 20)}
                      className="px-4 py-2 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-[#047857] border border-emerald-200 text-xs font-bold transition"
                    >
                      Muat Lebih Banyak (+
                      {Math.min(20, filteredKasList.length - visibleKasList.length)} dari{" "}
                      {filteredKasList.length - visibleKasList.length} tersisa)
                    </button>
                    <button
                      type="button"
                      onClick={() => setVisibleMutasiCount(filteredKasList.length)}
                      className="px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold transition"
                    >
                      Tampilkan Semua ({filteredKasList.length})
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    onClick={() => setVisibleMutasiCount(20)}
                    className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold transition"
                  >
                    Ringkas ke 20 Terbaru
                  </button>
                )}
              </div>
            )}
          </div>

          {/* Sidebar Samping (Rekening Bank, QRIS & Kajian) */}
          <div className="space-y-6">
            <div
              id="qris"
              className="scroll-mt-24 bg-white p-5 sm:p-6 rounded-3xl shadow-sm border border-slate-200 text-center space-y-3.5"
            >
              <h3 className="font-extrabold text-sm text-[#0b1c30]">💳 Transfer Bank &amp; QRIS</h3>
              <div className="flex justify-center">
  <KasQrisShareActions
    mode="qris"
    namaMasjid={namaMasjidHeader}
  />
</div>

              <div className="rounded-2xl bg-gradient-to-br from-[#059669] via-[#047857] to-[#065f46] border border-emerald-700/80 px-3.5 sm:px-4 py-4 text-white space-y-2.5 shadow-[0_10px_24px_-6px_rgba(6,78,59,0.32)]">
                <div className="flex justify-center">
                  <span className="text-[10px] font-extrabold uppercase tracking-wide text-emerald-50 bg-white/15 px-2.5 py-0.5 rounded-full border border-white/25">
                    BSI (BANK SYARIAH INDONESIA)
                  </span>
                </div>

                <div className="text-center space-y-1">
                  <div className="font-mono text-xl sm:text-2xl font-black tracking-widest text-white tabular-nums drop-shadow-2xs">
                    7309779368
                  </div>
                  <p className="text-[11px] font-bold tracking-wide text-emerald-100 uppercase">
                    A.N. MASJID BAITUL MUMININ
                  </p>
                </div>

                <div className="flex justify-center pt-0.5">
                  <button
                    type="button"
                    onClick={handleSalinRekening}
                    className="text-[11px] font-bold text-[#064e3b] hover:text-[#022c22] bg-emerald-50 hover:bg-white px-3.5 py-1 rounded-lg border border-white/80 transition shadow-2xs"
                  >
                    {copiedRek ? "✓ Tersalin" : "📋 Salin No. Rek"}
                  </button>
                </div>
              </div>

              <div className="rounded-2xl bg-slate-50/90 border border-slate-200/80 px-3.5 py-2.5 text-center space-y-0.5">
                <p className="font-serif text-xs sm:text-sm font-bold tracking-wide text-slate-900 uppercase">
                  MASJID BAITUL MUMININ
                </p>
                <div className="space-y-0.5 text-[11px] font-medium text-slate-600 tabular-nums">
                  <p>NMID : ID1025406969317</p>
                  <p>TID</p>
                </div>
              </div>

              <p className="text-[11px] leading-relaxed text-slate-500">
                Transfer ke rekening BSI atau scan QRIS di bawah ini untuk menyalurkan infak, donasi, maupun zakat.
              </p>

              <div className="w-48 h-48 mx-auto bg-slate-50 border-2 border-dashed border-slate-200 rounded-2xl flex items-center justify-center p-2 overflow-hidden shadow-inner">
                {profil.qris_url ? (
                  <img
                    src={profil.qris_url}
                    alt="QRIS Donasi Masjid Baitul Muminin"
                    className="w-full h-full object-contain"
                  />
                ) : (
                  <div className="text-xs text-slate-400 p-4">
                    QRIS belum diatur oleh admin di menu Profil.
                  </div>
                )}
              </div>

              <p className="text-[11px] leading-relaxed text-slate-500 bg-emerald-50/70 border border-emerald-100 rounded-xl p-2.5 text-left">
                Cantumkan berita/keterangan (misalnya{" "}
                <span className="font-mono font-semibold text-emerald-800">Infak</span>,{" "}
                <span className="font-mono font-semibold text-emerald-800">[ZAKAT FITRAH]</span>, atau{" "}
                <span className="font-mono font-semibold text-emerald-800">[ZAKAT MAAL]</span>) saat
                transfer/QRIS agar mudah dicatat takmir dengan label{" "}
                <span className="font-mono font-semibold text-emerald-800">[QRIS]</span> pada
                rekap mutasi kas.
              </p>
            </div>

            <div
              id="kajian"
              className="scroll-mt-24 bg-white p-6 rounded-3xl shadow-sm border border-slate-200 space-y-4"
            >
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-extrabold text-base text-[#0b1c30] flex items-center gap-2">
                  <span>📅</span> Agenda &amp; Jadwal Kajian
                </h3>
                {kajianList.length > 0 && (
                  <span className="text-[10px] font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-100">
                    {kajianList.length} Agenda
                  </span>
                )}
              </div>

              <div className="flex flex-row md:flex-col overflow-x-auto md:overflow-visible snap-x snap-mandatory gap-3 pb-2 md:pb-0 -mx-1 px-1 md:mx-0 md:px-0">
                {loading && kajianList.length === 0 ? (
                  <p className="text-xs text-slate-400 text-center py-4 w-full">
                    Memuat jadwal kajian...
                  </p>
                ) : kajianList.length > 0 ? (
                  kajianList.slice(0, 4).map((kajian, idx) => {
                    const fotoCount = splitRawFotoUrls(kajian).length;
                    const tglStr = kajian.tanggal ? String(kajian.tanggal).split("T")[0] : "Segera";

                    return (
                      <div
                        key={kajian.id_kajian || idx}
                        className="w-[82vw] max-w-[300px] md:w-auto md:max-w-none shrink-0 md:shrink snap-start p-4 rounded-2xl bg-emerald-50/50 border border-emerald-100 flex flex-col justify-between space-y-2"
                      >
                        <div className="space-y-2">
                          <div className="flex flex-wrap items-center justify-between gap-1.5">
                            <span className="text-[10px] font-bold text-[#047857] uppercase bg-emerald-100/70 px-2.5 py-0.5 rounded-md">
                              {tglStr} • {kajian.waktu || "Ba'da Isya"}
                            </span>
                            {fotoCount > 0 && (
                              <span className="text-[10px] font-bold text-emerald-800 bg-white px-2 py-0.5 rounded-full border border-emerald-200">
                                {fotoCount} Foto
                              </span>
                            )}
                          </div>

                          <h4 className="font-bold text-xs text-slate-900 leading-snug">
                            {kajian.tema || "Kajian Rutin"}
                          </h4>

                          <p className="text-[11px] text-slate-600">
                            Pemateri:{" "}
                            <span className="font-semibold">{kajian.pemateri || "Ustadz"}</span>
                          </p>

                          {kajian.tempat && (
                            <p className="text-[11px] text-slate-500">Tempat: {kajian.tempat}</p>
                          )}
                        </div>

                        <div className="pt-1 flex items-center justify-between border-t border-emerald-100/80">
                          <span className="text-[10px] font-mono text-slate-400">
                            {kajian.id_kajian || ""}
                          </span>
                          <button
                            type="button"
                            onClick={() => setSelectedKajian(kajian)}
                            className="inline-flex items-center gap-1 px-3 py-1 rounded-lg bg-[#047857] hover:bg-emerald-700 text-white text-[11px] font-semibold transition"
                          >
                            <span>Lihat Detail</span>
                            <span aria-hidden="true">→</span>
                          </button>
                        </div>
                      </div>
                    );
                  })
                ) : (
                  <p className="text-xs text-slate-400 text-center py-4 w-full">
                    Belum ada jadwal kajian.
                  </p>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Section Laporan Inventaris Publik (Transparansi Aset) */}
        <div id="inventaris-publik" className="scroll-mt-24">
          <InventarisPublikSection items={inventarisList} loading={loading} profil={profil} />
        </div>

        {/* Section Kalkulator Zakat Maal & Zakat Fitrah */}
        <div id="kalkulator-zakat" className="scroll-mt-24">
          <ZakatCalculatorSection />
        </div>

        {/* Section Baitul Mu'minin News */}
        <div id="berita-mbm" className="scroll-mt-24">
          <BaitulMumininNewsSection />
        </div>

        {/* Section PHBI Terdekat (Isra Mi'raj 1448 H) */}
        <div id="phbi-section" className="scroll-mt-24">
          <PhbiSection />
        </div>

        {/* Section Syi'ar & Informasi Masjid */}
        <div id="syiar-masjid" className="scroll-mt-24">
          <SyiarMasjidSection
            items={syiarItemsWithPhotos}
            namaMasjid={profil.nama_masjid || "Masjid Baitul Mu'minin"}
          />
        </div>
      </div>

      {/* Modal Jadwal Imsakiyah Sidoarjo & Program Ramadhan (Aktif sesuai saklar Admin) */}
      {imsakiyahAktif && (
        <ImsakiyahSidoarjoModal
          open={showImsakiyahModal}
          onClose={() => setShowImsakiyahModal(false)}
          jadwalBulanan={
            imsakiyahList.length > 0 ? imsakiyahList : DEFAULT_JADWAL_IMSAKIYAH_SIDOARJO
          }
          programRamadhan={normalizeProgramRamadhanList(profil?.program_ramadhan_json)}
          namaMasjid={namaMasjidHeader}
        />
      )}

      {/* Modal Detail Agenda & Dokumentasi Foto Kajian */}
      {selectedKajian && (
        <div
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto"
          onClick={() => setSelectedKajian(null)}
        >
          <div
            className="bg-white rounded-3xl max-w-2xl w-full p-6 shadow-2xl border border-slate-100 space-y-5 my-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-3.5">
              <div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="inline-block text-[10px] font-bold uppercase tracking-wider text-emerald-700 bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 rounded-full">
                    {selectedKajian.tanggal
                      ? String(selectedKajian.tanggal).split("T")[0]
                      : "Agenda Kajian"}
                  </span>
                  {selectedKajian.waktu && (
                    <span className="inline-block text-[10px] font-semibold text-slate-600 bg-slate-100 px-2.5 py-0.5 rounded-full">
                      {selectedKajian.waktu}
                    </span>
                  )}
                  {selectedKajian.id_kajian && (
                    <span className="font-mono text-[10px] font-bold text-slate-400">
                      {selectedKajian.id_kajian}
                    </span>
                  )}
                </div>
                <h3 className="text-lg font-extrabold text-[#0b1c30] mt-2">
                  {selectedKajian.tema || "Kajian Rutin"}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setSelectedKajian(null)}
                className="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-xs font-bold text-slate-700 shrink-0"
              >
                ✕ Tutup
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 rounded-2xl bg-slate-50 border border-slate-200/80 p-3.5 text-xs">
              <div>
                <span className="text-[10px] font-bold uppercase text-slate-400 block">
                  Pemateri / Ustadz
                </span>
                <span className="font-bold text-slate-800">
                  {selectedKajian.pemateri || "Ustadz"}
                </span>
              </div>
              <div>
                <span className="text-[10px] font-bold uppercase text-slate-400 block">
                  Tempat Pelaksanaan
                </span>
                <span className="font-semibold text-slate-800">
                  {selectedKajian.tempat || "Masjid Baitul Mu'minin"}
                </span>
              </div>
            </div>

            <div className="rounded-2xl bg-emerald-50/60 border border-emerald-100 p-4 space-y-1.5">
              <h4 className="text-[11px] font-extrabold uppercase tracking-wider text-emerald-800">
                Penjelasan Singkat Isi Kajian
              </h4>
              <p className="text-xs leading-relaxed text-slate-700 whitespace-pre-line">
                {getDeskripsiKajian(selectedKajian, namaMasjidHeader)}
              </p>
            </div>

            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-700">
                  Dokumentasi Kegiatan ({selectedKajianPhotos.length} Foto)
                </h4>
                {selectedKajianPhotos.length > 0 && (
                  <span className="text-[11px] text-slate-400">
                    Klik foto untuk memperbesar
                  </span>
                )}
              </div>

              {selectedKajianPhotos.length > 0 ? (
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                  {selectedKajianPhotos.map((photo, idx) => (
                    <button
                      key={photo.key}
                      type="button"
                      onClick={() =>
                        setZoomedPhoto({
                          url: photo.url,
                          judul: `${selectedKajian.tema || "Dokumentasi Kajian"} - Foto ${idx + 1}`,
                        })
                      }
                      className="h-32 rounded-2xl bg-slate-100 border border-slate-200 overflow-hidden block text-left group/img"
                    >
                      <img
                        src={photo.url}
                        alt={`${selectedKajian.tema || "Kajian"} - dokumentasi ${idx + 1}`}
                        className="w-full h-full object-cover group-hover/img:scale-[1.03] transition"
                        onError={() => handleKajianPhotoError(photo.key, photo.totalCandidates)}
                      />
                    </button>
                  ))}
                </div>
              ) : (
                <div className="rounded-2xl bg-slate-50 border border-slate-200/80 p-5 text-center text-xs text-slate-500">
                  Belum ada foto dokumentasi kegiatan yang dilampirkan untuk agenda ini.
                </div>
              )}
            </div>

            <div className="flex justify-end pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setSelectedKajian(null)}
                className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition"
              >
                Selesai
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Lihat Foto Nota Transaksi */}
      {viewingNota && (
        <div
          className="fixed inset-0 z-[60] bg-black/60 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setViewingNota(null)}
        >
          <div
            className="bg-white rounded-3xl max-w-lg w-full p-6 shadow-2xl border border-slate-100 text-slate-800 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-[11px] font-mono text-emerald-700 font-semibold">
                  ID: {viewingNota.id}
                </p>
                <h3 className="text-base font-bold text-[#0b1c30] truncate">
                  {viewingNota.title}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setViewingNota(null)}
                className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-600 text-xs font-semibold shrink-0"
              >
                ✕ Tutup
              </button>
            </div>

            {(() => {
              const candidates = buildPhotoCandidates(viewingNota.url);
              const activeUrl = candidates[notaFallbackIdx] || viewingNota.url;
              return (
                <>
                  <div className="rounded-2xl bg-slate-50 border border-slate-200 p-2 max-h-[65vh] overflow-auto flex items-center justify-center">
                    <img
                      src={activeUrl}
                      alt={`Bukti Nota ${viewingNota.title}`}
                      className="max-w-full h-auto rounded-xl object-contain"
                      onError={() => {
                        if (notaFallbackIdx + 1 < candidates.length) {
                          setNotaFallbackIdx((prev) => prev + 1);
                        }
                      }}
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
                </>
              );
            })()}
          </div>
        </div>
      )}

      {/* Lightbox Foto Dokumentasi */}
      {zoomedPhoto && (
        <div
          className="fixed inset-0 z-[60] bg-black/80 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setZoomedPhoto(null)}
        >
          <div
            className="bg-white rounded-3xl max-w-2xl w-full p-5 shadow-2xl space-y-3"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-3">
              <h4 className="text-sm font-extrabold text-slate-900 truncate">
                {zoomedPhoto.judul}
              </h4>
              <button
                type="button"
                onClick={() => setZoomedPhoto(null)}
                className="px-3 py-1 rounded-xl bg-slate-100 hover:bg-slate-200 text-xs font-bold text-slate-700"
              >
                ✕ Tutup
              </button>
            </div>
            <div className="rounded-2xl bg-slate-100 overflow-hidden max-h-[70vh] flex items-center justify-center">
              <img
                src={zoomedPhoto.url}
                alt={zoomedPhoto.judul}
                className="max-w-full max-h-[70vh] object-contain"
              />
            </div>
          </div>
        </div>
      )}

      {/* Footer Publik */}
      <footer className="mt-16 border-t border-slate-200 bg-white py-6 text-center text-xs text-slate-500">
        <p>
          © 2026 {profil.nama_masjid || "Masjid Baitul Mu'minin"} • Powered by Imaroh SaaS (Kalibu ID)
        </p>
      </footer>

      {/* Tombol Panah ke Atas Melayang */}
      {showScrollTop && (
        <button
          type="button"
          onClick={handleScrollToTop}
          aria-label="Kembali ke atas halaman"
          title="Kembali ke atas"
          className="fixed bottom-20 right-4 md:bottom-24 md:right-8 z-40 w-11 h-11 rounded-full bg-gradient-to-b from-[#059669] to-[#022c22] hover:from-[#047857] hover:to-[#011f18] text-amber-300 border border-amber-300/60 shadow-[0_10px_24px_-4px_rgba(2,44,34,0.65)] flex items-center justify-center text-lg font-black transition-all duration-200 hover:-translate-y-0.5 active:translate-y-0"
        >
          ↑
        </button>
      )}

      {/* Floating Dock Navigasi Melayang */}
      <nav
        aria-label="Navigasi cepat portal masjid"
        className="fixed bottom-3 inset-x-0 z-40 mx-auto w-[calc(100%-1.25rem)] max-w-2xl rounded-2xl bg-gradient-to-r from-[#022c22]/95 via-[#064e3b]/95 to-[#022c22]/95 backdrop-blur-md border border-emerald-500/40 px-1.5 py-1.5 shadow-[0_14px_32px_-8px_rgba(2,44,34,0.75)] flex items-center justify-between gap-1 text-[10px] sm:text-[11px] font-bold text-emerald-100"
      >
        <a
          href="#ringkasan-kas"
          className="flex-1 flex flex-col items-center justify-center py-1 px-1 rounded-xl hover:bg-white/10 hover:text-amber-300 transition min-w-0"
        >
          <span className="text-sm leading-none">🕌</span>
          <span className="mt-0.5 truncate">Kas</span>
        </a>
        <a
          href="#qris"
          className="flex-1 flex flex-col items-center justify-center py-1 px-1 rounded-xl bg-amber-400/20 hover:bg-amber-400/30 text-amber-200 border border-amber-300/30 transition min-w-0"
        >
          <span className="text-sm leading-none">💳</span>
          <span className="mt-0.5 truncate">QRIS</span>
        </a>
        <a
          href="#inventaris-publik"
          className="flex-1 flex flex-col items-center justify-center py-1 px-1 rounded-xl hover:bg-white/10 hover:text-amber-300 transition min-w-0"
        >
          <span className="text-sm leading-none">📦</span>
          <span className="mt-0.5 truncate">Inventaris</span>
        </a>
        <a
          href="#berita-mbm"
          className="flex-1 flex flex-col items-center justify-center py-1 px-1 rounded-xl hover:bg-white/10 hover:text-amber-300 transition min-w-0"
        >
          <span className="text-sm leading-none">📰</span>
          <span className="mt-0.5 truncate">News</span>
        </a>
        <a
          href="#phbi-section"
          className="flex-1 flex flex-col items-center justify-center py-1 px-1 rounded-xl hover:bg-white/10 hover:text-amber-300 transition min-w-0"
        >
          <span className="text-sm leading-none">🌙</span>
          <span className="mt-0.5 truncate">PHBI</span>
        </a>
        <a
          href="#syiar-masjid"
          className="flex-1 flex flex-col items-center justify-center py-1 px-1 rounded-xl hover:bg-white/10 hover:text-amber-300 transition min-w-0"
        >
          <span className="text-sm leading-none">📡</span>
          <span className="mt-0.5 truncate">Syi&apos;ar</span>
        </a>
        <a
          href="#kalkulator-zakat"
          className="flex-1 flex flex-col items-center justify-center py-1 px-1 rounded-xl hover:bg-white/10 hover:text-amber-300 transition min-w-0"
        >
          <span className="text-sm leading-none">🧮</span>
          <span className="mt-0.5 truncate">Zakat</span>
        </a>
      </nav>
    </main>
  );
}
