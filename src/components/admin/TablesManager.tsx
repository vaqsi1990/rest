"use client";

import Image from "next/image";
import QRCode from "qrcode";
import { useEffect, useState, useSyncExternalStore, type FormEvent } from "react";
import { tx, useStaffLocale } from "@/lib/staff-i18n";
import type { TableRecord } from "@/lib/store";

type TableDraft = {
  id?: number;
  code: string;
  name: string;
  seats: string;
  tablePin: string;
  isActive: boolean;
};

function QrPreview({ url, code }: { url: string; code: string }) {
  const [dataUrl, setDataUrl] = useState<string>("");

  useEffect(() => {
    let active = true;
    QRCode.toDataURL(url, {
      width: 360,
      margin: 3,
      errorCorrectionLevel: "H",
      color: {
        dark: "#000000",
        light: "#ffffff",
      },
    })
      .then((src) => {
        if (active) setDataUrl(src);
      })
      .catch(() => {
        if (active) setDataUrl("");
      });
    return () => {
      active = false;
    };
  }, [url]);

  if (!dataUrl) {
    return (
      <div className="flex h-40 w-40 items-center justify-center rounded-[6px] border border-champagne/20 bg-white text-xs text-neutral-500">
        Generating…
      </div>
    );
  }

  return (
    <Image
      src={dataUrl}
      alt={`QR code for table ${code}`}
      width={160}
      height={160}
      unoptimized
      className="h-40 w-40 rounded-[6px] border border-champagne/30 bg-white"
    />
  );
}

async function generateTableCardPng(
  url: string,
  restaurantName: string,
  table: TableRecord
): Promise<string> {
  const qrDataUrl = await QRCode.toDataURL(url, {
    width: 640,
    margin: 3,
    errorCorrectionLevel: "H",
    color: { dark: "#000000", light: "#ffffff" },
  });

  const canvas = document.createElement("canvas");
  canvas.width = 760;
  canvas.height = 1080;
  const ctx = canvas.getContext("2d");
  if (!ctx) return qrDataUrl;

  ctx.fillStyle = "#0a0a0a";
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  ctx.strokeStyle = "#b89b6a";
  ctx.lineWidth = 3;
  ctx.strokeRect(32, 32, canvas.width - 64, canvas.height - 64);
  ctx.lineWidth = 1;
  ctx.strokeStyle = "rgba(184, 155, 106, 0.45)";
  ctx.strokeRect(46, 46, canvas.width - 92, canvas.height - 92);

  const textMaxWidth = canvas.width - 140;

  ctx.fillStyle = "#d9c59e";
  ctx.textAlign = "center";
  ctx.font = "300 34px Georgia, serif";
  ctx.fillText(restaurantName.toUpperCase(), canvas.width / 2, 128, textMaxWidth);

  ctx.fillStyle = "#ede6da";
  ctx.font = "400 72px Georgia, serif";
  ctx.fillText(`TABLE ${table.code}`, canvas.width / 2, 224, textMaxWidth);

  ctx.fillStyle = "#b89b6a";
  ctx.font = "300 26px sans-serif";
  ctx.fillText(table.name.toUpperCase(), canvas.width / 2, 272, textMaxWidth);

  const img = new window.Image();
  img.src = qrDataUrl;
  await new Promise<void>((resolve, reject) => {
    img.onload = () => resolve();
    img.onerror = () => reject(new Error("QR load failed"));
  });

  const qrSize = 480;
  const qrX = (canvas.width - qrSize) / 2;
  const qrY = 326;
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(qrX - 18, qrY - 18, qrSize + 36, qrSize + 36);
  ctx.drawImage(img, qrX, qrY, qrSize, qrSize);

  ctx.fillStyle = "#ede6da";
  ctx.font = "300 28px Georgia, serif";
  ctx.fillText("Scan to View Menu & Order", canvas.width / 2, 896, textMaxWidth);

  if (table.tablePin) {
    ctx.fillStyle = "#d9c59e";
    ctx.font = "500 26px monospace";
    ctx.fillText(`TABLE PIN: ${table.tablePin}`, canvas.width / 2, 948, textMaxWidth);
    ctx.fillStyle = "#8a847a";
    ctx.font = "300 18px sans-serif";
    ctx.fillText("No app required • Instant table service", canvas.width / 2, 990, textMaxWidth);
  } else {
    ctx.fillStyle = "#8a847a";
    ctx.font = "300 18px sans-serif";
    ctx.fillText("No app required • Instant table service", canvas.width / 2, 948, textMaxWidth);
  }

  return canvas.toDataURL("image/png");
}

export function TablesManager({
  tables,
  restaurantName,
  publicBaseUrl,
  onTablesChange,
  onTabClosed,
  onOpenSettings,
  onToast,
  onUnauthorized,
}: {
  tables: TableRecord[];
  restaurantName: string;
  publicBaseUrl: string;
  onTablesChange: (tables: TableRecord[]) => void;
  onTabClosed: () => void;
  onOpenSettings: () => void;
  onToast: (type: "success" | "error", msg: string) => void;
  onUnauthorized: () => void;
}) {
  const [locale] = useStaffLocale();
  const browserOrigin = useSyncExternalStore(
    () => () => {},
    () => window.location.origin,
    () => "http://localhost:3000"
  );
  const baseUrl = (publicBaseUrl || browserOrigin).replace(/\/+$/, "");
  const isLocalhost = /^https?:\/\/(localhost|127\.0\.0\.1|0\.0\.0\.0|\[::1\])(:\d+)?$/i.test(baseUrl);

  const [draft, setDraft] = useState<TableDraft | null>(null);
  const [saving, setSaving] = useState(false);

  function getTableUrl(table: TableRecord): string {
    return `${baseUrl}/table/${table.qrToken}`;
  }

  async function handleSave(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!draft) return;
    setSaving(true);

    const isEditing = Boolean(draft.id);
    const url = isEditing
      ? `/api/admin/tables/${draft.id}`
      : "/api/admin/tables";
    const method = isEditing ? "PATCH" : "POST";

    try {
      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          code: draft.code,
          name: draft.name,
          seats: Number(draft.seats),
          tablePin: draft.tablePin.trim() || null,
          isActive: draft.isActive,
        }),
      });
      if (res.status === 401) {
        onUnauthorized();
        return;
      }
      const data = (await res.json().catch(() => null)) as {
        table?: TableRecord;
        error?: string;
      } | null;
      if (res.status === 409) {
        onToast("error", "A table with that code already exists.");
        return;
      }
      if (data?.error === "invalid_pin") {
        onToast("error", "Table PIN must be 4–12 characters or left blank.");
        return;
      }
      if (!res.ok || !data?.table) {
        onToast("error", "Please check the table fields.");
        return;
      }

      const next = isEditing
        ? tables.map((t) => (t.id === data.table!.id ? data.table! : t))
        : [...tables, data.table!];
      next.sort((a, b) => a.code.localeCompare(b.code));
      onTablesChange(next);
      setDraft(null);
      onToast(
        "success",
        isEditing
          ? `Table ${data.table.code} updated.`
          : `Table ${data.table.code} created with unique QR code.`
      );
    } catch {
      onToast("error", "Could not save table.");
    } finally {
      setSaving(false);
    }
  }

  async function toggleActive(table: TableRecord) {
    try {
      const res = await fetch(`/api/admin/tables/${table.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isActive: !table.isActive }),
      });
      if (res.status === 401) {
        onUnauthorized();
        return;
      }
      if (!res.ok) throw new Error("Failed");
      const data = (await res.json()) as { table: TableRecord };
      onTablesChange(tables.map((t) => (t.id === table.id ? data.table : t)));
      onToast(
        "success",
        `Table ${table.code} ${data.table.isActive ? "activated" : "paused"}.`
      );
    } catch {
      onToast("error", "Could not update table status.");
    }
  }

  async function handleCloseTab(table: TableRecord, method: "cash" | "card") {
    const label =
      method === "card"
        ? tx(locale, "CARD", "ბარათი")
        : tx(locale, "CASH", "ნაღდი");
    if (
      !window.confirm(
        tx(
          locale,
          `Close all unpaid orders for Table ${table.code} as PAID (${label})?`,
          `დავხუროთ მაგიდა ${table.code}-ის ყველა გადაუხდელი შეკვეთა (${label})?`
        )
      )
    ) {
      return;
    }
    try {
      const res = await fetch(`/api/admin/tables/${table.id}/close-tab`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ paymentMethod: method }),
      });
      if (res.status === 401) {
        onUnauthorized();
        return;
      }
      if (!res.ok) {
        onToast("error", "Could not close table tab.");
        return;
      }
      const d = (await res.json()) as { closedOrders: number };
      if (d.closedOrders === 0) {
        onToast("success", `Table ${table.code} has no unpaid orders.`);
      } else {
        onToast(
          "success",
          `Closed ${d.closedOrders} order(s) for Table ${table.code} (${method.toUpperCase()}).`
        );
        onTabClosed();
      }
    } catch {
      onToast("error", "Could not close table tab.");
    }
  }

  async function handleRegenerate(table: TableRecord) {
    if (
      !window.confirm(
        `Regenerate QR code for Table ${table.code}? Previously printed QR codes for this table will stop working.`
      )
    ) {
      return;
    }
    try {
      const res = await fetch(`/api/admin/tables/${table.id}/regenerate`, {
        method: "POST",
      });
      if (res.status === 401) {
        onUnauthorized();
        return;
      }
      if (!res.ok) throw new Error("Failed");
      const data = (await res.json()) as { table: TableRecord };
      onTablesChange(tables.map((t) => (t.id === table.id ? data.table : t)));
      onToast("success", `New QR code generated for Table ${table.code}.`);
    } catch {
      onToast("error", "Could not regenerate QR code.");
    }
  }

  async function handleDelete(table: TableRecord) {
    if (!window.confirm(`Delete Table ${table.code} (${table.name})?`)) return;
    try {
      const res = await fetch(`/api/admin/tables/${table.id}`, {
        method: "DELETE",
      });
      if (res.status === 401) {
        onUnauthorized();
        return;
      }
      if (!res.ok) throw new Error("Failed");
      onTablesChange(tables.filter((t) => t.id !== table.id));
      onToast("success", `Table ${table.code} deleted.`);
    } catch {
      onToast("error", "Could not delete table.");
    }
  }

  async function handleCopyUrl(table: TableRecord) {
    try {
      await navigator.clipboard.writeText(getTableUrl(table));
      onToast("success", `Copied QR URL for Table ${table.code}.`);
    } catch {
      onToast("error", "Could not copy URL.");
    }
  }

  async function handleDownloadPng(table: TableRecord) {
    try {
      const pngUrl = await generateTableCardPng(
        getTableUrl(table),
        restaurantName,
        table
      );
      const a = document.createElement("a");
      a.href = pngUrl;
      a.download = `table-${table.code.toLowerCase()}-qr.png`;
      a.click();
      onToast("success", `Downloaded QR card for Table ${table.code}.`);
    } catch {
      onToast("error", "Could not generate PNG.");
    }
  }

  async function handlePrintCard(table: TableRecord) {
    try {
      const pngUrl = await generateTableCardPng(
        getTableUrl(table),
        restaurantName,
        table
      );
      const win = window.open("", "_blank", "width=600,height=800");
      if (!win) {
        onToast("error", "Popup blocked — allow popups to print.");
        return;
      }
      const safeCode = table.code
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;");
      win.document.write(
        `<!doctype html><html><head><title>Table ${safeCode} QR</title><style>body{margin:0;display:flex;align-items:center;justify-content:center;min-height:100vh;background:#fff}img{max-width:420px;width:100%;height:auto}</style></head><body><img src="${pngUrl}" /><script>window.onload=function(){setTimeout(function(){window.print();},100);}</script></body></html>`
      );
      win.document.close();
    } catch {
      onToast("error", "Could not open print preview.");
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-serif text-3xl font-light text-ivory">
            {tx(locale, "Tables & QR Codes", "მაგიდები და QR კოდები")}
          </h2>
          <p className="mt-1 text-sm text-ivory-dim">
            {tx(locale, "High-contrast QR codes encoding", "მაღალი კონტრასტის QR კოდები:")}{" "}
            <span className="font-mono text-xs text-champagne-light">
              {baseUrl}/table/…
            </span>
          </p>
        </div>

        <button
          type="button"
          onClick={() =>
            setDraft({
              code: "",
              name: "",
              seats: "4",
              tablePin: "",
              isActive: true,
            })
          }
          className="btn-lux-solid cursor-pointer"
        >
          {tx(locale, "+ Add Table", "+ მაგიდის დამატება")}
        </button>
      </div>

      {isLocalhost && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-[6px] border border-amber-400/40 bg-amber-500/10 px-4 py-3 text-sm text-amber-100">
          <p>
            QR codes currently point to <code>{baseUrl}</code>. Phones cannot
            scan <code>localhost</code> — set your live domain or LAN IP (e.g.{" "}
            <code>http://192.168.1.10:3000</code>) in Settings before printing.
          </p>
          <button
            type="button"
            onClick={onOpenSettings}
            className="cursor-pointer rounded-[6px] border border-amber-300/50 px-3 py-1.5 text-xs uppercase tracking-wider text-amber-100 hover:bg-amber-400/20"
          >
            {tx(locale, "Set Public URL", "მისამართის მითითება")}
          </button>
        </div>
      )}

      {tables.length === 0 ? (
        <div className="rounded-[6px] border border-dashed border-champagne/20 bg-noir-2 py-16 text-center text-sm text-ivory-dim">
          {tx(
            locale,
            'No tables yet. Click "+ Add Table" to create your first QR code.',
            "მაგიდები ჯერ არ არის. დააჭირეთ „+ მაგიდის დამატება“."
          )}
        </div>
      ) : (
        <div className="grid gap-6 md:grid-cols-2">
          {tables.map((table) => {
            const url = getTableUrl(table);
            return (
              <article
                key={table.id}
                className="flex flex-col gap-5 rounded-[6px] border border-champagne/20 bg-noir-2 p-6 sm:flex-row"
              >
                <div className="flex shrink-0 flex-col items-center gap-2">
                  <QrPreview url={url} code={table.code} />
                  <a
                    href={url}
                    target="_blank"
                    rel="noreferrer"
                    className="text-xs uppercase tracking-[0.16em] text-champagne-light hover:underline"
                  >
                    Open Link ↗
                  </a>
                </div>

                <div className="flex min-w-0 flex-1 flex-col justify-between gap-4">
                  <div>
                    <div className="flex flex-wrap items-center gap-2.5">
                      <h3 className="font-serif text-3xl font-light text-champagne-light">
                        {table.code}
                      </h3>
                      <span
                        className={`rounded-[4px] border px-2 py-0.5 text-[11px] uppercase tracking-wider ${
                          table.isActive
                            ? "border-emerald-400/40 bg-emerald-500/15 text-emerald-200"
                            : "border-ivory/20 bg-white/5 text-ivory/50"
                        }`}
                      >
                        {table.isActive
                          ? tx(locale, "Active", "აქტიური")
                          : tx(locale, "Paused", "შეჩერებული")}
                      </span>
                      {table.tablePin && (
                        <span className="rounded-[4px] border border-champagne/40 bg-champagne/10 px-2 py-0.5 font-mono text-[11px] text-champagne-light">
                          PIN: {table.tablePin}
                        </span>
                      )}
                    </div>
                    <p className="mt-1 text-base text-ivory">{table.name}</p>
                    <p className="mt-0.5 text-sm text-ivory-dim">
                      {table.seats} {tx(locale, "seats", "ადგილი")}
                    </p>
                    <p className="mt-2 truncate font-mono text-[11px] text-muted">
                      /table/{table.qrToken}
                    </p>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => handleCloseTab(table, "cash")}
                      className="cursor-pointer rounded-[6px] border border-emerald-400/35 bg-emerald-500/10 px-3 py-1.5 text-xs uppercase tracking-wider text-emerald-200 hover:bg-emerald-500/20"
                    >
                      {tx(locale, "Close Tab (Cash)", "დახურვა (ნაღდი)")}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleCloseTab(table, "card")}
                      className="cursor-pointer rounded-[6px] border border-sky-400/35 bg-sky-500/10 px-3 py-1.5 text-xs uppercase tracking-wider text-sky-200 hover:bg-sky-500/20"
                    >
                      {tx(locale, "Close Tab (Card)", "დახურვა (ბარათი)")}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleCopyUrl(table)}
                      className="cursor-pointer rounded-[6px] border border-champagne/30 px-3 py-1.5 text-xs uppercase tracking-wider text-ivory/85 hover:border-champagne hover:text-champagne-light"
                    >
                      {tx(locale, "Copy URL", "ლინკის კოპირება")}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDownloadPng(table)}
                      className="cursor-pointer rounded-[6px] border border-champagne/30 px-3 py-1.5 text-xs uppercase tracking-wider text-champagne-light hover:bg-champagne hover:text-noir"
                    >
                      {tx(locale, "Download PNG", "PNG ჩამოტვირთვა")}
                    </button>
                    <button
                      type="button"
                      onClick={() => handlePrintCard(table)}
                      className="cursor-pointer rounded-[6px] border border-champagne/30 px-3 py-1.5 text-xs uppercase tracking-wider text-ivory/85 hover:border-champagne"
                    >
                      {tx(locale, "Print", "ბეჭდვა")}
                    </button>
                    <button
                      type="button"
                      onClick={() => toggleActive(table)}
                      className="cursor-pointer rounded-[6px] border border-ivory/20 px-3 py-1.5 text-xs uppercase tracking-wider text-ivory/70 hover:border-champagne/50"
                    >
                      {table.isActive
                        ? tx(locale, "Pause", "პაუზა")
                        : tx(locale, "Activate", "გააქტიურება")}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleRegenerate(table)}
                      className="cursor-pointer rounded-[6px] border border-amber-400/30 px-3 py-1.5 text-xs uppercase tracking-wider text-amber-200 hover:bg-amber-500/10"
                    >
                      {tx(locale, "New QR", "ახალი QR")}
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setDraft({
                          id: table.id,
                          code: table.code,
                          name: table.name,
                          seats: String(table.seats),
                          tablePin: table.tablePin ?? "",
                          isActive: table.isActive,
                        })
                      }
                      className="cursor-pointer rounded-[6px] border border-ivory/20 px-3 py-1.5 text-xs uppercase tracking-wider text-ivory/80 hover:border-champagne"
                    >
                      {tx(locale, "Edit", "რედაქტ.")}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelete(table)}
                      className="cursor-pointer rounded-[6px] border border-red-400/30 px-3 py-1.5 text-xs uppercase tracking-wider text-red-200 hover:bg-red-500/10"
                    >
                      {tx(locale, "Delete", "წაშლა")}
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {draft && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-noir/85 p-4 backdrop-blur-md"
          onClick={(e) => {
            if (e.target === e.currentTarget) setDraft(null);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            className="animate-modal-in relative w-full max-w-md rounded-[6px] border border-champagne/30 bg-noir-2 p-7 shadow-2xl sm:p-9"
          >
            <button
              type="button"
              onClick={() => setDraft(null)}
              aria-label="Close table dialog"
              className="absolute top-5 right-5 inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-[6px] border border-champagne/25 text-ivory/80 hover:border-champagne"
            >
              ×
            </button>

            <h3 className="font-serif text-3xl font-light text-ivory">
              {draft.id
                ? tx(locale, "Edit Table", "მაგიდის რედაქტირება")
                : tx(locale, "Add Table", "მაგიდის დამატება")}
            </h3>

            <form onSubmit={handleSave} className="mt-6 space-y-5">
              <div>
                <label className="mb-1.5 block text-xs uppercase tracking-[0.18em] text-champagne">
                  {tx(locale, "Table Code", "მაგიდის კოდი")}
                </label>
                <input
                  type="text"
                  required
                  value={draft.code}
                  onChange={(e) =>
                    setDraft({ ...draft, code: e.target.value.toUpperCase() })
                  }
                  placeholder="T-5"
                  className="w-full rounded-[6px] border border-champagne/25 bg-noir px-4 py-2.5 text-sm text-ivory outline-none focus:border-champagne"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs uppercase tracking-[0.18em] text-champagne">
                  {tx(locale, "Table Name / Location", "დასახელება / ზონა")}
                </label>
                <input
                  type="text"
                  required
                  value={draft.name}
                  onChange={(e) => setDraft({ ...draft, name: e.target.value })}
                  placeholder="Terrace Table 5"
                  className="w-full rounded-[6px] border border-champagne/25 bg-noir px-4 py-2.5 text-sm text-ivory outline-none focus:border-champagne"
                />
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1.5 block text-xs uppercase tracking-[0.18em] text-champagne">
                    {tx(locale, "Seats", "ადგილები")}
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={50}
                    required
                    value={draft.seats}
                    onChange={(e) =>
                      setDraft({ ...draft, seats: e.target.value })
                    }
                    className="w-full rounded-[6px] border border-champagne/25 bg-noir px-4 py-2.5 text-sm text-ivory outline-none focus:border-champagne"
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-xs uppercase tracking-[0.18em] text-champagne">
                    {tx(locale, "Table PIN (optional)", "მაგიდის PIN (არასავ.)")}
                  </label>
                  <input
                    type="text"
                    maxLength={12}
                    value={draft.tablePin}
                    onChange={(e) =>
                      setDraft({ ...draft, tablePin: e.target.value })
                    }
                    placeholder="e.g. 4821"
                    className="w-full rounded-[6px] border border-champagne/25 bg-noir px-4 py-2.5 font-mono text-sm text-ivory outline-none placeholder:font-sans placeholder:text-ivory/30 focus:border-champagne"
                  />
                </div>
              </div>

              <label className="inline-flex cursor-pointer items-center gap-2.5 text-sm text-ivory">
                <input
                  type="checkbox"
                  checked={draft.isActive}
                  onChange={(e) =>
                    setDraft({ ...draft, isActive: e.target.checked })
                  }
                  className="h-4 w-4 accent-[#b89b6a]"
                />
                {tx(
                  locale,
                  "Active (accepting QR orders)",
                  "აქტიური (იღებს QR შეკვეთებს)"
                )}
              </label>

              <div className="flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setDraft(null)}
                  className="cursor-pointer rounded-[6px] border border-champagne/25 px-5 py-2.5 text-xs uppercase tracking-[0.2em] text-ivory/75 hover:border-champagne"
                >
                  {tx(locale, "Cancel", "გაუქმება")}
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="btn-lux-solid cursor-pointer disabled:opacity-60"
                >
                  {saving
                    ? tx(locale, "Saving…", "ინახება…")
                    : draft.id
                      ? tx(locale, "Save Changes", "შენახვა")
                      : tx(locale, "Create Table", "შექმნა")}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
