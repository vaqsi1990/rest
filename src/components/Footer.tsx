import { getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { routing } from "@/i18n/routing";
import { getPublicSettings } from "@/lib/menu";
import { Ornament } from "./Ornament";
import { ReserveButton } from "./ReserveButton";

async function getCurrentYear() {
  "use cache";
  return new Date().getFullYear();
}

export async function Footer({
  locale,
  currentPath = "/",
}: {
  locale: string;
  currentPath?: "/" | "/menu";
}) {
  const [tNav, tFooter, settings, year] = await Promise.all([
    getTranslations("Nav"),
    getTranslations("Footer"),
    getPublicSettings(),
    getCurrentYear(),
  ]);

  const localizedAddress =
    locale === "ru"
      ? settings.addressRu
      : locale === "en"
        ? settings.addressEn
        : settings.addressKa;
  const localizedHours =
    locale === "ru"
      ? settings.hoursRu
      : locale === "en"
        ? settings.hoursEn
        : settings.hoursKa;

  const hasContactInfo = Boolean(
    localizedAddress || settings.phone || settings.email || settings.googleMapsUrl
  );

  return (
    <footer className="border-t border-champagne/15 bg-noir pt-16 pb-8 sm:pt-24 sm:pb-10">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="text-center">
          <p className="break-words font-serif text-xl font-light uppercase tracking-[0.16em] text-ivory sm:text-2xl sm:tracking-[0.3em]">
            {settings.restaurantName}
          </p>
          <Ornament className="mt-5" />
          <p className="mx-auto mt-5 max-w-md text-[14px] font-light leading-relaxed text-ivory/80 sm:mt-6 sm:text-[15px]">
            {tFooter("description")}
          </p>
        </div>

        <div className="mt-12 grid gap-9 text-center sm:mt-16 sm:grid-cols-3 sm:gap-12">
          <div>
            <h3 className="eyebrow">{tFooter("navigationTitle")}</h3>
            <ul className="mt-5 space-y-2.5 text-[15px] font-light text-ivory/80">
              <li>
                <Link
                  href="/#story"
                  className="transition-colors duration-500 hover:text-champagne-light"
                >
                  {tNav("story")}
                </Link>
              </li>
              <li>
                <Link
                  href="/#experiences"
                  className="transition-colors duration-500 hover:text-champagne-light"
                >
                  {tNav("experiences")}
                </Link>
              </li>
              <li>
                <Link
                  href="/menu"
                  className="transition-colors duration-500 hover:text-champagne-light"
                >
                  {tNav("menu")}
                </Link>
              </li>
              <li>
                <ReserveButton className="cursor-pointer transition-colors duration-500 hover:text-champagne-light">
                  {tNav("reserve")}
                </ReserveButton>
              </li>
            </ul>
          </div>

          <div>
            <h3 className="eyebrow">{tFooter("visitTitle")}</h3>
            <ul className="mt-5 space-y-2.5 text-[15px] font-light text-ivory/80">
              {localizedAddress && <li>{localizedAddress}</li>}
              {settings.phone && (
                <li className="text-ivory">
                  <a
                    href={`tel:${settings.phone}`}
                    className="hover:text-champagne-light"
                  >
                    {settings.phone}
                  </a>
                </li>
              )}
              {settings.email && (
                <li className="text-champagne-light/90">
                  <a
                    href={`mailto:${settings.email}`}
                    className="hover:underline"
                  >
                    {settings.email}
                  </a>
                </li>
              )}
              {settings.googleMapsUrl && (
                <li>
                  <a
                    href={settings.googleMapsUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="text-xs uppercase tracking-[0.18em] text-champagne-light hover:underline"
                  >
                    {tFooter("mapsLink")} ↗
                  </a>
                </li>
              )}
              {settings.instagramUrl && (
                <li>
                  <a
                    href={settings.instagramUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="text-xs uppercase tracking-[0.18em] text-champagne-light hover:underline"
                  >
                    {tFooter("instagramLink")} ↗
                  </a>
                </li>
              )}
              {!hasContactInfo && (
                <li className="text-ivory-dim">—</li>
              )}
            </ul>
          </div>

          <div>
            <h3 className="eyebrow">{tFooter("hoursTitle")}</h3>
            <p className="mt-5 text-[15px] font-light text-ivory/80">
              {localizedHours ||
                `${String(settings.openingHour).padStart(2, "0")}:00 – ${String(settings.closingHour).padStart(2, "0")}:00`}
            </p>
            {settings.wifiName && (
              <p className="mt-4 text-xs text-ivory-dim">
                {tFooter("wifiLabel")}:{" "}
                <span className="text-ivory/80">{settings.wifiName}</span>
                {settings.wifiPassword ? ` / ${settings.wifiPassword}` : ""}
              </p>
            )}
          </div>
        </div>

        <div className="mt-14 flex items-center justify-center gap-6 text-[13px] tracking-[0.22em]">
          {routing.locales.map((loc) => (
            <Link
              key={loc}
              href={currentPath}
              locale={loc}
              className={`pb-0.5 transition-colors duration-500 ${
                loc === locale
                  ? "border-b border-champagne text-champagne-light"
                  : "text-ivory/55 hover:text-ivory"
              }`}
            >
              {loc.toUpperCase()}
            </Link>
          ))}
        </div>

        <div className="mt-16 flex flex-col items-center justify-center gap-3 border-t border-champagne/10 pt-8 text-[13px] tracking-wider text-ivory-dim sm:flex-row">
          <p>
            © {year} {settings.restaurantName}.{" "}
            {tFooter("rights")}
          </p>
        </div>
      </div>
    </footer>
  );
}
