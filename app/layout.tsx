import type { Metadata } from "next";
import "./globals.css";
import "./glass-theme.css";
import SkyBackground from "@/components/SkyBackground";
import AuthGate from "@/components/AuthGate";

export const metadata: Metadata = {
  metadataBase: new URL("https://ecg.codebluebank.com"),
  title: "Code Blue — ECG",
  description: "Hybrid ECG Diagnostic Engine, Interactive 3D Heart Auscultation, Live ECG Rhythms, Murmurs, and Breath Sounds Lab.",
  openGraph: {
    title: "Code Blue — ECG",
    description: "Hybrid ECG Diagnostic Engine, Interactive 3D Heart Auscultation, Live ECG Rhythms, Murmurs, and Breath Sounds Lab.",
    url: "https://ecg.codebluebank.com",
    siteName: "Code Blue — ECG",
    type: "website",
    images: [
      {
        url: "/og-image.jpg",
        width: 1200,
        height: 630,
        alt: "Code Blue — Hybrid ECG Diagnostic Engine & 3D Auscultation Lab",
        type: "image/jpeg",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "Code Blue — ECG",
    description: "Hybrid ECG Diagnostic Engine, Interactive 3D Heart Auscultation, Live ECG Rhythms, Murmurs, and Breath Sounds Lab.",
    images: ["/og-image.jpg"],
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
        <script
          dangerouslySetInnerHTML={{
            __html: `(function(){try{var s=localStorage.getItem('codeblue_theme');var t=(s==='light'||s==='dark')?s:'dark';var r=document.documentElement;r.dataset.theme=t;if(t==='dark')r.classList.add('dark');else r.classList.remove('dark');}catch(e){}})();`,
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
