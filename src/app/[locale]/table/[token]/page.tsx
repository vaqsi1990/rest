import { hasLocale } from "next-intl";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { TableOrderClient } from "@/components/TableOrderClient";
import { Link } from "@/i18n/navigation";
import { routing } from "@/i18n/routing";
import {
  getPublicSettingsDirect,
  getTableByToken,
  listMenuItems,
} from "@/lib/store";

function TableOrderLoading() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-noir px-4">
      <div className="text-center">
        <span className="mx-auto block h-2.5 w-2.5 rotate-45 border border-champagne bg-champagne/40" />
        <p className="mt-5 text-xs uppercase tracking-[0.28em] text-ivory-dim">
          Loading menu…
        </p>
      </div>
    </div>
  );
}

async function TableOrderGate({
  params,
}: {
  params: Promise<{ locale: string; token: string }>;
}) {
  await connection();
  const { locale, token } = await params;

  if (!hasLocale(routing.locales, locale)) {
    notFound();
  }

  setRequestLocale(locale);

  const [tOrder, table, { items }, settings] = await Promise.all([
    getTranslations("TableOrder"),
    getTableByToken(token),
    listMenuItems({ onlyAvailable: true }),
    getPublicSettingsDirect(),
  ]);

  if (!table || !table.isActive) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-noir px-4">
        <div className="max-w-md rounded-[6px] border border-champagne/25 bg-noir-2 p-8 text-center">
          <p className="eyebrow">{settings.restaurantName}</p>
          <h1 className="mt-4 font-serif text-3xl font-light text-ivory">
            {tOrder("unavailableTitle")}
          </h1>
          <p className="mt-4 text-[15px] font-light leading-relaxed text-ivory/75">
            {tOrder("unavailableBody")}
          </p>
          <Link href="/" className="btn-lux mt-8">
            {tOrder("backHome")}
          </Link>
        </div>
      </div>
    );
  }

  return (
    <TableOrderClient
      restaurantName={settings.restaurantName}
      serviceChargePercent={settings.serviceChargePercent}
      googleReviewUrl={settings.googleReviewUrl}
      wifiName={settings.wifiName}
      wifiPassword={settings.wifiPassword}
      table={{
        code: table.code,
        name: table.name,
        seats: table.seats,
        qrToken: table.qrToken,
        pinRequired: Boolean(table.tablePin),
      }}
      items={items.map((item) => ({
        id: item.id,
        slug: item.slug,
        category: item.category,
        priceGel: item.priceGel,
        pricingUnit: item.pricingUnit,
        minQuantity: item.minQuantity,
        maxQuantity: item.maxQuantity,
        quickCounts: item.quickCounts,
        variants: item.variants,
        imageUrl: item.imageUrl,
        station: item.station,
        dietaryTags: item.dietaryTags,
        modifiers: item.modifiers,
        availableFrom: item.availableFrom,
        availableUntil: item.availableUntil,
        isFeatured: item.isFeatured,
        nameKa: item.nameKa,
        nameRu: item.nameRu,
        nameEn: item.nameEn,
        descriptionKa: item.descriptionKa,
        descriptionRu: item.descriptionRu,
        descriptionEn: item.descriptionEn,
      }))}
    />
  );
}

export default function TableOrderPage({
  params,
}: {
  params: Promise<{ locale: string; token: string }>;
}) {
  return (
    <Suspense fallback={<TableOrderLoading />}>
      <TableOrderGate params={params} />
    </Suspense>
  );
}
