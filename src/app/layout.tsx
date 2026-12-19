import type { Metadata, Viewport } from "next";
import { Hanken_Grotesk } from "next/font/google";
import "./globals.css";

const hankenGrotesk = Hanken_Grotesk({
  subsets: ["latin"],
  variable: "--font-app",
  display: "swap",
});

export const metadata: Metadata = {
  title: "World Model Intelligence Dashboard",
  description:
    "Client-side intelligence dashboard mapping the global world models landscape — companies with tiers, technology categories, geography, market signals and venture scouting. Static data, no backend.",
  robots: { index: true, follow: true },
  icons: {
    icon: [
      {
        url:
          "data:image/svg+xml," +
          encodeURIComponent(
            '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" rx="7" fill="#4f46e5"/><circle cx="16" cy="16" r="7" fill="none" stroke="#c7d2fe" stroke-width="2.5"/><circle cx="16" cy="16" r="2.5" fill="#e0e7ff"/><path d="M16 4v5M16 23v5M4 16h5M23 16h5" stroke="#818cf8" stroke-width="2"/></svg>',
          ),
      },
    ],
  },
};

export const viewport: Viewport = {
  themeColor: "#09090b",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${hankenGrotesk.variable}`}>
      <body className="min-h-screen bg-zinc-950 text-zinc-200 antialiased">{children}</body>
    </html>
  );
}
