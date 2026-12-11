import type { Metadata, Viewport } from "next";
import { Inter } from "next/font/google";
import { cookies } from "next/headers";
import { AppUpdate } from "@/components/app-update";
import { ServiceWorker } from "@/components/sw";
import { ToastProvider } from "@/components/toast";
import "./globals.css";

const inter = Inter({
  subsets: ["latin"],
  display: "swap",
  variable: "--font-inter",
});

export const metadata: Metadata = {
  title: { default: "Wearwhile", template: "%s · Wearwhile" },
  description: "Wearwhile books, stock, and photo upload.",
  applicationName: "Wearwhile",
  manifest: "/manifest.webmanifest",
  icons: {
    icon: [
      { url: "/icons/favicon-32.png", sizes: "32x32", type: "image/png" },
      { url: "/favicon.ico" },
    ],
    apple: [{ url: "/icons/apple-touch-icon.png", sizes: "180x180" }],
  },
  appleWebApp: { capable: true, title: "Wearwhile", statusBarStyle: "default" },
  robots: { index: false, follow: false },
};

export async function generateViewport(): Promise<Viewport> {
  const jar = await cookies();
  const dark = jar.get("ww_theme")?.value === "dark";
  return {
    themeColor: dark ? "#0E0F12" : "#F3F1EC",
    width: "device-width",
    initialScale: 1,
    viewportFit: "cover",
    colorScheme: dark ? "dark" : "light",
  };
}

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const jar = await cookies();
  const dark = jar.get("ww_theme")?.value === "dark";
  const collapsed = jar.get("ww_sidebar")?.value === "collapsed";
  const htmlClass = [inter.variable, "font-sans", dark ? "dark" : "", collapsed ? "sidebar-collapsed" : ""]
    .filter(Boolean)
    .join(" ");

  return (
    <html lang="en-GB" className={htmlClass} suppressHydrationWarning>
      <body className="min-h-dvh bg-bg text-ink antialiased">
        <ToastProvider>
          {children}
          <ServiceWorker />
          <AppUpdate />
        </ToastProvider>
      </body>
    </html>
  );
}
