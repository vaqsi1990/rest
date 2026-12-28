import { getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { routing } from "@/i18n/routing";
import { getPublicSettings } from "@/lib/menu";
import { Ornament } from "./Ornament";
import { ReserveButton } from "./ReserveButton";

export async function Footer({
  locale,
  currentPath = "/",
}: {
  locale: string;
  currentPath?: "/" | "/menu";
}) {
  const [tNav, tFooter, settings] = await Promise.all([
    getTranslations("Nav"),
    getTranslations("Footer"),
    getPublicSettings(),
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

  return (
    <footer className="border-t border-champagne/15 bg-noir pt-24 pb-10">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="text-center">
          <p className="font-serif text-2xl font-light uppercase tracking-[0.3em] text-ivory">
            {settings.restaurantName || tNav("brand")}
          </p>
          <Ornament className="mt-5" />
          <p className="mx-auto mt-6 max-w-md text-[15px] font-light leading-relaxed text-ivory/80">
            {tFooter("description")}
          </p>
        </div>

        <div className="mt-16 grid gap-12 text-center sm:grid-cols-3">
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
                <Link
                  href="/#reviews"
                  className="transition-colors duration-500 hover:text-champagne-light"
                >
                  {tNav("reviews")}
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
              <li>{localizedAddress || tFooter("address")}</li>
              <li className="text-ivory">
                {settings.phone || tFooter("phone")}
              </li>
              <li className="text-champagne-light/90">
                {settings.email || tFooter("email")}
              </li>
            </ul>
          </div>

          <div>
            <h3 className="eyebrow">{tFooter("hoursTitle")}</h3>
            <p className="mt-5 text-[15px] font-light text-ivory/80">
              {localizedHours || tFooter("hours")}
            </p>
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

        <div className="mt-16 flex flex-col items-center justify-between gap-3 border-t border-champagne/10 pt-8 text-[13px] tracking-wider text-ivory-dim sm:flex-row">
          <p>
            © 2026 {settings.restaurantName || "NextRestaurant"}.{" "}
            {tFooter("rights")}
          </p>
          <p>{tFooter("tagline")}</p>
        </div>
      </div>
    </footer>
  );
}
