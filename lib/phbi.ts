export interface PhbiAgendaRecord {
  id?: string;
  slug: string;
  label_atas: string;
  badge_tanggal: string;
  tag_peringatan: string;
  tag_lokasi: string;
  judul: string;
  deskripsi: string;
  poster_url: string;
  waktu_utama: string;
  waktu_catatan: string;
  lokasi_utama: string;
  lokasi_catatan: string;
  label_kas: string;
  catatan_dana: string;
  urutan: number;
  tampil_publik: boolean;
}

export const DEFAULT_PHBI_AGENDAS: PhbiAgendaRecord[] = [
  {
    slug: "isra-miraj-1448h",
    label_atas: "Syiar Masjid Baitul Mu'minin",
    badge_tanggal: "27 Rajab 1448 H • Januari 2027",
    tag_peringatan: "Isra Mi'raj 1448 H",
    tag_lokasi: "Citra Mandiri Regency",
    judul: "Peringatan Isra Mi'raj Nabi Muhammad SAW",
    deskripsi:
      "Mari hadiri dan syiarkan peringatan Isra Mi'raj 27 Rajab 1448 H (Januari 2027) bersama jamaah Masjid Baitul Mu'minin Citra Mandiri Regency. Semoga di hari yang penuh hikmah ini kita selalu dirahmati dan selalu berada dalam lindungan-Nya.",
    poster_url: "/phbi_isra.jpg",
    waktu_utama: "Januari 2027 (27 Rajab 1448 H)",
    waktu_catatan: "Jadwal rinci mengikuti penetapan takmir",
    lokasi_utama: "Masjid Baitul Mu'minin",
    lokasi_catatan: "Citra Mandiri Regency • Baitul Mu'minin Young",
    label_kas: "[PHBI - Isra Mi'raj]",
    catatan_dana:
      "Seluruh pemasukan dan pembiayaan acara dicatat pada mutasi kas dengan label [PHBI - Isra Mi'raj] agar saldo kas operasional utama tetap bersih dan mudah ditelusuri.",
    urutan: 1,
    tampil_publik: true,
  },
];
