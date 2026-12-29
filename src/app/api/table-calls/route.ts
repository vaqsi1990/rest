import { after, NextResponse } from "next/server";
import { verifyTablePin } from "@/lib/admin-auth";
import { loadTableByToken } from "@/lib/menu";
import { SERVICE_REQUEST_TYPES, type ServiceRequestType } from "@/lib/menu-helpers";
import { escapeHtml, sendTelegramAlert } from "@/lib/notifications";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import { createServiceRequest } from "@/lib/store";

export async function POST(request: Request) {
  const ip = getClientIp(request);
  const rl = await checkRateLimit(`table-call:${ip}`, 6, 3 * 60 * 1000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "rate_limited", retryAfterSeconds: rl.retryAfterSeconds },
      { status: 429 }
    );
  }

  let body: {
    qrToken?: unknown;
    pin?: unknown;
    type?: unknown;
    note?: unknown;
  };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: "invalid_json" }, { status: 400 });
  }

  const qrToken = typeof body.qrToken === "string" ? body.qrToken.trim() : "";
  const type =
    typeof body.type === "string" &&
    (SERVICE_REQUEST_TYPES as readonly string[]).includes(body.type)
      ? (body.type as ServiceRequestType)
      : null;

  if (!qrToken || !type) {
    return NextResponse.json({ error: "validation_error" }, { status: 400 });
  }

  const note =
    typeof body.note === "string" && body.note.trim().length > 0
      ? body.note.trim().slice(0, 240)
      : null;

  try {
    const table = await loadTableByToken(qrToken);
    if (!table || !table.isActive) {
      return NextResponse.json({ error: "table_not_found" }, { status: 404 });
    }

    const pinCheck = await verifyTablePin(
      request,
      table,
      typeof body.pin === "string" ? body.pin : ""
    );
    if (!pinCheck.ok) {
      return NextResponse.json(
        {
          error: pinCheck.error,
          ...(pinCheck.retryAfterSeconds
            ? { retryAfterSeconds: pinCheck.retryAfterSeconds }
            : {}),
        },
        { status: pinCheck.status }
      );
    }

    const created = await createServiceRequest({
      tableId: table.id,
      tableCode: table.code,
      tableName: table.name,
      type,
      note,
    });

    const label =
      type === "CALL_WAITER"
        ? "Waiter Called"
        : type === "REQUEST_BILL_CARD"
          ? "Bill Requested (CARD)"
          : "Bill Requested (CASH)";
    after(async () => {
      await sendTelegramAlert(
        `🔔 <b>${label}</b>\nTable: <b>${escapeHtml(table.code)}</b> (${escapeHtml(table.name)})${note ? `\nNote: <i>${escapeHtml(note)}</i>` : ""}`
      );
    });

    return NextResponse.json({ ok: true, serviceRequest: created }, { status: 201 });
  } catch (error) {
    console.error("Failed to create service request:", error);
    return NextResponse.json({ error: "database_error" }, { status: 500 });
  }
}
