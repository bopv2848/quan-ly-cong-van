import type { Metadata } from "next";
import { Be_Vietnam_Pro } from "next/font/google";
import { Toaster } from "sonner";
import "./globals.css";

const beVietnamPro = Be_Vietnam_Pro({
  subsets: ["latin", "vietnamese"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-be-vietnam-pro",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Điều hành công văn — Trường THCS Tân Hải",
  description:
    "Hệ thống quản lý công văn đến, điều hành giao việc và kiểm soát công văn đi chuẩn Nghị định 30/2020/NĐ-CP cho Trường THCS Tân Hải.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="vi"
      suppressHydrationWarning
      className={beVietnamPro.variable}
    >
      <body className="min-h-screen bg-surface text-slate-900 antialiased">
        {children}
        <Toaster position="top-right" richColors closeButton />
      </body>
    </html>
  );
}
