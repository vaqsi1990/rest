"use client";

import { useSyncExternalStore } from "react";

export type StaffLocale = "en" | "ka";

const STORAGE_KEY = "nr_staff_locale";
const CHANGE_EVENT = "nr-staff-locale-change";

function subscribe(callback: () => void): () => void {
  const onStorage = (e: StorageEvent) => {
    if (e.key === STORAGE_KEY) callback();
  };
  const onCustom = () => callback();
  window.addEventListener("storage", onStorage);
  window.addEventListener(CHANGE_EVENT, onCustom);
  return () => {
    window.removeEventListener("storage", onStorage);
    window.removeEventListener(CHANGE_EVENT, onCustom);
  };
}

function getSnapshot(): StaffLocale {
  try {
    const val = window.localStorage.getItem(STORAGE_KEY);
    return val === "ka" ? "ka" : "en";
  } catch {
    return "en";
  }
}

function getServerSnapshot(): StaffLocale {
  return "en";
}

export function setStaffLocale(next: StaffLocale): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, next);
  } catch {
    // ignore storage errors
  }
  window.dispatchEvent(new Event(CHANGE_EVENT));
}

export function useStaffLocale(): [StaffLocale, (next: StaffLocale) => void] {
  const locale = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
  return [locale, setStaffLocale];
}

export function tx(locale: StaffLocale, en: string, ka: string): string {
  return locale === "ka" ? ka : en;
}

export function staffPieceUnit(locale: StaffLocale): string {
  return locale === "ka" ? "ცალი" : "pcs";
}

export function staffDishName(
  locale: StaffLocale,
  item: { itemNameEn?: string; itemNameKa?: string; nameEn?: string; nameKa?: string }
): string {
  if (locale === "ka") {
    return item.itemNameKa || item.nameKa || item.itemNameEn || item.nameEn || "";
  }
  return item.itemNameEn || item.nameEn || item.itemNameKa || item.nameKa || "";
}

export function staffVariantName(
  locale: StaffLocale,
  item: { variantLabelEn?: string | null; variantLabelKa?: string | null }
): string {
  if (locale === "ka") {
    return item.variantLabelKa || item.variantLabelEn || "";
  }
  return item.variantLabelEn || item.variantLabelKa || "";
}

export function staffModifierName(
  locale: StaffLocale,
  mod: { labelEn?: string; labelKa?: string }
): string {
  if (locale === "ka") {
    return mod.labelKa || mod.labelEn || "";
  }
  return mod.labelEn || mod.labelKa || "";
}

export function staffOrderStatusLabel(
  locale: StaffLocale,
  status: string
): string {
  const upper = status.trim().toUpperCase();
  if (locale !== "ka") return upper;
  switch (upper) {
    case "NEW":
      return "ახალი";
    case "ACCEPTED":
      return "მიღებული";
    case "PREPARING":
      return "მზადდება";
    case "READY":
      return "მზადაა";
    case "SERVED":
      return "მიტანილია";
    case "CANCELLED":
      return "გაუქმებული";
    case "PAID":
      return "გადახდილი";
    case "UNPAID":
      return "გადაუხდელი";
    default:
      return upper;
  }
}

export function staffReservationStatusLabel(
  locale: StaffLocale,
  status: string
): string {
  const lower = status.trim().toLowerCase();
  if (locale !== "ka") {
    return lower === "all" ? "All" : lower;
  }
  switch (lower) {
    case "all":
      return "ყველა";
    case "pending":
      return "მოლოდინში";
    case "confirmed":
      return "დადასტურებული";
    case "seated":
      return "დამჯდარია";
    case "completed":
      return "დასრულებული";
    case "cancelled":
      return "გაუქმებული";
    default:
      return status;
  }
}

export function staffTableStatusLabel(
  locale: StaffLocale,
  status: string
): string {
  if (locale !== "ka") {
    switch (status) {
      case "AVAILABLE":
        return "Available";
      case "OCCUPIED":
        return "Occupied";
      case "RESERVED":
        return "Reserved";
      case "NEEDS_ATTENTION":
        return "Needs Attention";
      case "BILL_REQUESTED":
        return "Bill Requested";
      default:
        return status;
    }
  }
  switch (status) {
    case "AVAILABLE":
      return "თავისუფალი";
    case "OCCUPIED":
      return "დაკავებული";
    case "RESERVED":
      return "დაჯავშნილი";
    case "NEEDS_ATTENTION":
      return "საჭიროებს ყურადღებას";
    case "BILL_REQUESTED":
      return "ანგარიში მოთხოვნილია";
    default:
      return status;
  }
}

export function staffRequestTypeLabel(
  locale: StaffLocale,
  type: string
): string {
  if (locale !== "ka") {
    switch (type) {
      case "CALL_WAITER":
        return "Waiter Called";
      case "REQUEST_BILL_CASH":
        return "Bill Requested (Cash)";
      case "REQUEST_BILL_CARD":
        return "Bill Requested (Card)";
      default:
        return type;
    }
  }
  switch (type) {
    case "CALL_WAITER":
      return "მიმტანის გამოძახება";
    case "REQUEST_BILL_CASH":
      return "ანგარიში (ნაღდი)";
    case "REQUEST_BILL_CARD":
      return "ანგარიში (ბარათი)";
    default:
      return type;
  }
}

export function staffActionTypeLabel(
  locale: StaffLocale,
  actionType: string
): string {
  if (locale !== "ka") {
    switch (actionType) {
      case "ORDER_CREATED":
        return "Order Placed";
      case "ORDER_SERVED":
        return "Order Served";
      case "REQUEST_ACCEPTED":
        return "Request Accepted";
      case "REQUEST_RESOLVED":
        return "Request Resolved";
      case "PAYMENT_RECORDED":
        return "Payment Recorded";
      case "TABLE_CLOSED":
        return "Table Closed";
      case "RESERVATION_SEATED":
        return "Guests Seated";
      case "RESERVATION_COMPLETED":
        return "Reservation Completed";
      case "TABLE_NOTE_UPDATED":
        return "Table Note Updated";
      default:
        return actionType;
    }
  }
  switch (actionType) {
    case "ORDER_CREATED":
      return "შეკვეთა გაფორმდა";
    case "ORDER_SERVED":
      return "შეკვეთა მიტანილია";
    case "REQUEST_ACCEPTED":
      return "მოთხოვნა მიღებულია";
    case "REQUEST_RESOLVED":
      return "მოთხოვნა დასრულებულია";
    case "PAYMENT_RECORDED":
      return "გადახდა დაფიქსირდა";
    case "TABLE_CLOSED":
      return "მაგიდა დაიხურა";
    case "RESERVATION_SEATED":
      return "სტუმრები დასხდნენ";
    case "RESERVATION_COMPLETED":
      return "ჯავშანი დასრულდა";
    case "TABLE_NOTE_UPDATED":
      return "შენიშვნა განახლდა";
    default:
      return actionType;
  }
}

export function staffCategoryLabel(
  locale: StaffLocale,
  category: string
): string {
  if (locale !== "ka") {
    switch (category) {
      case "all":
        return "All";
      case "starters":
        return "Starters";
      case "mains":
        return "Mains";
      case "desserts":
        return "Desserts";
      case "non_alcohol_drinks":
        return "Non-Alcoholic Drinks";
      case "alcohol_drinks":
        return "Alcoholic Drinks";
      default:
        return category;
    }
  }
  switch (category) {
    case "all":
      return "ყველა";
    case "starters":
      return "სტარტერები";
    case "mains":
      return "ძირითადი კერძები";
    case "desserts":
      return "დესერტები";
    case "non_alcohol_drinks":
      return "უალკოჰოლო სასმელები";
    case "alcohol_drinks":
      return "ალკოჰოლური სასმელები";
    default:
      return category;
  }
}

export function staffStationLabel(
  locale: StaffLocale,
  station: string
): string {
  if (locale !== "ka") {
    if (station === "all") return "All";
    if (station === "bar") return "Bar";
    return "Kitchen";
  }
  if (station === "all") return "ყველა";
  if (station === "bar") return "ბარი";
  return "სამზარეულო";
}

export function staffPaymentMethodLabel(
  locale: StaffLocale,
  method: string
): string {
  const m = method.toLowerCase();
  if (locale === "ka") {
    return m === "card" ? "ბარათი" : "ნაღდი";
  }
  return m === "card" ? "Card" : "Cash";
}

export function staffDietaryLabel(locale: StaffLocale, tag: string): string {
  if (locale !== "ka") {
    return tag.replace(/_/g, " ");
  }
  switch (tag) {
    case "vegetarian":
      return "ვეგეტარიანული";
    case "vegan":
      return "ვეგანური";
    case "gluten_free":
      return "უგლუტენო";
    case "spicy":
      return "ცხარე";
    case "nuts":
      return "ნიგოზი";
    case "dairy":
      return "რძის პროდუქტი";
    case "pork":
      return "ღორის ხორცი";
    case "signature":
      return "საფირმო";
    default:
      return tag;
  }
}

export function staffElapsedLabel(
  locale: StaffLocale,
  iso: string | null,
  nowMs: number
): string {
  if (!iso) return "—";
  const ms = new Date(iso).getTime();
  if (Number.isNaN(ms)) return "—";
  const mins = Math.max(0, Math.floor((nowMs - ms) / 60000));
  if (locale === "ka") {
    return mins === 0 ? "ახლახანს" : `${mins} წთ წინ`;
  }
  return mins === 0 ? "Just now" : `${mins}m ago`;
}
