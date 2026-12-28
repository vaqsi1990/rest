"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState, type FormEvent } from "react";
import type {
  MenuItemRecord,
  ReservationRecord,
  RestaurantSettingsRecord,
  StorageMode,
} from "@/lib/store";

type TabKey = "overview" | "reservations" | "menu" | "settings";

type InitialData = {
  storage: StorageMode;
  menuItems: MenuItemRecord[];
  reservations: ReservationRecord[];
  settings: RestaurantSettingsRecord;
};

type ToastState = { type: "success" | "error"; message: string } | null;

const CATEGORIES = ["starters", "mains", "desserts", "drinks"] as const;
const STATUSES = [
  "pending",
  "confirmed",
  "seated",
  "completed",
  "cancelled",
] as const;

const STATUS_STYLES: Record<string, string> = {
  pending: "border-champagne/50 bg-champagne/15 text-champagne-light",
  confirmed: "border-emerald-400/40 bg-emerald-500/15 text-emerald-200",
  seated: "border-sky-400/40 bg-sky-500/15 text-sky-200",
  completed: "border-ivory/25 bg-white/5 text-ivory/75",
  cancelled: "border-red-400/35 bg-red-500/15 text-red-200",
};

type DishDraft = {
  id?: number;
  slug: string;
  category: string;
  priceGel: string;
  sortOrder: string;
  isFeatured: boolean;
  isAvailable: boolean;
  nameEn: string;
  nameKa: string;
  nameRu: string;
  descriptionEn: string;
  descriptionKa: string;
  descriptionRu: string;
};

function emptyDishDraft(nextSortOrder: number): DishDraft {
  return {
    slug: "",
    category: "mains",
    priceGel: "",
    sortOrder: String(nextSortOrder),
    isFeatured: false,
    isAvailable: true,
    nameEn: "",
    nameKa: "",
    nameRu: "",
    descriptionEn: "",
    descriptionKa: "",
    descriptionRu: "",
  };
}

function dishToDraft(item: MenuItemRecord): DishDraft {
  return {
    id: item.id,
    slug: item.slug,
    category: item.category,
    priceGel: item.priceGel,
    sortOrder: String(item.sortOrder),
    isFeatured: item.isFeatured,
    isAvailable: item.isAvailable,
    nameEn: item.nameEn,
    nameKa: item.nameKa,
    nameRu: item.nameRu,
    descriptionEn: item.descriptionEn,
    descriptionKa: item.descriptionKa,
    descriptionRu: item.descriptionRu,
  };
}

function formatDateTime(value: string): string {
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return value;
  return d.toLocaleString("en-GB", {
    year: "numeric",
    month: "short",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function AdminDashboard({ initialData }: { initialData: InitialData }) {
  const router = useRouter();
  const [tab, setTab] = useState<TabKey>("overview");
  const [storage, setStorage] = useState<StorageMode>(initialData.storage);
  const [menuItems, setMenuItems] = useState<MenuItemRecord[]>(
    initialData.menuItems
  );
  const [reservations, setReservations] = useState<ReservationRecord[]>(
    initialData.reservations
  );
  const [settings, setSettings] = useState<RestaurantSettingsRecord>(
    initialData.settings
  );
  const [toast, setToast] = useState<ToastState>(null);
  const [isRefreshing, setIsRefreshing] = useState(false);

  // Filters
  const [resFilter, setResFilter] = useState<string>("all");
  const [resQuery, setResQuery] = useState("");
  const [menuFilter, setMenuFilter] = useState<string>("all");
  const [menuQuery, setMenuQuery] = useState("");

  // Modals
  const [dishDraft, setDishDraft] = useState<DishDraft | null>(null);
  const [savingDish, setSavingDish] = useState(false);
  const [newBookingOpen, setNewBookingOpen] = useState(false);
  const [savingBooking, setSavingBooking] = useState(false);
  const [bookingDraft, setBookingDraft] = useState({
    guestName: "",
    email: "",
    phone: "",
    guests: "2",
    reservationDate: "",
    status: "confirmed",
    tableNumber: "",
    notes: "",
    internalNotes: "",
  });

  // Inline reservation edits (tableNumber / internalNotes)
  const [resEdits, setResEdits] = useState<
    Record<number, { tableNumber: string; internalNotes: string }>
  >({});

  // Settings draft
  const [savingSettings, setSavingSettings] = useState(false);

  function showToast(type: "success" | "error", message: string) {
    setToast({ type, message });
    window.setTimeout(() => {
      setToast((prev) => (prev?.message === message ? null : prev));
    }, 3800);
  }

  async function refreshAll() {
    setIsRefreshing(true);
    try {
      const res = await fetch("/api/admin/overview", { cache: "no-store" });
      if (res.status === 401) {
        router.refresh();
        return;
      }
      if (!res.ok) throw new Error("Failed");
      const data = (await res.json()) as InitialData;
      setStorage(data.storage);
      setMenuItems(data.menuItems);
      setReservations(data.reservations);
      setSettings(data.settings);
      showToast("success", "Data refreshed.");
    } catch {
      showToast("error", "Could not refresh data.");
    } finally {
      setIsRefreshing(false);
    }
  }

  async function handleLogout() {
    await fetch("/api/admin/logout", { method: "POST" });
    router.refresh();
  }

  /* ------------------------------ Derived stats ----------------------------- */

  const stats = useMemo(() => {
    const pendingRes = reservations.filter((r) => r.status === "pending").length;
    const confirmedRes = reservations.filter(
      (r) => r.status === "confirmed" || r.status === "seated"
    ).length;
    const availableMenu = menuItems.filter((m) => m.isAvailable).length;
    const featuredMenu = menuItems.filter((m) => m.isFeatured).length;
    return {
      totalRes: reservations.length,
      pendingRes,
      confirmedRes,
      totalMenu: menuItems.length,
      availableMenu,
      featuredMenu,
    };
  }, [reservations, menuItems]);

  const filteredReservations = useMemo(() => {
    const q = resQuery.trim().toLowerCase();
    return reservations.filter((r) => {
      const statusOk = resFilter === "all" || r.status === resFilter;
      const queryOk =
        !q ||
        r.guestName.toLowerCase().includes(q) ||
        r.email.toLowerCase().includes(q) ||
        r.phone.toLowerCase().includes(q) ||
        (r.tableNumber ?? "").toLowerCase().includes(q);
      return statusOk && queryOk;
    });
  }, [reservations, resFilter, resQuery]);

  const filteredMenu = useMemo(() => {
    const q = menuQuery.trim().toLowerCase();
    return menuItems.filter((m) => {
      const catOk = menuFilter === "all" || m.category === menuFilter;
      const queryOk =
        !q ||
        m.nameEn.toLowerCase().includes(q) ||
        m.nameKa.toLowerCase().includes(q) ||
        m.nameRu.toLowerCase().includes(q) ||
        m.slug.toLowerCase().includes(q);
      return catOk && queryOk;
    });
  }, [menuItems, menuFilter, menuQuery]);

  /* ---------------------------- Reservation CRUD ---------------------------- */

  async function patchReservation(
    id: number,
    patch: Record<string, unknown>,
    successMsg: string
  ) {
    try {
      const res = await fetch(`/api/admin/reservations/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(patch),
      });
      if (res.status === 401) {
        router.refresh();
        return;
      }
      if (!res.ok) throw new Error("Failed");
      const data = (await res.json()) as { reservation: ReservationRecord };
      setReservations((prev) =>
        prev.map((r) => (r.id === id ? data.reservation : r))
      );
      showToast("success", successMsg);
    } catch {
      showToast("error", "Could not update reservation.");
    }
  }

  async function handleDeleteReservation(id: number) {
    if (!window.confirm("Delete this reservation permanently?")) return;
    try {
      const res = await fetch(`/api/admin/reservations/${id}`, {
        method: "DELETE",
      });
      if (res.status === 401) {
        router.refresh();
        return;
      }
      if (!res.ok) throw new Error("Failed");
      setReservations((prev) => prev.filter((r) => r.id !== id));
      showToast("success", "Reservation deleted.");
    } catch {
      showToast("error", "Could not delete reservation.");
    }
  }

  async function handleCreateBooking(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSavingBooking(true);
    try {
      const res = await fetch("/api/admin/reservations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...bookingDraft,
          guests: Number(bookingDraft.guests),
        }),
      });
      if (res.status === 401) {
        router.refresh();
        return;
      }
      const data = (await res.json().catch(() => null)) as {
        reservation?: ReservationRecord;
        error?: string;
      } | null;
      if (!res.ok || !data?.reservation) {
        showToast("error", "Please fill out all required booking fields.");
        return;
      }
      setReservations((prev) => [data.reservation!, ...prev]);
      setNewBookingOpen(false);
      setBookingDraft({
        guestName: "",
        email: "",
        phone: "",
        guests: "2",
        reservationDate: "",
        status: "confirmed",
        tableNumber: "",
        notes: "",
        internalNotes: "",
      });
      showToast("success", "Booking created.");
    } catch {
      showToast("error", "Could not create booking.");
    } finally {
      setSavingBooking(false);
    }
  }

  /* -------------------------------- Menu CRUD ------------------------------- */

  async function toggleDishFlag(
    item: MenuItemRecord,
    field: "isAvailable" | "isFeatured"
  ) {
    try {
      const res = await fetch(`/api/admin/menu/${item.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ [field]: !item[field] }),
      });
      if (res.status === 401) {
        router.refresh();
        return;
      }
      if (!res.ok) throw new Error("Failed");
      const data = (await res.json()) as { item: MenuItemRecord };
      setMenuItems((prev) =>
        prev.map((m) => (m.id === item.id ? data.item : m))
      );
      showToast(
        "success",
        field === "isAvailable"
          ? `${item.nameEn} marked ${data.item.isAvailable ? "available" : "hidden"}.`
          : `${item.nameEn} ${data.item.isFeatured ? "featured" : "unfeatured"}.`
      );
    } catch {
      showToast("error", "Could not update dish.");
    }
  }

  async function handleSaveDish(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!dishDraft) return;
    setSavingDish(true);

    const isEditing = Boolean(dishDraft.id);
    const url = isEditing
      ? `/api/admin/menu/${dishDraft.id}`
      : "/api/admin/menu";
    const method = isEditing ? "PATCH" : "POST";

    try {
      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...dishDraft,
          priceGel: Number(dishDraft.priceGel),
          sortOrder: Number(dishDraft.sortOrder) || 0,
        }),
      });
      if (res.status === 401) {
        router.refresh();
        return;
      }
      const data = (await res.json().catch(() => null)) as {
        item?: MenuItemRecord;
        error?: string;
      } | null;
      if (res.status === 409) {
        showToast("error", "A dish with that slug already exists.");
        return;
      }
      if (!res.ok || !data?.item) {
        showToast("error", "Please fill out all required dish fields.");
        return;
      }
      setMenuItems((prev) => {
        const next = isEditing
          ? prev.map((m) => (m.id === data.item!.id ? data.item! : m))
          : [...prev, data.item!];
        return next.sort((a, b) =>
          a.sortOrder !== b.sortOrder ? a.sortOrder - b.sortOrder : a.id - b.id
        );
      });
      setDishDraft(null);
      showToast("success", isEditing ? "Dish updated." : "Dish added to menu.");
    } catch {
      showToast("error", "Could not save dish.");
    } finally {
      setSavingDish(false);
    }
  }

  async function handleDeleteDish(item: MenuItemRecord) {
    if (!window.confirm(`Delete "${item.nameEn}" from the menu?`)) return;
    try {
      const res = await fetch(`/api/admin/menu/${item.id}`, {
        method: "DELETE",
      });
      if (res.status === 401) {
        router.refresh();
        return;
      }
      if (!res.ok) throw new Error("Failed");
      setMenuItems((prev) => prev.filter((m) => m.id !== item.id));
      showToast("success", "Dish deleted.");
    } catch {
      showToast("error", "Could not delete dish.");
    }
  }

  /* -------------------------------- Settings -------------------------------- */

  async function handleSaveSettings(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSavingSettings(true);
    try {
      const res = await fetch("/api/admin/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          restaurantName: settings.restaurantName,
          phone: settings.phone,
          email: settings.email,
          addressEn: settings.addressEn,
          addressKa: settings.addressKa,
          addressRu: settings.addressRu,
          hoursEn: settings.hoursEn,
          hoursKa: settings.hoursKa,
          hoursRu: settings.hoursRu,
          maxPartySize: Number(settings.maxPartySize),
          reservationsOpen: settings.reservationsOpen,
        }),
      });
      if (res.status === 401) {
        router.refresh();
        return;
      }
      const data = (await res.json().catch(() => null)) as {
        settings?: RestaurantSettingsRecord;
      } | null;
      if (!res.ok || !data?.settings) {
        showToast("error", "Please check all settings fields.");
        return;
      }
      setSettings(data.settings);
      showToast("success", "Restaurant settings saved.");
    } catch {
      showToast("error", "Could not save settings.");
    } finally {
      setSavingSettings(false);
    }
  }

  const tabs: { key: TabKey; label: string; count?: number }[] = [
    { key: "overview", label: "Overview" },
    {
      key: "reservations",
      label: "Reservations",
      count: stats.pendingRes > 0 ? stats.pendingRes : undefined,
    },
    { key: "menu", label: "Menu", count: stats.totalMenu },
    { key: "settings", label: "Settings" },
  ];

  return (
    <div className="min-h-screen bg-noir text-ivory">
      {/* Top Bar */}
      <header className="sticky top-0 z-30 border-b border-champagne/15 bg-noir/95 backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-4 py-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-4">
            <span className="h-2.5 w-2.5 rotate-45 border border-champagne bg-champagne/30" />
            <div>
              <p className="font-serif text-xl font-light uppercase tracking-[0.22em] text-ivory">
                {settings.restaurantName}
              </p>
              <p className="text-[11px] uppercase tracking-[0.24em] text-champagne">
                Admin Console
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <span
              className={`inline-flex items-center gap-2 rounded-[6px] border px-3 py-1.5 text-xs tracking-wider ${
                storage === "neon"
                  ? "border-emerald-400/35 bg-emerald-500/10 text-emerald-200"
                  : "border-champagne/35 bg-champagne/10 text-champagne-light"
              }`}
            >
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  storage === "neon" ? "bg-emerald-400" : "bg-champagne"
                }`}
              />
              {storage === "neon" ? "Neon PostgreSQL" : "Local Dev Store"}
            </span>

            <button
              type="button"
              onClick={refreshAll}
              disabled={isRefreshing}
              className="cursor-pointer rounded-[6px] border border-champagne/25 px-3.5 py-2 text-xs uppercase tracking-[0.16em] text-ivory/80 transition-colors hover:border-champagne hover:text-champagne-light disabled:opacity-50"
            >
              {isRefreshing ? "Refreshing…" : "Refresh"}
            </button>

            <Link
              href="/en"
              target="_blank"
              className="rounded-[6px] border border-champagne/25 px-3.5 py-2 text-xs uppercase tracking-[0.16em] text-ivory/80 transition-colors hover:border-champagne hover:text-champagne-light"
            >
              View Site ↗
            </Link>

            <button
              type="button"
              onClick={handleLogout}
              className="cursor-pointer rounded-[6px] border border-red-400/30 px-3.5 py-2 text-xs uppercase tracking-[0.16em] text-red-200/90 transition-colors hover:border-red-400/70 hover:bg-red-500/10"
            >
              Sign Out
            </button>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="mx-auto flex max-w-7xl gap-6 overflow-x-auto px-4 sm:px-6 lg:px-8">
          {tabs.map((item) => {
            const active = tab === item.key;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => setTab(item.key)}
                className={`relative flex cursor-pointer items-center gap-2 whitespace-nowrap pb-3.5 pt-1 text-[13px] uppercase tracking-[0.2em] transition-colors ${
                  active
                    ? "text-champagne-light"
                    : "text-ivory/55 hover:text-ivory"
                }`}
              >
                <span>{item.label}</span>
                {item.count !== undefined && (
                  <span className="rounded-[4px] border border-champagne/30 bg-champagne/10 px-1.5 py-0.5 text-[11px] leading-none text-champagne-light">
                    {item.count}
                  </span>
                )}
                {active && (
                  <span className="double-rule absolute inset-x-0 bottom-0" />
                )}
              </button>
            );
          })}
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
        {storage === "local" && (
          <div className="mb-8 rounded-[6px] border border-champagne/25 bg-noir-2 px-5 py-3.5 text-sm text-ivory/80">
            Running on persistent local storage (
            <code className="text-champagne-light">.data/local-store.json</code>
            ). Add your Neon{" "}
            <code className="text-champagne-light">DATABASE_URL</code> in{" "}
            <code className="text-champagne-light">.env.local</code> and run{" "}
            <code className="text-champagne-light">
              npm run db:push &amp;&amp; npm run db:seed
            </code>{" "}
            to switch to PostgreSQL.
          </div>
        )}

        {/* Toast */}
        {toast && (
          <div
            role="status"
            className={`fixed right-5 bottom-5 z-50 rounded-[6px] border px-5 py-3.5 text-sm shadow-2xl backdrop-blur-md ${
              toast.type === "success"
                ? "border-emerald-400/40 bg-noir-2/95 text-emerald-200"
                : "border-red-400/40 bg-noir-2/95 text-red-200"
            }`}
          >
            {toast.message}
          </div>
        )}

        {/* -------------------------------- OVERVIEW -------------------------------- */}
        {tab === "overview" && (
          <div className="space-y-10">
            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
              <div className="rounded-[6px] border border-champagne/20 bg-noir-2 p-6">
                <p className="text-xs uppercase tracking-[0.2em] text-ivory-dim">
                  Reservations
                </p>
                <p className="mt-3 font-serif text-4xl font-light text-champagne-light">
                  {stats.totalRes}
                </p>
                <p className="mt-2 text-sm text-ivory/70">
                  {stats.pendingRes} pending · {stats.confirmedRes} confirmed
                </p>
              </div>

              <div className="rounded-[6px] border border-champagne/20 bg-noir-2 p-6">
                <p className="text-xs uppercase tracking-[0.2em] text-ivory-dim">
                  Menu Dishes
                </p>
                <p className="mt-3 font-serif text-4xl font-light text-champagne-light">
                  {stats.availableMenu}
                  <span className="text-xl text-ivory/40">
                    {" "}
                    / {stats.totalMenu}
                  </span>
                </p>
                <p className="mt-2 text-sm text-ivory/70">Visible on site</p>
              </div>

              <div className="rounded-[6px] border border-champagne/20 bg-noir-2 p-6">
                <p className="text-xs uppercase tracking-[0.2em] text-ivory-dim">
                  Featured Picks
                </p>
                <p className="mt-3 font-serif text-4xl font-light text-champagne-light">
                  {stats.featuredMenu}
                </p>
                <p className="mt-2 text-sm text-ivory/70">
                  Prioritized on homepage
                </p>
              </div>

              <div className="rounded-[6px] border border-champagne/20 bg-noir-2 p-6">
                <p className="text-xs uppercase tracking-[0.2em] text-ivory-dim">
                  Online Bookings
                </p>
                <p
                  className={`mt-3 font-serif text-4xl font-light ${
                    settings.reservationsOpen
                      ? "text-emerald-200"
                      : "text-red-200"
                  }`}
                >
                  {settings.reservationsOpen ? "Open" : "Paused"}
                </p>
                <p className="mt-2 text-sm text-ivory/70">
                  Max party: {settings.maxPartySize} guests
                </p>
              </div>
            </div>

            <section className="rounded-[6px] border border-champagne/20 bg-noir-2 p-6 sm:p-8">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h2 className="font-serif text-2xl font-light text-ivory">
                    Recent Reservations
                  </h2>
                  <p className="mt-1 text-sm text-ivory-dim">
                    Latest requests from your booking modal.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setTab("reservations")}
                  className="btn-lux cursor-pointer px-5! py-2.5!"
                >
                  Manage All
                </button>
              </div>

              {reservations.length === 0 ? (
                <p className="mt-8 rounded-[6px] border border-dashed border-champagne/20 py-10 text-center text-sm text-ivory-dim">
                  No reservations yet. Bookings submitted on your website will
                  appear here.
                </p>
              ) : (
                <div className="mt-6 divide-y divide-champagne/10">
                  {reservations.slice(0, 5).map((r) => (
                    <div
                      key={r.id}
                      className="flex flex-col justify-between gap-4 py-4 sm:flex-row sm:items-center"
                    >
                      <div>
                        <div className="flex flex-wrap items-center gap-3">
                          <span className="font-serif text-xl text-ivory">
                            {r.guestName}
                          </span>
                          <span
                            className={`rounded-[4px] border px-2 py-0.5 text-[11px] uppercase tracking-[0.14em] ${
                              STATUS_STYLES[r.status] ?? STATUS_STYLES.pending
                            }`}
                          >
                            {r.status}
                          </span>
                        </div>
                        <p className="mt-1 text-sm text-ivory/75">
                          {r.email} · {r.phone} · {r.guests} guests ·{" "}
                          {formatDateTime(r.reservationDate)}
                        </p>
                      </div>

                      {r.status === "pending" && (
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() =>
                              patchReservation(
                                r.id,
                                { status: "confirmed" },
                                `Confirmed booking for ${r.guestName}.`
                              )
                            }
                            className="cursor-pointer rounded-[6px] border border-emerald-400/40 bg-emerald-500/10 px-3.5 py-1.5 text-xs uppercase tracking-wider text-emerald-200 transition-colors hover:bg-emerald-500/20"
                          >
                            Confirm
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              patchReservation(
                                r.id,
                                { status: "cancelled" },
                                `Cancelled booking for ${r.guestName}.`
                              )
                            }
                            className="cursor-pointer rounded-[6px] border border-red-400/35 px-3.5 py-1.5 text-xs uppercase tracking-wider text-red-200 transition-colors hover:bg-red-500/10"
                          >
                            Cancel
                          </button>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>
        )}

        {/* ------------------------------ RESERVATIONS ------------------------------ */}
        {tab === "reservations" && (
          <div className="space-y-6">
            <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
              <div className="flex flex-wrap gap-2">
                {(["all", ...STATUSES] as const).map((status) => (
                  <button
                    key={status}
                    type="button"
                    onClick={() => setResFilter(status)}
                    className={`cursor-pointer rounded-[6px] border px-3.5 py-2 text-xs uppercase tracking-[0.16em] transition-colors ${
                      resFilter === status
                        ? "border-champagne bg-champagne text-noir"
                        : "border-champagne/20 text-ivory/70 hover:border-champagne/60"
                    }`}
                  >
                    {status}
                  </button>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <input
                  type="search"
                  value={resQuery}
                  onChange={(e) => setResQuery(e.target.value)}
                  placeholder="Search name, email, phone…"
                  className="w-full rounded-[6px] border border-champagne/25 bg-noir-2 px-4 py-2 text-sm text-ivory outline-none placeholder:text-ivory/35 focus:border-champagne sm:w-64"
                />
                <button
                  type="button"
                  onClick={() => setNewBookingOpen(true)}
                  className="btn-lux-solid cursor-pointer whitespace-nowrap px-5! py-2.5!"
                >
                  + New Booking
                </button>
              </div>
            </div>

            {filteredReservations.length === 0 ? (
              <div className="rounded-[6px] border border-dashed border-champagne/20 bg-noir-2 py-16 text-center text-sm text-ivory-dim">
                No reservations match your filter.
              </div>
            ) : (
              <div className="space-y-4">
                {filteredReservations.map((r) => {
                  const edit = resEdits[r.id] ?? {
                    tableNumber: r.tableNumber ?? "",
                    internalNotes: r.internalNotes ?? "",
                  };
                  const dirty =
                    edit.tableNumber !== (r.tableNumber ?? "") ||
                    edit.internalNotes !== (r.internalNotes ?? "");

                  return (
                    <article
                      key={r.id}
                      className="rounded-[6px] border border-champagne/20 bg-noir-2 p-6"
                    >
                      <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-start">
                        <div className="space-y-2">
                          <div className="flex flex-wrap items-center gap-3">
                            <h3 className="font-serif text-2xl font-light text-ivory">
                              {r.guestName}
                            </h3>
                            <span
                              className={`rounded-[4px] border px-2.5 py-0.5 text-[11px] uppercase tracking-[0.14em] ${
                                STATUS_STYLES[r.status] ?? STATUS_STYLES.pending
                              }`}
                            >
                              {r.status}
                            </span>
                            <span className="text-xs uppercase tracking-wider text-ivory-dim">
                              #{r.id} · {r.locale.toUpperCase()}
                            </span>
                          </div>

                          <div className="flex flex-wrap gap-x-5 gap-y-1 text-sm text-ivory/80">
                            <a
                              href={`mailto:${r.email}`}
                              className="text-champagne-light hover:underline"
                            >
                              {r.email}
                            </a>
                            <a
                              href={`tel:${r.phone}`}
                              className="hover:text-champagne-light"
                            >
                              {r.phone}
                            </a>
                            <span>{r.guests} guests</span>
                            <span>{formatDateTime(r.reservationDate)}</span>
                          </div>

                          {r.notes && (
                            <p className="text-sm italic text-ivory/75">
                              Guest note: “{r.notes}”
                            </p>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-2.5">
                          <select
                            aria-label={`Status for ${r.guestName}`}
                            value={r.status}
                            onChange={(e) =>
                              patchReservation(
                                r.id,
                                { status: e.target.value },
                                `Status updated to ${e.target.value}.`
                              )
                            }
                            className="cursor-pointer rounded-[6px] border border-champagne/30 bg-noir px-3 py-2 text-xs uppercase tracking-wider text-ivory outline-none focus:border-champagne"
                          >
                            {STATUSES.map((st) => (
                              <option key={st} value={st}>
                                {st}
                              </option>
                            ))}
                          </select>

                          <button
                            type="button"
                            onClick={() => handleDeleteReservation(r.id)}
                            className="cursor-pointer rounded-[6px] border border-red-400/30 px-3 py-2 text-xs uppercase tracking-wider text-red-200 transition-colors hover:bg-red-500/10"
                          >
                            Delete
                          </button>
                        </div>
                      </div>

                      <div className="mt-5 grid gap-3 border-t border-champagne/10 pt-4 sm:grid-cols-[160px_1fr_auto]">
                        <input
                          type="text"
                          value={edit.tableNumber}
                          onChange={(e) =>
                            setResEdits((prev) => ({
                              ...prev,
                              [r.id]: {
                                ...edit,
                                tableNumber: e.target.value,
                              },
                            }))
                          }
                          placeholder="Table # (e.g. T-4)"
                          className="rounded-[6px] border border-champagne/20 bg-noir px-3 py-2 text-sm text-ivory outline-none placeholder:text-ivory/35 focus:border-champagne"
                        />
                        <input
                          type="text"
                          value={edit.internalNotes}
                          onChange={(e) =>
                            setResEdits((prev) => ({
                              ...prev,
                              [r.id]: {
                                ...edit,
                                internalNotes: e.target.value,
                              },
                            }))
                          }
                          placeholder="Internal staff notes…"
                          className="rounded-[6px] border border-champagne/20 bg-noir px-3 py-2 text-sm text-ivory outline-none placeholder:text-ivory/35 focus:border-champagne"
                        />
                        <button
                          type="button"
                          disabled={!dirty}
                          onClick={() =>
                            patchReservation(
                              r.id,
                              {
                                tableNumber: edit.tableNumber,
                                internalNotes: edit.internalNotes,
                              },
                              "Table & staff notes saved."
                            )
                          }
                          className="cursor-pointer rounded-[6px] border border-champagne/40 px-4 py-2 text-xs uppercase tracking-wider text-champagne-light transition-colors hover:bg-champagne hover:text-noir disabled:cursor-not-allowed disabled:opacity-35"
                        >
                          Save
                        </button>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* ---------------------------------- MENU ---------------------------------- */}
        {tab === "menu" && (
          <div className="space-y-6">
            <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
              <div className="flex flex-wrap gap-2">
                {(["all", ...CATEGORIES] as const).map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setMenuFilter(cat)}
                    className={`cursor-pointer rounded-[6px] border px-3.5 py-2 text-xs uppercase tracking-[0.16em] transition-colors ${
                      menuFilter === cat
                        ? "border-champagne bg-champagne text-noir"
                        : "border-champagne/20 text-ivory/70 hover:border-champagne/60"
                    }`}
                  >
                    {cat}
                  </button>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <input
                  type="search"
                  value={menuQuery}
                  onChange={(e) => setMenuQuery(e.target.value)}
                  placeholder="Search dishes…"
                  className="w-full rounded-[6px] border border-champagne/25 bg-noir-2 px-4 py-2 text-sm text-ivory outline-none placeholder:text-ivory/35 focus:border-champagne sm:w-56"
                />
                <button
                  type="button"
                  onClick={() =>
                    setDishDraft(emptyDishDraft(menuItems.length))
                  }
                  className="btn-lux-solid cursor-pointer whitespace-nowrap px-5! py-2.5!"
                >
                  + Add Dish
                </button>
              </div>
            </div>

            {filteredMenu.length === 0 ? (
              <div className="rounded-[6px] border border-dashed border-champagne/20 bg-noir-2 py-16 text-center text-sm text-ivory-dim">
                No dishes match your filter.
              </div>
            ) : (
              <div className="overflow-hidden rounded-[6px] border border-champagne/20 bg-noir-2">
                <div className="divide-y divide-champagne/10">
                  {filteredMenu.map((item) => (
                    <div
                      key={item.id}
                      className="flex flex-col justify-between gap-4 p-5 lg:flex-row lg:items-center"
                    >
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-3">
                          <h3 className="font-serif text-2xl font-light text-champagne-light">
                            {item.nameEn}
                          </h3>
                          <span className="rounded-[4px] border border-champagne/25 px-2 py-0.5 text-[11px] uppercase tracking-wider text-ivory/75">
                            {item.category}
                          </span>
                          <span className="font-sans text-base text-ivory">
                            {Number(item.priceGel).toFixed(2)} ₾
                          </span>
                        </div>
                        <p className="mt-1 text-sm text-ivory/70">
                          {item.nameKa} · {item.nameRu}
                        </p>
                        <p className="mt-1.5 text-sm font-light text-ivory/60">
                          {item.descriptionEn}
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => toggleDishFlag(item, "isFeatured")}
                          className={`cursor-pointer rounded-[6px] border px-3 py-1.5 text-xs uppercase tracking-wider transition-colors ${
                            item.isFeatured
                              ? "border-champagne bg-champagne/20 text-champagne-light"
                              : "border-champagne/20 text-ivory/55 hover:border-champagne/50"
                          }`}
                        >
                          {item.isFeatured ? "★ Featured" : "Feature"}
                        </button>

                        <button
                          type="button"
                          onClick={() => toggleDishFlag(item, "isAvailable")}
                          className={`cursor-pointer rounded-[6px] border px-3 py-1.5 text-xs uppercase tracking-wider transition-colors ${
                            item.isAvailable
                              ? "border-emerald-400/40 bg-emerald-500/15 text-emerald-200"
                              : "border-ivory/20 bg-white/5 text-ivory/50"
                          }`}
                        >
                          {item.isAvailable ? "Visible" : "Hidden"}
                        </button>

                        <button
                          type="button"
                          onClick={() => setDishDraft(dishToDraft(item))}
                          className="cursor-pointer rounded-[6px] border border-champagne/30 px-3 py-1.5 text-xs uppercase tracking-wider text-ivory/85 transition-colors hover:border-champagne hover:text-champagne-light"
                        >
                          Edit
                        </button>

                        <button
                          type="button"
                          onClick={() => handleDeleteDish(item)}
                          className="cursor-pointer rounded-[6px] border border-red-400/30 px-3 py-1.5 text-xs uppercase tracking-wider text-red-200 transition-colors hover:bg-red-500/10"
                        >
                          Delete
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* -------------------------------- SETTINGS -------------------------------- */}
        {tab === "settings" && (
          <form
            onSubmit={handleSaveSettings}
            className="mx-auto max-w-4xl space-y-8 rounded-[6px] border border-champagne/20 bg-noir-2 p-7 sm:p-10"
          >
            <div className="flex flex-wrap items-center justify-between gap-4 border-b border-champagne/15 pb-6">
              <div>
                <h2 className="font-serif text-3xl font-light text-ivory">
                  Restaurant Settings
                </h2>
                <p className="mt-1 text-sm text-ivory-dim">
                  Changes appear in the site footer and booking limits
                  immediately.
                </p>
              </div>

              <label className="inline-flex cursor-pointer items-center gap-3 rounded-[6px] border border-champagne/25 px-4 py-2.5 text-sm text-ivory">
                <input
                  type="checkbox"
                  checked={settings.reservationsOpen}
                  onChange={(e) =>
                    setSettings({
                      ...settings,
                      reservationsOpen: e.target.checked,
                    })
                  }
                  className="h-4 w-4 accent-[#b89b6a]"
                />
                <span>Accepting Online Reservations</span>
              </label>
            </div>

            <div className="grid gap-6 sm:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-xs uppercase tracking-[0.2em] text-champagne">
                  Restaurant Name
                </label>
                <input
                  type="text"
                  required
                  value={settings.restaurantName}
                  onChange={(e) =>
                    setSettings({ ...settings, restaurantName: e.target.value })
                  }
                  className="w-full rounded-[6px] border border-champagne/25 bg-noir px-4 py-2.5 text-sm text-ivory outline-none focus:border-champagne"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs uppercase tracking-[0.2em] text-champagne">
                  Max Party Size
                </label>
                <input
                  type="number"
                  min={1}
                  max={50}
                  required
                  value={settings.maxPartySize}
                  onChange={(e) =>
                    setSettings({
                      ...settings,
                      maxPartySize: Number(e.target.value) || 1,
                    })
                  }
                  className="w-full rounded-[6px] border border-champagne/25 bg-noir px-4 py-2.5 text-sm text-ivory outline-none focus:border-champagne"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs uppercase tracking-[0.2em] text-champagne">
                  Phone Number
                </label>
                <input
                  type="text"
                  required
                  value={settings.phone}
                  onChange={(e) =>
                    setSettings({ ...settings, phone: e.target.value })
                  }
                  className="w-full rounded-[6px] border border-champagne/25 bg-noir px-4 py-2.5 text-sm text-ivory outline-none focus:border-champagne"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs uppercase tracking-[0.2em] text-champagne">
                  Contact Email
                </label>
                <input
                  type="email"
                  required
                  value={settings.email}
                  onChange={(e) =>
                    setSettings({ ...settings, email: e.target.value })
                  }
                  className="w-full rounded-[6px] border border-champagne/25 bg-noir px-4 py-2.5 text-sm text-ivory outline-none focus:border-champagne"
                />
              </div>
            </div>

            <div className="grid gap-6 border-t border-champagne/10 pt-6 sm:grid-cols-3">
              <div>
                <label className="mb-1.5 block text-xs uppercase tracking-[0.2em] text-champagne">
                  Address (EN)
                </label>
                <input
                  type="text"
                  required
                  value={settings.addressEn}
                  onChange={(e) =>
                    setSettings({ ...settings, addressEn: e.target.value })
                  }
                  className="w-full rounded-[6px] border border-champagne/25 bg-noir px-4 py-2.5 text-sm text-ivory outline-none focus:border-champagne"
                />
              </div>
              <div>
                <label className="mb-1.5 block text-xs uppercase tracking-[0.2em] text-champagne">
                  Address (KA)
                </label>
                <input
                  type="text"
                  required
                  value={settings.addressKa}
                  onChange={(e) =>
                    setSettings({ ...settings, addressKa: e.target.value })
                  }
                  className="w-full rounded-[6px] border border-champagne/25 bg-noir px-4 py-2.5 text-sm text-ivory outline-none focus:border-champagne"
                />
              </div>
              <div>
                <label className="mb-1.5 block text-xs uppercase tracking-[0.2em] text-champagne">
                  Address (RU)
                </label>
                <input
                  type="text"
                  required
                  value={settings.addressRu}
                  onChange={(e) =>
                    setSettings({ ...settings, addressRu: e.target.value })
                  }
                  className="w-full rounded-[6px] border border-champagne/25 bg-noir px-4 py-2.5 text-sm text-ivory outline-none focus:border-champagne"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs uppercase tracking-[0.2em] text-champagne">
                  Hours (EN)
                </label>
                <input
                  type="text"
                  required
                  value={settings.hoursEn}
                  onChange={(e) =>
                    setSettings({ ...settings, hoursEn: e.target.value })
                  }
                  className="w-full rounded-[6px] border border-champagne/25 bg-noir px-4 py-2.5 text-sm text-ivory outline-none focus:border-champagne"
                />
              </div>
              <div>
                <label className="mb-1.5 block text-xs uppercase tracking-[0.2em] text-champagne">
                  Hours (KA)
                </label>
                <input
                  type="text"
                  required
                  value={settings.hoursKa}
                  onChange={(e) =>
                    setSettings({ ...settings, hoursKa: e.target.value })
                  }
                  className="w-full rounded-[6px] border border-champagne/25 bg-noir px-4 py-2.5 text-sm text-ivory outline-none focus:border-champagne"
                />
              </div>
              <div>
                <label className="mb-1.5 block text-xs uppercase tracking-[0.2em] text-champagne">
                  Hours (RU)
                </label>
                <input
                  type="text"
                  required
                  value={settings.hoursRu}
                  onChange={(e) =>
                    setSettings({ ...settings, hoursRu: e.target.value })
                  }
                  className="w-full rounded-[6px] border border-champagne/25 bg-noir px-4 py-2.5 text-sm text-ivory outline-none focus:border-champagne"
                />
              </div>
            </div>

            <div className="flex justify-end pt-2">
              <button
                type="submit"
                disabled={savingSettings}
                className="btn-lux-solid cursor-pointer disabled:opacity-60"
              >
                {savingSettings ? "Saving…" : "Save Settings"}
              </button>
            </div>
          </form>
        )}
      </main>

      {/* --------------------------- DISH EDITOR MODAL ---------------------------- */}
      {dishDraft && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-noir/85 p-4 backdrop-blur-md"
          onClick={(e) => {
            if (e.target === e.currentTarget) setDishDraft(null);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            className="animate-modal-in relative max-h-[90svh] w-full max-w-3xl overflow-y-auto rounded-[6px] border border-champagne/30 bg-noir-2 p-7 shadow-2xl sm:p-10"
          >
            <button
              type="button"
              onClick={() => setDishDraft(null)}
              aria-label="Close dish editor"
              className="absolute top-5 right-5 inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-[6px] border border-champagne/25 text-ivory/80 hover:border-champagne"
            >
              ×
            </button>

            <h2 className="font-serif text-3xl font-light text-ivory">
              {dishDraft.id ? "Edit Dish" : "Add New Dish"}
            </h2>

            <form onSubmit={handleSaveDish} className="mt-6 space-y-6">
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <div>
                  <label className="mb-1 block text-xs uppercase tracking-[0.18em] text-champagne">
                    Category
                  </label>
                  <select
                    value={dishDraft.category}
                    onChange={(e) =>
                      setDishDraft({ ...dishDraft, category: e.target.value })
                    }
                    className="w-full rounded-[6px] border border-champagne/25 bg-noir px-3 py-2.5 text-sm text-ivory outline-none focus:border-champagne"
                  >
                    {CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-xs uppercase tracking-[0.18em] text-champagne">
                    Price (₾)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0.01"
                    required
                    value={dishDraft.priceGel}
                    onChange={(e) =>
                      setDishDraft({ ...dishDraft, priceGel: e.target.value })
                    }
                    placeholder="24.00"
                    className="w-full rounded-[6px] border border-champagne/25 bg-noir px-3 py-2.5 text-sm text-ivory outline-none focus:border-champagne"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs uppercase tracking-[0.18em] text-champagne">
                    Sort Order
                  </label>
                  <input
                    type="number"
                    value={dishDraft.sortOrder}
                    onChange={(e) =>
                      setDishDraft({ ...dishDraft, sortOrder: e.target.value })
                    }
                    className="w-full rounded-[6px] border border-champagne/25 bg-noir px-3 py-2.5 text-sm text-ivory outline-none focus:border-champagne"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs uppercase tracking-[0.18em] text-champagne">
                    Slug (optional)
                  </label>
                  <input
                    type="text"
                    value={dishDraft.slug}
                    onChange={(e) =>
                      setDishDraft({ ...dishDraft, slug: e.target.value })
                    }
                    placeholder="auto-from-name"
                    className="w-full rounded-[6px] border border-champagne/25 bg-noir px-3 py-2.5 text-sm text-ivory outline-none placeholder:text-ivory/30 focus:border-champagne"
                  />
                </div>
              </div>

              <div className="flex flex-wrap gap-6">
                <label className="inline-flex cursor-pointer items-center gap-2.5 text-sm text-ivory">
                  <input
                    type="checkbox"
                    checked={dishDraft.isAvailable}
                    onChange={(e) =>
                      setDishDraft({
                        ...dishDraft,
                        isAvailable: e.target.checked,
                      })
                    }
                    className="h-4 w-4 accent-[#b89b6a]"
                  />
                  Visible on menu
                </label>
                <label className="inline-flex cursor-pointer items-center gap-2.5 text-sm text-ivory">
                  <input
                    type="checkbox"
                    checked={dishDraft.isFeatured}
                    onChange={(e) =>
                      setDishDraft({
                        ...dishDraft,
                        isFeatured: e.target.checked,
                      })
                    }
                    className="h-4 w-4 accent-[#b89b6a]"
                  />
                  Featured pick
                </label>
              </div>

              <div className="grid gap-4 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block text-xs uppercase tracking-[0.18em] text-champagne">
                    Name (EN)
                  </label>
                  <input
                    type="text"
                    required
                    value={dishDraft.nameEn}
                    onChange={(e) =>
                      setDishDraft({ ...dishDraft, nameEn: e.target.value })
                    }
                    className="w-full rounded-[6px] border border-champagne/25 bg-noir px-3 py-2 text-sm text-ivory outline-none focus:border-champagne"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs uppercase tracking-[0.18em] text-champagne">
                    Name (KA)
                  </label>
                  <input
                    type="text"
                    required
                    value={dishDraft.nameKa}
                    onChange={(e) =>
                      setDishDraft({ ...dishDraft, nameKa: e.target.value })
                    }
                    className="w-full rounded-[6px] border border-champagne/25 bg-noir px-3 py-2 text-sm text-ivory outline-none focus:border-champagne"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs uppercase tracking-[0.18em] text-champagne">
                    Name (RU)
                  </label>
                  <input
                    type="text"
                    required
                    value={dishDraft.nameRu}
                    onChange={(e) =>
                      setDishDraft({ ...dishDraft, nameRu: e.target.value })
                    }
                    className="w-full rounded-[6px] border border-champagne/25 bg-noir px-3 py-2 text-sm text-ivory outline-none focus:border-champagne"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs uppercase tracking-[0.18em] text-champagne">
                    Description (EN)
                  </label>
                  <textarea
                    rows={3}
                    required
                    value={dishDraft.descriptionEn}
                    onChange={(e) =>
                      setDishDraft({
                        ...dishDraft,
                        descriptionEn: e.target.value,
                      })
                    }
                    className="w-full rounded-[6px] border border-champagne/25 bg-noir px-3 py-2 text-sm text-ivory outline-none focus:border-champagne"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs uppercase tracking-[0.18em] text-champagne">
                    Description (KA)
                  </label>
                  <textarea
                    rows={3}
                    required
                    value={dishDraft.descriptionKa}
                    onChange={(e) =>
                      setDishDraft({
                        ...dishDraft,
                        descriptionKa: e.target.value,
                      })
                    }
                    className="w-full rounded-[6px] border border-champagne/25 bg-noir px-3 py-2 text-sm text-ivory outline-none focus:border-champagne"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs uppercase tracking-[0.18em] text-champagne">
                    Description (RU)
                  </label>
                  <textarea
                    rows={3}
                    required
                    value={dishDraft.descriptionRu}
                    onChange={(e) =>
                      setDishDraft({
                        ...dishDraft,
                        descriptionRu: e.target.value,
                      })
                    }
                    className="w-full rounded-[6px] border border-champagne/25 bg-noir px-3 py-2 text-sm text-ivory outline-none focus:border-champagne"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setDishDraft(null)}
                  className="cursor-pointer rounded-[6px] border border-champagne/25 px-5 py-2.5 text-xs uppercase tracking-[0.2em] text-ivory/75 hover:border-champagne"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingDish}
                  className="btn-lux-solid cursor-pointer disabled:opacity-60"
                >
                  {savingDish
                    ? "Saving…"
                    : dishDraft.id
                      ? "Save Changes"
                      : "Create Dish"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* --------------------------- NEW BOOKING MODAL ---------------------------- */}
      {newBookingOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-noir/85 p-4 backdrop-blur-md"
          onClick={(e) => {
            if (e.target === e.currentTarget) setNewBookingOpen(false);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            className="animate-modal-in relative max-h-[90svh] w-full max-w-xl overflow-y-auto rounded-[6px] border border-champagne/30 bg-noir-2 p-7 shadow-2xl sm:p-9"
          >
            <button
              type="button"
              onClick={() => setNewBookingOpen(false)}
              aria-label="Close booking dialog"
              className="absolute top-5 right-5 inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-[6px] border border-champagne/25 text-ivory/80 hover:border-champagne"
            >
              ×
            </button>

            <h2 className="font-serif text-3xl font-light text-ivory">
              New Reservation
            </h2>

            <form onSubmit={handleCreateBooking} className="mt-6 space-y-4">
              <div>
                <label className="mb-1 block text-xs uppercase tracking-[0.18em] text-champagne">
                  Guest Name
                </label>
                <input
                  type="text"
                  required
                  value={bookingDraft.guestName}
                  onChange={(e) =>
                    setBookingDraft({
                      ...bookingDraft,
                      guestName: e.target.value,
                    })
                  }
                  className="w-full rounded-[6px] border border-champagne/25 bg-noir px-3 py-2.5 text-sm text-ivory outline-none focus:border-champagne"
                />
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs uppercase tracking-[0.18em] text-champagne">
                    Email
                  </label>
                  <input
                    type="email"
                    required
                    value={bookingDraft.email}
                    onChange={(e) =>
                      setBookingDraft({
                        ...bookingDraft,
                        email: e.target.value,
                      })
                    }
                    className="w-full rounded-[6px] border border-champagne/25 bg-noir px-3 py-2.5 text-sm text-ivory outline-none focus:border-champagne"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs uppercase tracking-[0.18em] text-champagne">
                    Phone
                  </label>
                  <input
                    type="tel"
                    required
                    value={bookingDraft.phone}
                    onChange={(e) =>
                      setBookingDraft({
                        ...bookingDraft,
                        phone: e.target.value,
                      })
                    }
                    className="w-full rounded-[6px] border border-champagne/25 bg-noir px-3 py-2.5 text-sm text-ivory outline-none focus:border-champagne"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs uppercase tracking-[0.18em] text-champagne">
                    Guests
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={50}
                    required
                    value={bookingDraft.guests}
                    onChange={(e) =>
                      setBookingDraft({
                        ...bookingDraft,
                        guests: e.target.value,
                      })
                    }
                    className="w-full rounded-[6px] border border-champagne/25 bg-noir px-3 py-2.5 text-sm text-ivory outline-none focus:border-champagne"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs uppercase tracking-[0.18em] text-champagne">
                    Date &amp; Time
                  </label>
                  <input
                    type="datetime-local"
                    required
                    value={bookingDraft.reservationDate}
                    onChange={(e) =>
                      setBookingDraft({
                        ...bookingDraft,
                        reservationDate: e.target.value,
                      })
                    }
                    className="w-full rounded-[6px] border border-champagne/25 bg-noir px-3 py-2.5 text-sm text-ivory outline-none focus:border-champagne"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs uppercase tracking-[0.18em] text-champagne">
                    Status
                  </label>
                  <select
                    value={bookingDraft.status}
                    onChange={(e) =>
                      setBookingDraft({
                        ...bookingDraft,
                        status: e.target.value,
                      })
                    }
                    className="w-full rounded-[6px] border border-champagne/25 bg-noir px-3 py-2.5 text-sm text-ivory outline-none focus:border-champagne"
                  >
                    {STATUSES.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs uppercase tracking-[0.18em] text-champagne">
                    Table #
                  </label>
                  <input
                    type="text"
                    value={bookingDraft.tableNumber}
                    onChange={(e) =>
                      setBookingDraft({
                        ...bookingDraft,
                        tableNumber: e.target.value,
                      })
                    }
                    placeholder="T-4"
                    className="w-full rounded-[6px] border border-champagne/25 bg-noir px-3 py-2.5 text-sm text-ivory outline-none focus:border-champagne"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs uppercase tracking-[0.18em] text-champagne">
                  Notes
                </label>
                <textarea
                  rows={2}
                  value={bookingDraft.notes}
                  onChange={(e) =>
                    setBookingDraft({ ...bookingDraft, notes: e.target.value })
                  }
                  className="w-full rounded-[6px] border border-champagne/25 bg-noir px-3 py-2 text-sm text-ivory outline-none focus:border-champagne"
                />
              </div>

              <div className="flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setNewBookingOpen(false)}
                  className="cursor-pointer rounded-[6px] border border-champagne/25 px-5 py-2.5 text-xs uppercase tracking-[0.2em] text-ivory/75 hover:border-champagne"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingBooking}
                  className="btn-lux-solid cursor-pointer disabled:opacity-60"
                >
                  {savingBooking ? "Creating…" : "Create Booking"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
