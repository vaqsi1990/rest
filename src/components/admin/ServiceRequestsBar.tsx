"use client";

import type { ServiceRequestRecord } from "@/lib/store";
import {
  staffRequestTypeLabel,
  tx,
  useStaffLocale,
} from "@/lib/staff-i18n";

export function ServiceRequestsBar({
  requests,
  onResolve,
}: {
  requests: ServiceRequestRecord[];
  onResolve: (id: number) => void;
}) {
  const [locale] = useStaffLocale();
  const open = requests.filter((r) => r.status !== "RESOLVED");
  if (open.length === 0) return null;

  return (
    <div className="mb-8 space-y-2 rounded-[6px] border border-amber-400/50 bg-amber-500/10 p-4">
      <p className="text-xs font-medium uppercase tracking-[0.2em] text-amber-200">
        🔔 {tx(locale, "Live Table Alerts", "ცოცხალი მაგიდის შეტყობინებები")} ({open.length})
      </p>
      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
        {open.map((req) => (
          <div
            key={req.id}
            className="flex items-center justify-between gap-3 rounded-[6px] border border-amber-400/35 bg-noir px-3.5 py-2.5"
          >
            <div>
              <p className="font-serif text-lg text-champagne-light">
                {tx(locale, "Table", "მაგიდა")} {req.tableCode}
              </p>
              <p className="text-xs text-amber-200">
                {staffRequestTypeLabel(locale, req.type)}
              </p>
              {req.status === "ACCEPTED" && req.assignedWaiterName && (
                <p className="mt-0.5 text-[11px] text-emerald-200/90">
                  {tx(locale, "Accepted by", "მიიღო:")} {req.assignedWaiterName}
                </p>
              )}
            </div>
            <button
              type="button"
              onClick={() => onResolve(req.id)}
              className="cursor-pointer rounded-[6px] border border-emerald-400/45 bg-emerald-500/15 px-3 py-1.5 text-[11px] uppercase tracking-wider text-emerald-200 hover:bg-emerald-500/25"
            >
              {tx(locale, "Done", "მზადაა")}
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}
