import type { Metadata } from "next";
import {
  Cormorant_Garamond,
  Jost,
  Noto_Sans_Georgian,
  Noto_Serif_Georgian,
} from "next/font/google";
import "../globals.css";

const cormorant = Cormorant_Garamond({
  subsets: ["latin", "cyrillic"],
  weight: ["300", "400", "500", "600"],
  style: ["normal", "italic"],
  variable: "--font-cormorant",
  display: "swap",
});

const jost = Jost({
  subsets: ["latin", "cyrillic"],
  weight: ["300", "400", "500"],
  variable: "--font-jost",
  display: "swap",
});

const notoSansGeorgian = Noto_Sans_Georgian({
  subsets: ["georgian"],
  weight: ["300", "400", "500", "600"],
  variable: "--font-noto-georgian",
  display: "swap",
  preload: false,
});

const notoSerifGeorgian = Noto_Serif_Georgian({
  subsets: ["georgian"],
  weight: ["300", "400", "500", "600"],
  variable: "--font-noto-serif-georgian",
  display: "swap",
  preload: false,
});

export const metadata: Metadata = {
  title: "Waiter Dashboard — NextRestaurant",
  description: "Floor service, table management, ready orders, and billing.",
  robots: { index: false, follow: false },
};

export default function WaiterLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html
      lang="en"
      className={`${cormorant.variable} ${jost.variable} ${notoSansGeorgian.variable} ${notoSerifGeorgian.variable}`}
    >
      <body className="staff-panel min-h-screen overflow-x-hidden bg-noir font-sans font-light text-ivory antialiased selection:bg-champagne/30 selection:text-ivory">
        {children}
      </body>
    </html>
  );
}
