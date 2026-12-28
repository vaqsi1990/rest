import { connection } from "next/server";
import { Suspense } from "react";
import { WaiterDashboard } from "@/components/waiter/WaiterDashboard";
import { WaiterLogin } from "@/components/waiter/WaiterLogin";
import { getWaiterSession } from "@/lib/admin-auth";
import {
  getSettings,
  listReservations,
  listServiceRequests,
  listTableOrders,
  listTables,
  listWaiterActivity,
} from "@/lib/store";
import {
  computeWaiterOverviewStats,
  computeWaiterTablesSummary,
  isUpcomingOrTodayReservation,
} from "@/lib/waiter-helpers";

function WaiterLoading() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-noir px-4">
      <div className="text-center">
        <span className="mx-auto block h-2.5 w-2.5 rotate-45 border border-champagne bg-champagne/40" />
        <p className="mt-5 text-xs uppercase tracking-[0.3em] text-ivory-dim">
          Loading Waiter Dashboard…
        </p>
      </div>
    </div>
  );
}

async function WaiterGate() {
  await connection();
  const session = await getWaiterSession();
  if (!session || !session.waiterId) {
    return <WaiterLogin />;
  }

  const [tables, orders, serviceRequests, allReservations, activity, settings] =
    await Promise.all([
      listTables(),
      listTableOrders({ limit: 150, includeHistory: false }),
      listServiceRequests(),
      listReservations(150),
      listWaiterActivity(session.waiterId, 80),
      getSettings(),
    ]);

  const now = new Date();
  const reservations = allReservations.filter((r) =>
    isUpcomingOrTodayReservation(r.reservationDate, now)
  );
  const tableSummaries = computeWaiterTablesSummary(
    tables,
    orders,
    serviceRequests,
    reservations,
    now
  );
  const stats = computeWaiterOverviewStats(
    tableSummaries,
    orders,
    serviceRequests,
    reservations,
    now
  );
  const readyOrders = orders
    .filter((o) => o.status === "READY")
    .sort((a, b) =>
      (a.readyAt ?? a.createdAt).localeCompare(b.readyAt ?? b.createdAt)
    );
  const activeOrders = orders.filter(
    (o) => o.status !== "SERVED" && o.status !== "CANCELLED"
  );

  return (
    <WaiterDashboard
      initialNowMs={now.getTime()}
      restaurantName={settings.restaurantName}
      initialData={{
        waiter: {
          id: session.waiterId,
          fullName: session.staffName,
          role: session.role,
        },
        stats,
        tables: tableSummaries,
        readyOrders,
        activeOrders,
        serviceRequests,
        reservations,
        activity,
      }}
    />
  );
}

export default function WaiterPage() {
  return (
    <Suspense fallback={<WaiterLoading />}>
      <WaiterGate />
    </Suspense>
  );
}
