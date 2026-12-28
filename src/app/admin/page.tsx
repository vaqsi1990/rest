import { connection } from "next/server";
import { Suspense } from "react";
import { AdminDashboard } from "@/components/admin/AdminDashboard";
import { AdminLogin } from "@/components/admin/AdminLogin";
import { isAdminAuthenticated } from "@/lib/admin-auth";
import {
  getSettings,
  listGuestReviews,
  listMenuItems,
  listReservations,
  listServiceRequests,
  listTableOrders,
  listTables,
} from "@/lib/store";

function AdminLoading() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-noir px-4">
      <div className="text-center">
        <span className="mx-auto block h-2.5 w-2.5 rotate-45 border border-champagne bg-champagne/40" />
        <p className="mt-5 text-xs uppercase tracking-[0.3em] text-ivory-dim">
          Loading Admin Console…
        </p>
      </div>
    </div>
  );
}

async function AdminGate() {
  await connection();
  const authed = await isAdminAuthenticated();
  if (!authed) {
    return <AdminLogin />;
  }

  const [
    { items: menuItems },
    reservations,
    tables,
    orders,
    serviceRequests,
    reviews,
    settings,
  ] = await Promise.all([
    listMenuItems(),
    listReservations(200),
    listTables(),
    listTableOrders({ limit: 250, includeHistory: true }),
    listServiceRequests(),
    listGuestReviews(false),
    getSettings(),
  ]);

  const now = new Date();

  return (
    <AdminDashboard
      initialNowMs={now.getTime()}
      initialData={{
        menuItems,
        reservations,
        tables,
        orders,
        serviceRequests,
        reviews,
        settings,
      }}
    />
  );
}

export default function AdminPage() {
  return (
    <Suspense fallback={<AdminLoading />}>
      <AdminGate />
    </Suspense>
  );
}
