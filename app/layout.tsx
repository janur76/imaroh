import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  metadataBase: new URL("https://imaroh.kalibu.id"),
  title: {
    default: "Imaroh — Portal Resmi Masjid Baitul Mu'minin",
    template: "%s | Imaroh — Masjid Baitul Mu'minin",
  },
  description:
    "Portal transparansi kas masjid, jadwal kajian, kabar kegiatan, dan informasi resmi Masjid Baitul Mu'minin.",
  applicationName: "Imaroh",
  openGraph: {
    type: "website",
    locale: "id_ID",
    siteName: "Masjid Baitul Mu'minin",
    title: "Imaroh — Portal Resmi Masjid Baitul Mu'minin",
    description:
      "Portal transparansi kas masjid, jadwal kajian, kabar kegiatan, dan informasi resmi Masjid Baitul Mu'minin.",
    images: [
      {
        url: "/poster-zakat.jpg",
        width: 1200,
        height: 1200,
        alt: "Poster Saatnya Berzakat — Masjid Baitul Mu'minin",
      },
      {
        url: "/mbm_news.jpg",
        width: 1080,
        height: 1350,
        alt: "Masjid Baitul Mu'minin — Citra Mandiri Regency",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "Imaroh — Portal Resmi Masjid Baitul Mu'minin",
    description:
      "Portal transparansi kas masjid, jadwal kajian, kabar kegiatan, dan informasi resmi Masjid Baitul Mu'minin.",
    images: ["/poster-zakat.jpg", "/mbm_news.jpg"],
  },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="id"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
