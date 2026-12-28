"use client";

import { useLocale, useTranslations } from "next-intl";
import { useEffect, useMemo, useState, type FormEvent } from "react";
import type { AppLocale } from "@/i18n/routing";
import {
  cartLineKey,
  formatPrice,
  formatQuantityLabel,
  pickLocalizedText,
  pickVariantLabel,
  type MenuItemVariant,
  type PricingUnit,
} from "@/lib/menu-helpers";

type StatusState =
  | { type: "idle" }
  | { type: "success" }
  | { type: "error"; message: string };

type PreorderMenuItem = {
  id: number;
  slug: string;
  category: string;
  priceGel: string;
  pricingUnit: PricingUnit;
  minQuantity: number;
  maxQuantity: number;
  quickCounts: number[];
  variants: MenuItemVariant[];
  nameKa: string;
  nameRu: string;
  nameEn: string;
  descriptionKa: string;
  descriptionRu: string;
  descriptionEn: string;
};

type SelectedEntry = {
  menuItemId: number;
  variantKey: string | null;
  quantity: number;
};

const QUICK_PARTY_SIZES = ["2", "4", "6", "8"] as const;
const MENU_FILTERS = ["all", "starters", "mains", "desserts", "drinks"] as const;
type MenuFilter = (typeof MENU_FILTERS)[number];

export function ReservationModal({ onClose }: { onClose: () => void }) {
  const locale = useLocale() as AppLocale;
  const t = useTranslations("Reservation");
  const tCat = useTranslations("Categories");
  const tMenu = useTranslations("Menu");

  const [guestName, setGuestName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [guests, setGuests] = useState("2");
  const [reservationDate, setReservationDate] = useState("");
  const [notes, setNotes] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [status, setStatus] = useState<StatusState>({ type: "idle" });

  // Pre-order menu state
  const [menuItems, setMenuItems] = useState<PreorderMenuItem[]>([]);
  const [loadingMenu, setLoadingMenu] = useState(true);
  const [menuFilter, setMenuFilter] = useState<MenuFilter>("all");
  const [selectedVariantByItem, setSelectedVariantByItem] = useState<
    Record<number, string>
  >({});
  const [selectedLines, setSelectedLines] = useState<
    Record<string, SelectedEntry>
  >({});

  useEffect(() => {
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        onClose();
      }
    }

    document.addEventListener("keydown", handleKeyDown);

    let cancelled = false;
    fetch("/api/menu?preorder=1", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { items?: PreorderMenuItem[] } | null) => {
        if (!cancelled && data && Array.isArray(data.items)) {
          setMenuItems(data.items);
        }
      })
      .catch(() => {
        if (!cancelled) setMenuItems([]);
      })
      .finally(() => {
        if (!cancelled) setLoadingMenu(false);
      });

    return () => {
      cancelled = true;
      document.body.style.overflow = prevOverflow;
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [onClose]);

  const menuById = useMemo(
    () => new Map(menuItems.map((m) => [m.id, m])),
    [menuItems]
  );

  const filteredMenuItems = useMemo(() => {
    if (menuFilter === "all") return menuItems;
    return menuItems.filter((item) => item.category === menuFilter);
  }, [menuItems, menuFilter]);

  const selectedSummary = useMemo(() => {
    let count = 0;
    let total = 0;
    for (const entry of Object.values(selectedLines)) {
      const item = menuById.get(entry.menuItemId);
      if (!item || entry.quantity <= 0) continue;
      const variant = entry.variantKey
        ? item.variants.find((v) => v.key === entry.variantKey)
        : null;
      const unitPrice = variant
        ? Number(variant.priceGel)
        : Number(item.priceGel);
      count += 1;
      total += unitPrice * entry.quantity;
    }
    return { count, total: total.toFixed(2) };
  }, [menuById, selectedLines]);

  function getActiveVariant(item: PreorderMenuItem): MenuItemVariant | null {
    if (!item.variants || item.variants.length === 0) return null;
    const chosenKey = selectedVariantByItem[item.id];
    return item.variants.find((v) => v.key === chosenKey) ?? item.variants[0];
  }

  function setLineQty(
    item: PreorderMenuItem,
    variantKey: string | null,
    targetQty: number
  ) {
    const key = cartLineKey(item.id, variantKey);
    const minQ = item.minQuantity || 1;
    const maxQ = item.maxQuantity || 50;
    setSelectedLines((prev) => {
      if (targetQty <= 0) {
        if (!(key in prev)) return prev;
        const copy = { ...prev };
        delete copy[key];
        return copy;
      }
      return {
        ...prev,
        [key]: {
          menuItemId: item.id,
          variantKey,
          quantity: Math.max(minQ, Math.min(maxQ, Math.floor(targetQty))),
        },
      };
    });
  }

  function adjustQty(
    item: PreorderMenuItem,
    variantKey: string | null,
    delta: number
  ) {
    const key = cartLineKey(item.id, variantKey);
    const current = selectedLines[key]?.quantity ?? 0;
    const minQ = item.minQuantity || 1;
    if (delta > 0) {
      setLineQty(item, variantKey, current === 0 ? minQ : current + delta);
    } else {
      setLineQty(item, variantKey, current <= minQ ? 0 : current + delta);
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setStatus({ type: "idle" });
    setIsSubmitting(true);

    const itemsPayload = Object.values(selectedLines)
      .filter((entry) => entry.quantity > 0)
      .map((entry) => ({
        menuItemId: entry.menuItemId,
        variantKey: entry.variantKey,
        quantity: entry.quantity,
      }));

    try {
      const response = await fetch("/api/reservations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          guestName,
          email,
          phone,
          guests: Number(guests),
          reservationDate,
          notes,
          locale,
          items: itemsPayload,
        }),
      });

      const data = (await response.json().catch(() => null)) as {
        error?: string;
      } | null;

      if (response.status === 503 && data?.error === "database_not_configured") {
        setStatus({ type: "error", message: t("errorDbNotConfigured") });
        return;
      }

      if (response.status === 403 && data?.error === "reservations_closed") {
        setStatus({
          type: "error",
          message:
            locale === "ka"
              ? "ონლაინ ჯავშნები დროებით შეჩერებულია. გთხოვთ დაგვიკავშირდეთ ტელეფონით."
              : locale === "ru"
                ? "Онлайн-бронирование временно приостановлено. Пожалуйста, позвоните нам."
                : "Online reservations are temporarily paused. Please call us directly.",
        });
        return;
      }

      if (response.status === 400) {
        setStatus({ type: "error", message: t("errorValidation") });
        return;
      }

      if (!response.ok) {
        setStatus({ type: "error", message: t("errorGeneric") });
        return;
      }

      setStatus({ type: "success" });
      setGuestName("");
      setEmail("");
      setPhone("");
      setGuests("2");
      setReservationDate("");
      setNotes("");
      setSelectedLines({});
    } catch {
      setStatus({ type: "error", message: t("errorGeneric") });
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-noir/85 p-4 backdrop-blur-md"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          onClose();
        }
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="reservation-modal-title"
        className="animate-modal-in relative max-h-[90svh] w-full max-w-2xl overflow-y-auto rounded-[6px] border border-champagne/30 bg-noir-2 p-7 shadow-[0_32px_90px_rgba(0,0,0,0.75)] sm:p-10"
      >
        <button
          type="button"
          onClick={onClose}
          aria-label={t("closeLabel")}
          className="absolute top-5 right-5 inline-flex h-10 w-10 cursor-pointer items-center justify-center rounded-[6px] border border-champagne/25 text-ivory/80 transition-colors hover:border-champagne hover:text-champagne-light"
        >
          <svg
            className="h-4 w-4"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinecap="square"
            aria-hidden="true"
          >
            <path d="M18 6 6 18M6 6l12 12" />
          </svg>
        </button>

        <div className="pr-10 text-center sm:pr-0">
          <p className="script-eyebrow text-2xl sm:text-3xl">{t("eyebrow")}</p>
          <h2
            id="reservation-modal-title"
            className="mt-2 font-serif text-3xl font-light text-ivory sm:text-4xl"
          >
            {t("title")}
          </h2>
          <p className="mx-auto mt-3 max-w-md text-[15px] font-light leading-relaxed text-ivory/80">
            {t("subtitle")}
          </p>
        </div>

        <form onSubmit={handleSubmit} className="mt-8">
          <div className="mb-8">
            <span className="mb-2.5 block text-xs uppercase tracking-[0.2em] text-champagne">
              {t("quickGuestsLabel")}
            </span>
            <div className="flex flex-wrap gap-3">
              {QUICK_PARTY_SIZES.map((size) => {
                const active = guests === size;
                return (
                  <button
                    key={size}
                    type="button"
                    onClick={() => setGuests(size)}
                    className={`h-11 w-11 cursor-pointer rounded-[6px] border font-serif text-lg transition-colors duration-300 ${
                      active
                        ? "border-champagne bg-champagne text-noir"
                        : "border-champagne/30 text-ivory/80 hover:border-champagne"
                    }`}
                  >
                    {size}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid gap-x-8 gap-y-7 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label
                htmlFor="guestName"
                className="mb-1.5 block text-xs uppercase tracking-[0.2em] text-champagne"
              >
                {t("nameLabel")}
              </label>
              <input
                id="guestName"
                type="text"
                required
                value={guestName}
                onChange={(e) => setGuestName(e.target.value)}
                placeholder={t("namePlaceholder")}
                className="w-full rounded-none border-0 border-b border-champagne/25 bg-transparent px-0 py-3 text-base font-light text-ivory outline-none transition-colors placeholder:text-ivory/35 focus:border-champagne"
              />
            </div>

            <div>
              <label
                htmlFor="email"
                className="mb-1.5 block text-xs uppercase tracking-[0.2em] text-champagne"
              >
                {t("emailLabel")}
              </label>
              <input
                id="email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder={t("emailPlaceholder")}
                className="w-full rounded-none border-0 border-b border-champagne/25 bg-transparent px-0 py-3 text-base font-light text-ivory outline-none transition-colors placeholder:text-ivory/35 focus:border-champagne"
              />
            </div>

            <div>
              <label
                htmlFor="phone"
                className="mb-1.5 block text-xs uppercase tracking-[0.2em] text-champagne"
              >
                {t("phoneLabel")}
              </label>
              <input
                id="phone"
                type="tel"
                required
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder={t("phonePlaceholder")}
                className="w-full rounded-none border-0 border-b border-champagne/25 bg-transparent px-0 py-3 text-base font-light text-ivory outline-none transition-colors placeholder:text-ivory/35 focus:border-champagne"
              />
            </div>

            <div>
              <label
                htmlFor="guests"
                className="mb-1.5 block text-xs uppercase tracking-[0.2em] text-champagne"
              >
                {t("guestsLabel")}
              </label>
              <input
                id="guests"
                type="number"
                min={1}
                max={50}
                required
                value={guests}
                onChange={(e) => setGuests(e.target.value)}
                className="w-full rounded-none border-0 border-b border-champagne/25 bg-transparent px-0 py-3 text-base font-light text-ivory outline-none transition-colors focus:border-champagne"
              />
            </div>

            <div>
              <label
                htmlFor="reservationDate"
                className="mb-1.5 block text-xs uppercase tracking-[0.2em] text-champagne"
              >
                {t("dateLabel")}
              </label>
              <input
                id="reservationDate"
                type="datetime-local"
                required
                value={reservationDate}
                onChange={(e) => setReservationDate(e.target.value)}
                className="w-full rounded-none border-0 border-b border-champagne/25 bg-transparent px-0 py-3 text-base font-light text-ivory outline-none transition-colors focus:border-champagne"
              />
            </div>

            {/* Menu Pre-Order Selector */}
            <div className="sm:col-span-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="block text-xs uppercase tracking-[0.2em] text-champagne">
                    {t("preorderTitle")}
                  </span>
                  <p className="mt-1 text-sm font-light text-ivory/70">
                    {t("preorderSubtitle")}
                  </p>
                </div>

                {selectedSummary.count > 0 && (
                  <span className="rounded-[6px] border border-champagne/40 bg-champagne/15 px-3 py-1 text-xs tracking-wider text-champagne-light">
                    {selectedSummary.count} · {selectedSummary.total}{" "}
                    {tMenu("currency")}
                  </span>
                )}
              </div>

              <div className="mt-3 flex flex-wrap gap-2">
                {MENU_FILTERS.map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setMenuFilter(cat)}
                    className={`cursor-pointer rounded-[6px] border px-3 py-1.5 text-xs uppercase tracking-[0.14em] transition-colors ${
                      menuFilter === cat
                        ? "border-champagne bg-champagne text-noir"
                        : "border-champagne/20 text-ivory/70 hover:border-champagne/55 hover:text-ivory"
                    }`}
                  >
                    {tCat(cat)}
                  </button>
                ))}
              </div>

              <div className="mt-3 max-h-72 divide-y divide-champagne/10 overflow-y-auto rounded-[6px] border border-champagne/20 bg-noir/70">
                {loadingMenu ? (
                  <p className="px-4 py-6 text-center text-sm text-ivory-dim">
                    {t("preorderLoading")}
                  </p>
                ) : filteredMenuItems.length === 0 ? (
                  <p className="px-4 py-6 text-center text-sm text-ivory-dim">
                    {t("preorderEmpty")}
                  </p>
                ) : (
                  filteredMenuItems.map((item) => {
                    const activeVariant = getActiveVariant(item);
                    const lineKey = cartLineKey(
                      item.id,
                      activeVariant?.key ?? null
                    );
                    const qty = selectedLines[lineKey]?.quantity ?? 0;
                    const unitPriceGel = activeVariant
                      ? activeVariant.priceGel
                      : item.priceGel;
                    const name = pickLocalizedText(
                      locale,
                      item.nameKa,
                      item.nameRu,
                      item.nameEn
                    );

                    return (
                      <div key={item.id} className="space-y-2.5 px-4 py-3.5">
                        <div className="flex items-center justify-between gap-3">
                          <div className="min-w-0">
                            <p className="truncate font-serif text-lg text-ivory">
                              {name}
                            </p>
                            <p className="text-xs tracking-wider text-champagne-light">
                              {formatPrice(unitPriceGel)} {tMenu("currency")}
                              {item.pricingUnit === "piece"
                                ? ` / ${t("pieceShort")} · ${t("minPieces", { count: item.minQuantity })}`
                                : ""}
                            </p>
                          </div>

                          <div className="flex shrink-0 items-center gap-1.5">
                            {qty === 0 ? (
                              <button
                                type="button"
                                onClick={() =>
                                  adjustQty(
                                    item,
                                    activeVariant?.key ?? null,
                                    1
                                  )
                                }
                                className="cursor-pointer rounded-[6px] border border-champagne/35 px-3 py-1.5 text-xs uppercase tracking-wider text-champagne-light hover:bg-champagne hover:text-noir"
                              >
                                {item.pricingUnit === "piece" &&
                                item.minQuantity > 1
                                  ? t("addPieces", { count: item.minQuantity })
                                  : `+ ${t("add")}`}
                              </button>
                            ) : (
                              <>
                                <button
                                  type="button"
                                  onClick={() =>
                                    adjustQty(
                                      item,
                                      activeVariant?.key ?? null,
                                      -1
                                    )
                                  }
                                  aria-label={`Remove ${name}`}
                                  className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-[6px] border border-champagne/30 text-sm text-ivory transition-colors hover:border-champagne"
                                >
                                  −
                                </button>
                                <input
                                  type="number"
                                  min={0}
                                  max={item.maxQuantity}
                                  aria-label={`Quantity for ${name}`}
                                  value={qty}
                                  onChange={(e) => {
                                    const v = Number(e.target.value);
                                    setLineQty(
                                      item,
                                      activeVariant?.key ?? null,
                                      Number.isFinite(v) ? v : 0
                                    );
                                  }}
                                  className="h-8 w-12 rounded-[6px] border border-champagne/30 bg-noir-2 text-center text-sm font-medium text-champagne-light outline-none focus:border-champagne"
                                />
                                <button
                                  type="button"
                                  onClick={() =>
                                    adjustQty(
                                      item,
                                      activeVariant?.key ?? null,
                                      1
                                    )
                                  }
                                  aria-label={`Add ${name}`}
                                  className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-[6px] border border-champagne/30 text-sm text-ivory transition-colors hover:border-champagne hover:bg-champagne hover:text-noir"
                                >
                                  +
                                </button>
                              </>
                            )}
                          </div>
                        </div>

                        {(item.variants?.length > 0 ||
                          item.quickCounts?.length > 0) && (
                          <div className="flex flex-wrap gap-1.5">
                            {item.variants?.map((v) => {
                              const isSelected = activeVariant?.key === v.key;
                              const vQty =
                                selectedLines[cartLineKey(item.id, v.key)]
                                  ?.quantity ?? 0;
                              return (
                                <button
                                  key={v.key}
                                  type="button"
                                  onClick={() =>
                                    setSelectedVariantByItem((prev) => ({
                                      ...prev,
                                      [item.id]: v.key,
                                    }))
                                  }
                                  className={`cursor-pointer rounded-[4px] border px-2 py-1 text-[11px] transition-colors ${
                                    isSelected
                                      ? "border-champagne bg-champagne/20 text-champagne-light"
                                      : "border-champagne/20 text-ivory/70 hover:border-champagne/50"
                                  }`}
                                >
                                  {pickVariantLabel(locale, v)}{" "}
                                  <span className="text-ivory/55">
                                    {formatPrice(v.priceGel)}
                                  </span>
                                  {vQty > 0 && (
                                    <span className="ml-1 rounded-[3px] bg-champagne px-1 text-[10px] font-medium text-noir">
                                      {vQty}
                                    </span>
                                  )}
                                </button>
                              );
                            })}
                            {item.quickCounts?.map((c) => (
                              <button
                                key={c}
                                type="button"
                                onClick={() =>
                                  setLineQty(
                                    item,
                                    activeVariant?.key ?? null,
                                    c
                                  )
                                }
                                className={`cursor-pointer rounded-[4px] border px-2 py-1 text-[11px] transition-colors ${
                                  qty === c
                                    ? "border-champagne bg-champagne text-noir font-medium"
                                    : "border-champagne/25 text-champagne-light/85 hover:border-champagne"
                                }`}
                              >
                                {formatQuantityLabel(
                                  c,
                                  item.pricingUnit,
                                  t("pieceShort")
                                )}
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  })
                )}
              </div>

              {selectedSummary.count > 0 && (
                <div className="mt-2.5 flex items-center justify-between gap-3 text-sm">
                  <span className="text-ivory/85">
                    {t("preorderTotal")}:{" "}
                    <strong className="font-normal text-champagne-light">
                      {selectedSummary.total} {tMenu("currency")}
                    </strong>
                  </span>
                  <button
                    type="button"
                    onClick={() => setSelectedLines({})}
                    className="cursor-pointer text-xs uppercase tracking-[0.16em] text-ivory-dim underline-offset-4 hover:text-champagne-light hover:underline"
                  >
                    {t("preorderClear")}
                  </button>
                </div>
              )}
            </div>

            <div className="sm:col-span-2">
              <label
                htmlFor="notes"
                className="mb-1.5 block text-xs uppercase tracking-[0.2em] text-champagne"
              >
                {t("notesLabel")}
              </label>
              <textarea
                id="notes"
                rows={3}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder={t("notesPlaceholder")}
                className="w-full rounded-none border-0 border-b border-champagne/25 bg-transparent px-0 py-3 text-base font-light text-ivory outline-none transition-colors placeholder:text-ivory/35 focus:border-champagne"
              />
            </div>
          </div>

          {status.type === "success" && (
            <p className="mt-6 rounded-[6px] border border-champagne/40 px-5 py-4 text-center font-serif italic text-lg text-champagne-light">
              {t("success")}
            </p>
          )}

          {status.type === "error" && (
            <p className="mt-6 rounded-[6px] border border-red-300/30 px-5 py-4 text-center text-sm text-red-200/90">
              {status.message}
            </p>
          )}

          <button
            type="submit"
            disabled={isSubmitting}
            className="btn-lux-solid mx-auto mt-8 flex w-full cursor-pointer disabled:cursor-not-allowed disabled:opacity-60 sm:w-auto"
          >
            {isSubmitting ? t("submitting") : t("submit")}
          </button>
        </form>

        <div className="mt-8 border-t border-champagne/15 pt-6 text-center">
          <p className="text-sm font-light text-ivory/75">
            {t("conciergeNote")}
          </p>
          <p className="mt-2 font-serif text-2xl font-light text-champagne-light">
            {t("phoneDisplay")}
          </p>
          <p className="mt-1 text-xs uppercase tracking-[0.22em] text-ivory-dim">
            {t("hoursDisplay")}
          </p>
        </div>
      </div>
    </div>
  );
}
