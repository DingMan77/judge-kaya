import type { Metadata } from "next";
import { Bricolage_Grotesque, DM_Sans } from "next/font/google";
import "./globals.css";

const bricolage = Bricolage_Grotesque({
  subsets: ["latin"],
  weight: ["700", "800"],
  variable: "--font-display",
});

const dmSans = DM_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "700"],
  variable: "--font-body",
});

export const metadata: Metadata = {
  title: "Judge Kaya - Fair & Playful Everyday Mediator",
  description:
    "Settle everyday debates fairly with voice, evidence screenshots, objective 4-axis scoring, and swapped-order debiasing powered by Gemini 4.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={`${bricolage.variable} ${dmSans.variable} scroll-smooth`}>
      <body className="min-h-screen overflow-x-hidden antialiased selection:bg-[#ffc531] selection:text-[#17140d]">
        {children}
      </body>
    </html>
  );
}
