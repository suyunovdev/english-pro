import type { Metadata, Viewport } from "next";
import "./globals.css";
import { AppProvider } from "@/lib/app";

export const metadata: Metadata = {
  title: "NAVI English Pro",
  description: "Ingliz tili: lug‘at, grammatika, tinglash — moslashuvchan kunlik reja bilan",
};

export const viewport: Viewport = { width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="uz">
      <body className="min-h-screen antialiased">
        <AppProvider>{children}</AppProvider>
      </body>
    </html>
  );
}
