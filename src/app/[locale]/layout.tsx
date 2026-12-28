import type { Metadata } from "next";
import { hasLocale, NextIntlClientProvider } from "next-intl";
import { getTranslations, setRequestLocale } from "next-intl/server";
import {
  Cormorant_Garamond,
  Jost,
  Marck_Script,
  Noto_Sans_Georgian,
  Noto_Serif_Georgian,
} from "next/font/google";
import { notFound } from "next/navigation";
import { ReservationModalProvider } from "@/components/ReservationModalProvider";
import { routing } from "@/i18n/routing";
import { getPublicSettings } from "@/lib/menu";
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

const marck = Marck_Script({
  subsets: ["latin", "cyrillic"],
  weight: "400",
  variable: "--font-marck",
  display: "swap",
  preload: false,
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

type Props = {
  children: React.ReactNode;
  params: Promise<{ locale: string }>;
};

export function generateStaticParams() {
  return routing.locales.map((locale) => ({ locale }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) {
    return {};
  }
  const [t, settings] = await Promise.all([
    getTranslations({ locale, namespace: "Metadata" }),
    getPublicSettings(),
  ]);
  return {
    title: `${settings.restaurantName} — ${t("title")}`,
    description: t("description"),
  };
}

export default async function LocaleLayout({ children, params }: Props) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) {
    notFound();
  }

  setRequestLocale(locale);
  const settings = await getPublicSettings();

  const fontClasses =
    locale === "ka"
      ? `${cormorant.variable} ${jost.variable} ${marck.variable} ${notoSansGeorgian.variable} ${notoSerifGeorgian.variable}`
      : `${cormorant.variable} ${jost.variable} ${marck.variable}`;

  return (
    <html lang={locale} className={fontClasses}>
      <body className="min-h-screen overflow-x-hidden bg-noir font-sans font-light text-ivory antialiased selection:bg-champagne/30 selection:text-ivory">
        <NextIntlClientProvider>
          <ReservationModalProvider
            settings={{
              restaurantName: settings.restaurantName,
              phone: settings.phone,
              hoursEn: settings.hoursEn,
              hoursKa: settings.hoursKa,
              hoursRu: settings.hoursRu,
              openingHour: settings.openingHour,
              closingHour: settings.closingHour,
              maxPartySize: settings.maxPartySize,
              reservationsOpen: settings.reservationsOpen,
            }}
          >
            {children}
          </ReservationModalProvider>
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
