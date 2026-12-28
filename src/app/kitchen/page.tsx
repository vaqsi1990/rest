import { connection } from "next/server";
import { Suspense } from "react";
import { KitchenDisplay } from "@/components/kitchen/KitchenDisplay";
import { KitchenLogin } from "@/components/kitchen/KitchenLogin";
import { getKitchenSession } from "@/lib/admin-auth";
import { getSettings, listTableOrders } from "@/lib/store";

function KitchenLoading() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-noir px-4">
      <div className="text-center">
        <span className="mx-auto block h-2.5 w-2.5 rotate-45 border border-champagne bg-champagne/40" />
        <p className="mt-5 text-xs uppercase tracking-[0.3em] text-ivory-dim">
          Loading Kitchen Display…
        </p>
      </div>
    </div>
  );
}

async function KitchenGate() {
  await connection();
  const session = await getKitchenSession();
  if (!session) {
    return <KitchenLogin />;
  }

  const [orders, settings] = await Promise.all([
    listTableOrders({ limit: 80, includeHistory: false }),
    getSettings(),
  ]);

  const now = new Date();

  return (
    <KitchenDisplay
      initialNowMs={now.getTime()}
      initialOrders={orders}
      staff={session}
      restaurantName={settings.restaurantName}
    />
  );
}

export default function KitchenPage() {
  return (
    <Suspense fallback={<KitchenLoading />}>
      <KitchenGate />
    </Suspense>
  );
}
