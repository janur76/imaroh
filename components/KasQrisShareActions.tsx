"use client";

import { useState } from "react";

interface KasQrisShareActionsProps {
  mode: "kas" | "qris";
  namaMasjid: string;
  saldoAkhir?: number;
  kasMasuk?: number;
  kasKeluar?: number;
  saldoTunai?: number;
  saldoBank?: number;
  periodeLabel?: string;
}

export default function KasQrisShareActions({
  mode,
  namaMasjid,
  saldoAkhir = 0,
  kasMasuk = 0,
  kasKeluar = 0,
  saldoTunai = 0,
  saldoBank = 0,
  periodeLabel = "",
}: KasQrisShareActionsProps) {
  const [copied, setCopied] = useState(false);

  const origin =
    typeof window !== "undefined" && window.location.origin
      ? window.location.origin
      : "https://imaroh.kalibu.id";

  const targetUrl =
    mode === "kas" ? `${origin}/#ringkasan-kas` : `${origin}/#qris`;

  const shareText =
    mode === "kas"
      ? [
          `📊 *LAPORAN KAS MASJID* — ${namaMasjid}`,
          periodeLabel ? `Periode: *${periodeLabel}*` : "",
          `• Saldo Kas Bersih: *Rp ${saldoAkhir.toLocaleString("id-ID")}*`,
          `• Kas Masuk: Rp ${kasMasuk.toLocaleString("id-ID")}`,
          `• Kas Keluar: Rp ${kasKeluar.toLocaleString("id-ID")}`,
          `• Rincian: Tunai Rp ${saldoTunai.toLocaleString("id-ID")} | Bank/QRIS Rp ${saldoBank.toLocaleString("id-ID")}`,
          `Cek mutasi & laporan lengkap: ${targetUrl}`,
        ]
          .filter(Boolean)
          .join("\n")
      : [
          `🕌 *INFAK, DONASI & ZAKAT* — ${namaMasjid}`,
          `Salurkan melalui transfer atau scan QRIS resmi masjid:`,
          `• Bank BSI: *7309779368* a.n. *Masjid Baitul Muminin*`,
          `• QRIS NMID: *ID1025406969317*`,
          `Info QRIS & rekening: ${targetUrl}`,
        ]
          .filter(Boolean)
          .join("\n");

  const waHref = `https://wa.me/?text=${encodeURIComponent(shareText)}`;

  const handleCopyText = async () => {
    try {
      await navigator.clipboard.writeText(shareText);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      alert("Gagal menyalin teks ke clipboard.");
    }
  };

  return (
    <div className="print:hidden flex flex-wrap items-center gap-2">
      <a
        href={waHref}
        target="_blank"
        rel="noopener noreferrer"
        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition shadow-xs"
      >
        <span>📲</span>
        <span>{mode === "kas" ? "Share Kas ke WA" : "Share QRIS ke WA"}</span>
      </a>

      <button
        type="button"
        onClick={handleCopyText}
        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white/90 hover:bg-white text-slate-800 border border-slate-300 text-xs font-semibold transition"
      >
        <span>{copied ? "✓ Tersalin" : "📋 Salin Teks"}</span>
      </button>
    </div>
  );
}
