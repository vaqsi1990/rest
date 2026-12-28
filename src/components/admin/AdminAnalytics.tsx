"use client";

import { useMemo, useState } from "react";
import { getRestaurantDateYMD } from "@/lib/menu-helpers";
import { staffDishName, tx, useStaffLocale } from "@/lib/staff-i18n";
import type { TableOrderRecord } from "@/lib/store";

type RangeKey = "today" | "7d" | "30d" | "all";

function isWithinRange(iso: string, range: RangeKey, nowMs: number): boolean {
  if (range === "all") return true;
  const ms = new Date(iso).getTime();
  if (Number.isNaN(ms)) return false;
  if (range === "today") {
    const orderYmd = getRestaurantDateYMD(new Date(ms));
    const todayYmd = getRestaurantDateYMD(new Date(nowMs));
    return orderYmd !== null && todayYmd !== null && orderYmd === todayYmd;
  }
  const days = range === "7d" ? 7 : 30;
  return ms >= nowMs - days * 24 * 60 * 60 * 1000;
}

export function AdminAnalytics({
  orders,
  nowMs,
}: {
  orders: TableOrderRecord[];
  nowMs: number;
}) {
  const [locale] = useStaffLocale();
  const [range, setRange] = useState<RangeKey>("today");

  const stats = useMemo(() => {
    const inRange = orders.filter((o) =>
      isWithinRange(o.createdAt, range, nowMs)
    );
    const active = inRange.filter((o) => o.status !== "CANCELLED");
    const cancelled = inRange.filter((o) => o.status === "CANCELLED");
    const paid = active.filter((o) => o.paymentStatus === "PAID");
    const unpaid = active.filter((o) => o.paymentStatus !== "PAID");

    const subtotal = active.reduce((s, o) => s + Number(o.subtotalGel), 0);
    const serviceFee = active.reduce(
      (s, o) => s + Number(o.serviceChargeGel),
      0
    );
    const revenue = active.reduce((s, o) => s + Number(o.totalGel), 0);
    const paidSum = paid.reduce((s, o) => s + Number(o.totalGel), 0);
    const unpaidSum = unpaid.reduce((s, o) => s + Number(o.totalGel), 0);
    const avgCheck = active.length > 0 ? revenue / active.length : 0;

    const dishMap = new Map<
      string,
      { nameEn: string; nameKa: string; qty: number; revenue: number }
    >();
    for (const o of active) {
      for (const it of o.items) {
        const key = it.itemNameEn;
        const prev = dishMap.get(key) ?? {
          nameEn: it.itemNameEn,
          nameKa: it.itemNameKa,
          qty: 0,
          revenue: 0,
        };
        prev.qty += it.quantity;
        prev.revenue += Number(it.unitPriceGel) * it.quantity;
        dishMap.set(key, prev);
      }
    }
    const topDishes = Array.from(dishMap.values())
      .sort((a, b) => b.revenue - a.revenue)
      .slice(0, 6);

    return {
      count: active.length,
      cancelledCount: cancelled.length,
      subtotal: subtotal.toFixed(2),
      serviceFee: serviceFee.toFixed(2),
      revenue: revenue.toFixed(2),
      paidSum: paidSum.toFixed(2),
      unpaidSum: unpaidSum.toFixed(2),
      avgCheck: avgCheck.toFixed(2),
      topDishes,
      filteredOrders: inRange,
    };
  }, [orders, range, nowMs]);

  function exportCsv() {
    const header = [
      "OrderNumber",
      "Type",
      "Table",
      "Status",
      "PaymentStatus",
      "PaymentMethod",
      "SubtotalGEL",
      "ServiceChargeGEL",
      "TotalGEL",
      "CreatedAt",
    ];
    const rows = stats.filteredOrders.map((o) =>
      [
        o.orderNumber,
        o.orderType,
        o.tableCode,
        o.status,
        o.paymentStatus,
        o.paymentMethod ?? "",
        o.subtotalGel,
        o.serviceChargeGel,
        o.totalGel,
        o.createdAt,
      ]
        .map((cell) => `"${String(cell).replace(/"/g, '""')}"`)
        .join(",")
    );
    const csv = [header.join(","), ...rows].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `orders-${range}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <section className="space-y-5 rounded-[6px] border border-champagne/20 bg-noir-2 p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-serif text-2xl font-light text-ivory">
            {tx(locale, "Sales Report", "გაყიდვების რეპორტი")}
          </h2>
          <p className="text-xs text-ivory-dim">
            {tx(
              locale,
              "Filter revenue, service charges, payment status, and top dishes.",
              "გაფილტრეთ შემოსავალი, მომსახურების პროცენტი, გადახდები და პოპულარული კერძები."
            )}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {(["today", "7d", "30d", "all"] as const).map((r) => (
            <button
              key={r}
              type="button"
              onClick={() => setRange(r)}
              className={`cursor-pointer rounded-[6px] border px-3 py-1.5 text-xs uppercase tracking-wider ${
                range === r
                  ? "border-champagne bg-champagne text-noir"
                  : "border-champagne/20 text-ivory/75 hover:border-champagne"
              }`}
            >
              {r === "today"
                ? tx(locale, "Today", "დღეს")
                : r === "all"
                  ? tx(locale, "All Time", "სულ")
                  : r === "7d"
                    ? tx(locale, "7d", "7 დღე")
                    : tx(locale, "30d", "30 დღე")}
            </button>
          ))}
          <button
            type="button"
            onClick={exportCsv}
            className="cursor-pointer rounded-[6px] border border-emerald-400/35 bg-emerald-500/10 px-3 py-1.5 text-xs uppercase tracking-wider text-emerald-200 hover:bg-emerald-500/20"
          >
            {tx(locale, "Export CSV", "CSV ექსპორტი")}
          </button>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-[6px] border border-champagne/15 bg-noir p-4">
          <p className="text-[11px] uppercase tracking-wider text-ivory-dim">
            {tx(locale, "Total Revenue", "ჯამური შემოსავალი")}
          </p>
          <p className="mt-1 font-serif text-3xl text-champagne-light">
            {stats.revenue} ₾
          </p>
          <p className="mt-1 text-xs text-ivory/65">
            {stats.count} {tx(locale, "orders", "შეკვეთა")} ·{" "}
            {stats.cancelledCount} {tx(locale, "cancelled", "გაუქმებული")}
          </p>
        </div>
        <div className="rounded-[6px] border border-champagne/15 bg-noir p-4">
          <p className="text-[11px] uppercase tracking-wider text-ivory-dim">
            {tx(locale, "Paid / Unpaid", "გადახდილი / გადაუხდელი")}
          </p>
          <p className="mt-1 font-serif text-2xl text-emerald-200">
            {stats.paidSum} ₾
          </p>
          <p className="mt-1 text-xs text-amber-200">
            {tx(locale, "Unpaid", "გადაუხდელი")}: {stats.unpaidSum} ₾
          </p>
        </div>
        <div className="rounded-[6px] border border-champagne/15 bg-noir p-4">
          <p className="text-[11px] uppercase tracking-wider text-ivory-dim">
            {tx(locale, "Average Check", "საშუალო ჩეკი")}
          </p>
          <p className="mt-1 font-serif text-3xl text-ivory">
            {stats.avgCheck} ₾
          </p>
          <p className="mt-1 text-xs text-ivory/65">
            {tx(locale, "Service fee", "მომსახურება")}: {stats.serviceFee} ₾
          </p>
        </div>
        <div className="rounded-[6px] border border-champagne/15 bg-noir p-4">
          <p className="text-[11px] uppercase tracking-wider text-ivory-dim">
            {tx(locale, "Subtotal (excl. fee)", "ჯამი (მომსახ. გარეშე)")}
          </p>
          <p className="mt-1 font-serif text-3xl text-ivory">
            {stats.subtotal} ₾
          </p>
        </div>
      </div>

      {stats.topDishes.length > 0 && (
        <div className="border-t border-champagne/10 pt-4">
          <p className="mb-2.5 text-xs uppercase tracking-[0.18em] text-champagne">
            {tx(locale, "Top Selling Items", "ყველაზე გაყიდვადი კერძები")}
          </p>
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {stats.topDishes.map((d) => (
              <div
                key={d.nameEn}
                className="flex items-center justify-between rounded-[6px] border border-champagne/15 bg-noir px-3.5 py-2 text-sm"
              >
                <span className="truncate text-ivory">
                  {staffDishName(locale, d)}
                </span>
                <span className="shrink-0 pl-2 text-xs text-champagne-light">
                  {d.qty} · {d.revenue.toFixed(0)} ₾
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
