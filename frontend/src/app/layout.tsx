import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "DataHarvest | Visual Web Scraper",
  description: "A powerful visual web scraping tool with Playwright and BeautifulSoup4 - Extract products, images, and data from any website with ease.",
  keywords: ["web scraper", "data extraction", "playwright", "beautifulsoup", "product scraper"],
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="dark">
      <body className="antialiased bg-dark-950 min-h-screen text-slate-200 selection:bg-primary-500/30 selection:text-white">
        {children}
      </body>
    </html>
  );
}
