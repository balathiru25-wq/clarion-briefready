import type { Metadata, Viewport } from "next";
import { Archivo, Schibsted_Grotesk, Source_Serif_4 } from "next/font/google";
import { THEME_SCRIPT } from "@/lib/store/theme-script";
import "./globals.css";

const display = Archivo({ variable: "--font-archivo", subsets: ["latin"], axes: ["wdth"] });
const sans = Schibsted_Grotesk({ variable: "--font-schibsted", subsets: ["latin"] });
const serif = Source_Serif_4({ variable: "--font-source-serif", subsets: ["latin"], preload: false });

const description = "Turn messy client messages into clear questions, agreed requirements and a project brief backed by the client's own words. By Team Clarion.";
export const metadata: Metadata = {
  title: "Brief Ready",
  description,
  openGraph: { title: "Brief Ready", description, siteName: "Brief Ready", type: "website" },
  twitter: { card: "summary_large_image" },
};
export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  interactiveWidget: "resizes-content",
  viewportFit: "cover",
  themeColor: "#f2f7ef",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${display.variable} ${sans.variable} ${serif.variable} antialiased`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
      </head>
      <body>{children}</body>
    </html>
  );
}
