import type { Metadata } from "next";
import { Inter, IBM_Plex_Mono } from "next/font/google";
import "./globals.css";
import { Toaster } from "@/components/ui/sonner";
import { ThemeProvider } from "@/components/providers/ThemeProvider";

const inter = Inter({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  variable: "--font-inter",
  display: "swap",
});

const ibmPlexMono = IBM_Plex_Mono({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  variable: "--font-ibm-plex-mono",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Forecaster — Route Weather & Wind Index | Filipp Shamshin",
  description:
    "Time-aligned GPX route weather workstation for endurance cycling and mountain routes. Compare ECMWF, GFS, ICON, and Météo-France models with aerodynamic headwind analysis, climb-adjusted ETAs, and daylight checks.",
  keywords: [
    "weather",
    "GPX",
    "cycling",
    "gravel",
    "bikepacking",
    "route weather",
    "forecast",
    "ECMWF",
    "headwind",
  ],
  authors: [{ name: "Filipp Shamshin" }],
  manifest: "/manifest.json",
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "Forecaster",
  },
  formatDetection: {
    telephone: false,
  },
  openGraph: {
    type: "website",
    siteName: "Forecaster",
    title: "Forecaster — Route Weather & Wind Index",
    description:
      "Time-aligned GPX route weather workstation with multi-model consensus, aerodynamic wind vectors, and rider kit briefs.",
  },
  twitter: {
    card: "summary_large_image",
    title: "Forecaster — Route Weather & Wind Index",
    description:
      "Time-aligned GPX route weather workstation with multi-model consensus, aerodynamic wind vectors, and rider kit briefs.",
  },
};

export const viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f4f1ea" },
    { media: "(prefers-color-scheme: dark)", color: "#111110" },
  ],
};

// Synchronizes theme before first paint using the same localStorage('color-scheme') key as portfolio-2026
const themeInitScript = `
(function() {
  try {
    var saved = localStorage.getItem('color-scheme');
    var root = document.documentElement;
    var meta = document.querySelector('meta[name="color-scheme"]');
    if (saved === 'dark' || saved === 'light') {
      if (meta) meta.setAttribute('content', saved);
      root.dataset.theme = saved;
      root.classList.toggle('dark', saved === 'dark');
    } else {
      var prefersDark = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
      root.dataset.theme = prefersDark ? 'dark' : 'light';
      root.classList.toggle('dark', prefersDark);
    }
  } catch (e) {}
})();
`;

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={`${inter.variable} ${ibmPlexMono.variable}`}
    >
      <head>
        <meta name="color-scheme" content="light dark" />
        <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
        <link rel="icon" href="/icon.svg" type="image/svg+xml" />
        <link rel="apple-touch-icon" href="/icon.svg" />
        <meta name="mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-capable" content="yes" />
      </head>
      <body className="font-sans antialiased min-h-screen bg-[var(--bg)] text-[var(--ink)] selection:bg-[var(--accent)] selection:text-white">
        <ThemeProvider>
          <div className="relative flex min-h-screen flex-col bg-[var(--bg)]">
            <main className="flex-1">{children}</main>
          </div>
          <Toaster />
          <div id="sr-live-region" aria-live="polite" aria-atomic="true" className="sr-only" />
        </ThemeProvider>
      </body>
    </html>
  );
}
