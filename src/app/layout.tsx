import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Hệ thống AI Agent Chẩn đoán Biên lợi nhuận — Công ty bán lẻ Minh Quang",
  description: "Executive BI Dashboard & AI Margin Diagnostic Agent — Công ty bán lẻ Minh Quang",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="vi">
      <body className="bg-slate-50 text-slate-900 antialiased">{children}</body>
    </html>
  );
}
