import { connection } from "next/server";
import { Suspense } from "react";
import { ServingDisplay } from "@/components/serving/ServingDisplay";
import { ServingLogin } from "@/components/serving/ServingLogin";
import { getServingSession } from "@/lib/admin-auth";
import { getSettings, getStorageMode, listTableOrders } from "@/lib/store";

function ServingLoading() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-noir px-4">
      <div className="text-center">
        <span className="mx-auto block h-2.5 w-2.5 rotate-45 border border-champagne bg-champagne/40" />
        <p className="mt-5 text-xs uppercase tracking-[0.3em] text-ivory-dim">
          Loading Serving Desk…
        </p>
      </div>
    </div>
  );
}

async function ServingGate() {
  await connection();
  const session = await getServingSession();
  if (!session) {
    return <ServingLogin />;
  }

  const [orders, settings] = await Promise.all([
    listTableOrders(),
    getSettings(),
  ]);

  return (
    <ServingDisplay
      initialOrders={orders}
      staff={session}
      storage={getStorageMode()}
      restaurantName={settings.restaurantName}
    />
  );
}

export default function ServingPage() {
  return (
    <Suspense fallback={<ServingLoading />}>
      <ServingGate />
    </Suspense>
  );
}
