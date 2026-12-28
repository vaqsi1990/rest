"use client";

import { useLocale, useTranslations } from "next-intl";
import { useEffect, useMemo, useState, type FormEvent } from "react";
import type { AppLocale } from "@/i18n/routing";
import {
  cartLineKey,
  formatPrice,
  formatQuantityLabel,
  isDishCurrentlyAvailable,
  pickLocalizedText,
  pickVariantLabel,
  type MenuItemModifier,
  type MenuItemVariant,
  type PricingUnit,
} from "@/lib/menu-helpers";

type TakeawayMenuItem = {
  id: number;
  slug: string;
  category: string;
  priceGel: string;
  pricingUnit: PricingUnit;
  minQuantity: number;
  maxQuantity: number;
  quickCounts: number[];
  variants: MenuItemVariant[];
  modifiers: MenuItemModifier[];
  availableFrom?: string | null;
  availableUntil?: string | null;
  nameKa: string;
  nameRu: string;
  nameEn: string;
};

type Line = {
  menuItemId: number;
  variantKey: string | null;
  modifierKeys: string[];
  quantity: number;
};

export function TakeawayButtonAndModal() {
  const [open, setOpen] = useState(false);
  const tMenu = useTranslations("Menu");

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="btn-lux-solid cursor-pointer"
      >
        {tMenu("takeawayCta")}
      </button>
      {open && <TakeawayModal onClose={() => setOpen(false)} />}
    </>
  );
}

function TakeawayModal({ onClose }: { onClose: () => void }) {
  const locale = useLocale() as AppLocale;
  const t = useTranslations("Takeaway");
  const tMenu = useTranslations("Menu");
  const tOrder = useTranslations("TableOrder");
  const tRes = useTranslations("Reservation");

  const [items, setItems] = useState<TakeawayMenuItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [guestName, setGuestName] = useState("");
  const [guestPhone, setGuestPhone] = useState("");
  const [notes, setNotes] = useState("");
  const [selectedVariant, setSelectedVariant] = useState<Record<number, string>>({});
  const [selectedMods, setSelectedMods] = useState<Record<number, string[]>>({});
  const [lines, setLines] = useState<Record<string, Line>>({});
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [placedOrderNumber, setPlacedOrderNumber] = useState<string | null>(null);

  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        onClose();
      }
    }
    document.addEventListener("keydown", handleKeyDown);
    let cancelled = false;
    fetch("/api/menu")
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { items?: TakeawayMenuItem[] } | null) => {
        if (!cancelled && d?.items) setItems(d.items);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
      document.body.style.overflow = prev;
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [onClose]);

  const byId = useMemo(() => new Map(items.map((i) => [i.id, i])), [items]);

  const total = useMemo(() => {
    let sum = 0;
    for (const line of Object.values(lines)) {
      const it = byId.get(line.menuItemId);
      if (!it) continue;
      const v = line.variantKey
        ? it.variants.find((x) => x.key === line.variantKey)
        : null;
      const delta = line.modifierKeys.reduce((acc, k) => {
        const m = it.modifiers.find((x) => x.key === k);
        return acc + (m ? Number(m.priceDeltaGel) : 0);
      }, 0);
      sum += ((v ? Number(v.priceGel) : Number(it.priceGel)) + delta) * line.quantity;
    }
    return sum.toFixed(2);
  }, [lines, byId]);

  function setLineQty(
    item: TakeawayMenuItem,
    variantKey: string | null,
    modifierKeys: string[],
    qty: number
  ) {
    const key = cartLineKey(item.id, variantKey, modifierKeys);
    setLines((prev) => {
      if (qty <= 0) {
        const copy = { ...prev };
        delete copy[key];
        return copy;
      }
      return {
        ...prev,
        [key]: {
          menuItemId: item.id,
          variantKey,
          modifierKeys: [...modifierKeys].sort(),
          quantity: Math.max(item.minQuantity, Math.min(item.maxQuantity, Math.floor(qty))),
        },
      };
    });
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    const payload = Object.values(lines).filter((l) => l.quantity > 0);
    if (payload.length === 0 || guestName.trim().length < 2 || guestPhone.trim().length < 5) {
      setError(t("errorValidation"));
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch("/api/takeaway-orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          guestName,
          guestPhone,
          notes,
          locale,
          items: payload,
        }),
      });
      const data = (await res.json().catch(() => null)) as {
        order?: { orderNumber: string };
        error?: string;
        itemName?: string;
      } | null;
      if (res.status === 429) {
        setError(t("errorRateLimited"));
        return;
      }
      if (data?.error === "dish_outside_schedule") {
        setError(
          data.itemName
            ? `${data.itemName}: ${t("errorGeneric")}`
            : t("errorGeneric")
        );
        return;
      }
      if (!res.ok || !data?.order) {
        setError(t("errorGeneric"));
        return;
      }
      setPlacedOrderNumber(data.order.orderNumber);
      setLines({});
    } catch {
      setError(t("errorGeneric"));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-noir/85 p-4 backdrop-blur-md"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        className="animate-modal-in relative max-h-[90svh] w-full max-w-2xl overflow-y-auto rounded-[6px] border border-champagne/30 bg-noir-2 p-7 shadow-2xl sm:p-9"
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          className="absolute top-5 right-5 inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-[6px] border border-champagne/25 text-ivory/80 hover:border-champagne"
        >
          ×
        </button>

        {placedOrderNumber ? (
          <div className="py-10 text-center">
            <p className="eyebrow">{t("successTitle")}</p>
            <p className="mt-4 font-serif text-4xl font-light text-champagne-light">
              {placedOrderNumber}
            </p>
            <p className="mx-auto mt-4 max-w-md text-sm text-ivory/80">
              {t("successBody", { number: placedOrderNumber })}
            </p>
            <button
              type="button"
              onClick={onClose}
              className="btn-lux mt-8 cursor-pointer"
            >
              OK
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-6">
            <div className="pr-10">
              <h2 className="font-serif text-3xl font-light text-ivory">
                {t("title")}
              </h2>
              <p className="mt-1 text-sm text-ivory/75">{t("subtitle")}</p>
            </div>

            <div className="max-h-72 divide-y divide-champagne/10 overflow-y-auto rounded-[6px] border border-champagne/20 bg-noir">
              {loading ? (
                <p className="py-10 text-center text-sm text-ivory-dim">
                  {tRes("preorderLoading")}
                </p>
              ) : (
                items.map((item) => {
                  const activeVar =
                    item.variants.length > 0
                      ? item.variants.find((v) => v.key === selectedVariant[item.id]) ??
                        item.variants[0]
                      : null;
                  const mods = selectedMods[item.id] ?? [];
                  const key = cartLineKey(item.id, activeVar?.key ?? null, mods);
                  const qty = lines[key]?.quantity ?? 0;
                  const delta = mods.reduce((a, k) => {
                    const m = item.modifiers.find((x) => x.key === k);
                    return a + (m ? Number(m.priceDeltaGel) : 0);
                  }, 0);
                  const unitPrice =
                    (activeVar ? Number(activeVar.priceGel) : Number(item.priceGel)) + delta;
                  const availableNow = isDishCurrentlyAvailable(item);

                  return (
                    <div key={item.id} className="space-y-2 px-4 py-3">
                      <div className="flex items-center justify-between gap-3">
                        <div>
                          <p className="font-serif text-lg text-ivory">
                            {pickLocalizedText(locale, item.nameKa, item.nameRu, item.nameEn)}
                          </p>
                          <p className="text-xs text-champagne-light">
                            {formatPrice(unitPrice)} {tMenu("currency")}
                            {item.pricingUnit === "piece"
                              ? ` / ${tMenu("perPieceUnit")}`
                              : ""}
                          </p>
                        </div>
                        {!availableNow ? (
                          <span className="rounded-[4px] border border-ivory/20 bg-white/5 px-2.5 py-1 text-[11px] text-ivory-dim">
                            {tOrder("outsideSchedule", {
                              from: item.availableFrom ?? "",
                              until: item.availableUntil ?? "",
                            })}
                          </span>
                        ) : qty === 0 ? (
                          <button
                            type="button"
                            onClick={() =>
                              setLineQty(item, activeVar?.key ?? null, mods, item.minQuantity)
                            }
                            className="cursor-pointer rounded-[6px] border border-champagne/35 px-3 py-1.5 text-xs uppercase tracking-wider text-champagne-light hover:bg-champagne hover:text-noir"
                          >
                            + {item.pricingUnit === "piece" ? `${item.minQuantity}` : tRes("add")}
                          </button>
                        ) : (
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() =>
                                setLineQty(
                                  item,
                                  activeVar?.key ?? null,
                                  mods,
                                  qty <= item.minQuantity ? 0 : qty - 1
                                )
                              }
                              className="h-8 w-8 cursor-pointer rounded-[6px] border border-champagne/30 text-sm text-ivory"
                            >
                              −
                            </button>
                            <span className="w-8 text-center text-sm text-champagne-light">
                              {qty}
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                setLineQty(item, activeVar?.key ?? null, mods, qty + 1)
                              }
                              className="h-8 w-8 cursor-pointer rounded-[6px] border border-champagne/30 text-sm text-ivory"
                            >
                              +
                            </button>
                          </div>
                        )}
                      </div>

                      {item.variants.length > 0 && (
                        <div className="flex flex-wrap gap-1.5">
                          {item.variants.map((v) => (
                            <button
                              key={v.key}
                              type="button"
                              onClick={() =>
                                setSelectedVariant((p) => ({ ...p, [item.id]: v.key }))
                              }
                              className={`cursor-pointer rounded-[4px] border px-2 py-0.5 text-[11px] ${
                                activeVar?.key === v.key
                                  ? "border-champagne bg-champagne/20 text-champagne-light"
                                  : "border-champagne/20 text-ivory/70"
                              }`}
                            >
                              {pickVariantLabel(locale, v)} {formatPrice(v.priceGel)}
                            </button>
                          ))}
                        </div>
                      )}

                      {availableNow && item.quickCounts.length > 0 && (
                        <div className="flex flex-wrap gap-1.5">
                          {item.quickCounts.map((c) => (
                            <button
                              key={c}
                              type="button"
                              onClick={() =>
                                setLineQty(item, activeVar?.key ?? null, mods, c)
                              }
                              className={`cursor-pointer rounded-[4px] border px-2 py-0.5 text-[11px] ${
                                qty === c
                                  ? "border-champagne bg-champagne text-noir"
                                  : "border-champagne/20 text-champagne-light"
                              }`}
                            >
                              {formatQuantityLabel(c, item.pricingUnit, tMenu("piecesShort"))}
                            </button>
                          ))}
                        </div>
                      )}

                      {item.modifiers.length > 0 && (
                        <div className="flex flex-wrap gap-1.5">
                          {item.modifiers.map((m) => {
                            const checked = mods.includes(m.key);
                            return (
                              <button
                                key={m.key}
                                type="button"
                                onClick={() =>
                                  setSelectedMods((prev) => {
                                    const cur = prev[item.id] ?? [];
                                    return {
                                      ...prev,
                                      [item.id]: checked
                                        ? cur.filter((x) => x !== m.key)
                                        : [...cur, m.key],
                                    };
                                  })
                                }
                                className={`cursor-pointer rounded-[4px] border px-2 py-0.5 text-[11px] ${
                                  checked
                                    ? "border-emerald-400/50 bg-emerald-500/15 text-emerald-200"
                                    : "border-ivory/15 text-ivory/65"
                                }`}
                              >
                                {checked ? "✓ " : "+ "}
                                {pickVariantLabel(locale, m)}
                                {Number(m.priceDeltaGel) > 0
                                  ? ` (+${formatPrice(m.priceDeltaGel)})`
                                  : ""}
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs uppercase tracking-[0.18em] text-champagne">
                  {t("guestNameLabel")}
                </label>
                <input
                  type="text"
                  required
                  value={guestName}
                  onChange={(e) => setGuestName(e.target.value)}
                  placeholder={t("guestNamePlaceholder")}
                  className="w-full rounded-[6px] border border-champagne/25 bg-noir px-3.5 py-2.5 text-sm text-ivory outline-none focus:border-champagne"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs uppercase tracking-[0.18em] text-champagne">
                  {t("guestPhoneLabel")}
                </label>
                <input
                  type="tel"
                  required
                  value={guestPhone}
                  onChange={(e) => setGuestPhone(e.target.value)}
                  placeholder={t("guestPhonePlaceholder")}
                  className="w-full rounded-[6px] border border-champagne/25 bg-noir px-3.5 py-2.5 text-sm text-ivory outline-none focus:border-champagne"
                />
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs uppercase tracking-[0.18em] text-champagne">
                {t("notesLabel")}
              </label>
              <textarea
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder={t("notesPlaceholder")}
                className="w-full rounded-[6px] border border-champagne/25 bg-noir px-3.5 py-2.5 text-sm text-ivory outline-none focus:border-champagne"
              />
            </div>

            {error && (
              <p className="rounded-[6px] border border-red-400/35 bg-red-500/10 px-4 py-3 text-center text-sm text-red-200">
                {error}
              </p>
            )}

            <div className="flex flex-wrap items-center justify-between gap-4 border-t border-champagne/15 pt-4">
              <div>
                <p className="text-xs uppercase tracking-wider text-ivory-dim">
                  {t("total")}
                </p>
                <p className="font-serif text-2xl text-champagne-light">
                  {total} {tMenu("currency")}
                </p>
              </div>
              <button
                type="submit"
                disabled={submitting}
                className="btn-lux-solid cursor-pointer disabled:opacity-60"
              >
                {submitting ? t("submitting") : t("submit")}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
