import type { Metadata } from "next";
import { IBM_Plex_Mono, IBM_Plex_Sans, Noto_Kufi_Arabic, Noto_Sans_Arabic } from "next/font/google";
import "./globals.css";

const arabic = Noto_Sans_Arabic({ variable: "--font-arabic", subsets: ["arabic"], weight: ["400", "500", "600", "700"] });
const kufi = Noto_Kufi_Arabic({ variable: "--font-kufi", subsets: ["arabic"], weight: ["500", "600", "700"] });
const latin = IBM_Plex_Sans({ variable: "--font-latin", subsets: ["latin"], weight: ["400", "500", "600", "700"] });
const mono = IBM_Plex_Mono({ variable: "--font-mono-latin", subsets: ["latin"], weight: ["500", "600"] });

export const metadata: Metadata = {
  title: "حلول الأسنان | Dental Solutions",
  description: "حلول الأسنان للاستشارات وتطوير الأعمال: تجهيز مراكز الأسنان والمجمعات الطبية لاعتماد سباهي",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="ar" dir="rtl" className={`${arabic.variable} ${kufi.variable} ${latin.variable} ${mono.variable} h-full antialiased`}>
      <body className="min-h-full">{children}</body>
    </html>
  );
}
