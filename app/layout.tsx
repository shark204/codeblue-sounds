import type { Metadata } from "next";
import "./globals.css";
import "./glass-theme.css";
import SkyBackground from "@/components/SkyBackground";
import AuthGate from "@/components/AuthGate";

export const metadata: Metadata = {
  metadataBase: new URL("https://ecg.codebluebank.com"),
  title: "Code Blue — ECG",
  description: "Hybrid ECG Diagnostic Engine, Interactive 3D Heart Auscultation, Live ECG Rhythms, Murmurs, and Breath Sounds Lab.",
  manifest: "/manifest.json",
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "Code Blue ECG",
  },
  icons: {
    icon: [
      { url: "/favicon.ico", sizes: "any" },
      { url: "/favicon-16x16.png", sizes: "16x16", type: "image/png" },
      { url: "/favicon-32x32.png", sizes: "32x32", type: "image/png" },
      { url: "/favicon-48x48.png", sizes: "48x48", type: "image/png" },
    ],
    shortcut: "/favicon.ico",
    apple: [{ url: "/apple-touch-icon.png", sizes: "180x180", type: "image/png" }],
  },
  openGraph: {
    title: "Code Blue — ECG",
    description: "Hybrid ECG Diagnostic Engine, Interactive 3D Heart Auscultation, Live ECG Rhythms, Murmurs, and Breath Sounds Lab.",
    url: "https://ecg.codebluebank.com",
    siteName: "Code Blue — ECG",
    type: "website",
    images: [
      {
        url: "/og-image-1200x630.png",
        width: 1200,
        height: 630,
        alt: "Code Blue — AI ECG & Clinical Sound Diagnostic Engine",
        type: "image/png",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "Code Blue — ECG",
    description: "Hybrid ECG Diagnostic Engine, Interactive 3D Heart Auscultation, Live ECG Rhythms, Murmurs, and Breath Sounds Lab.",
    images: ["/og-image-1200x630.png"],
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  const Sky = SkyBackground as any;
  return (
    <html
      lang="en"
      data-theme="dark"
      className="dark"
      suppressHydrationWarning
      style={{
        "--font-inter": "'Inter', system-ui, -apple-system, sans-serif",
        "--font-cairo": "'Cairo', system-ui, -apple-system, sans-serif",
        "--font-orbitron": "'Orbitron', sans-serif",
      } as React.CSSProperties}
    >
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          rel="stylesheet"
          href="https://fonts.googleapis.com/css2?family=Cairo:wght@400..900&family=DM+Sans:wght@400..700&family=IBM+Plex+Mono:wght@400;500;600&family=IBM+Plex+Sans+Arabic:wght@400;500;600;700&family=Inter:wght@400..900&family=Plus+Jakarta+Sans:wght@400..700&display=swap"
        />
        <style
          dangerouslySetInnerHTML={{
            __html: `html[data-cb-pending="1"] .cb-glass{opacity:0!important}.cb-glass{transition:opacity 90ms ease-out}`,
          }}
        />
        <script
          dangerouslySetInnerHTML={{
            __html: `(function(){try{var r=document.documentElement;var s=localStorage.getItem('codeblue_theme');var t=(s==='light'||s==='dark')?s:'dark';r.dataset.theme=t;r.classList.toggle('dark',t==='dark');r.classList.toggle('light',t==='light');var l=localStorage.getItem('cb_locale')||localStorage.getItem('codeblue_lang');if(l==='ar'||l==='en'){r.dataset.locale=l;r.lang=l;}if(t==='light'||l==='ar'){r.setAttribute('data-cb-pending','1');setTimeout(function(){r.removeAttribute('data-cb-pending');},280);}}catch(e){}})();`,
          }}
        />
      </head>
      <body className="min-h-screen bg-transparent text-slate-100 antialiased overflow-hidden" suppressHydrationWarning>
        <Sky governorate="القاهرة" showSwitcher={false} />
        <div className="cb-glass" style={{ position: "relative", zIndex: 1 }}>
          <AuthGate>{children}</AuthGate>
        </div>
      </body>
    </html>
  );
}
