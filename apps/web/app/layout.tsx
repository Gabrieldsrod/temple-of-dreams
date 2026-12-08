import type { Metadata } from "next";
import {
  Forum,
  IBM_Plex_Mono,
  IBM_Plex_Sans,
  Spectral,
} from "next/font/google";
import "./globals.css";

const forum = Forum({
  variable: "--font-forum",
  subsets: ["latin"],
  weight: "400",
});

const spectral = Spectral({
  variable: "--font-spectral",
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  style: ["normal", "italic"],
});

const ibmPlexSans = IBM_Plex_Sans({
  variable: "--font-ibm-plex-sans",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
});

const ibmPlexMono = IBM_Plex_Mono({
  variable: "--font-ibm-plex-mono",
  subsets: ["latin"],
  weight: ["400", "500", "600"],
});

export const metadata: Metadata = {
  title: "Temple of Dreams — RPG de Mesa Solo com Mestre IA",
  description:
    "RPG de mesa solo com prosa literária do Mestre IA e motor determinístico D&D 2024.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="pt-BR"
      className={`${forum.variable} ${spectral.variable} ${ibmPlexSans.variable} ${ibmPlexMono.variable} dark h-full antialiased`}
    >
      <body className="min-h-full flex flex-col bg-surface text-on-surface font-body selection:bg-primary/30 selection:text-on-surface">
        {children}
      </body>
    </html>
  );
}
