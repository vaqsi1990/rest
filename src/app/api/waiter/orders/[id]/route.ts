import { NextResponse } from "next/server";
import { getWaiterSession } from "@/lib/admin-auth";
import { normalizeOrderStatus } from "@/lib/order-workflow";
import {
  ForbiddenRoleError,
  InvalidTransitionError,
  logWaiterActivity,
  OrderConflictError,
  transitionTableOrderStatus,
} from "@/lib/store";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const session = await getWaiterSession();
  if (!session || !session.waiterId) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const { id: rawId } = await context.params;
  const id = Number(rawId);
  if (!Number.isInteger(id) || id <= 0) {
    return NextResponse.json({ error: "invalid_id" }, { status: 400 });
  }

  let body: { status?: unknown; expectedVersion?: unknown; note?: unknown };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: "invalid_json" }, { status: 400 });
  }

  if (typeof body.status !== "string") {
    return NextResponse.json({ error: "invalid_status" }, { status: 400 });
  }

  const toStatus = normalizeOrderStatus(body.status);
  if (toStatus !== "SERVED") {
    return NextResponse.json(
      {
        error: "forbidden_role",
        message: "Waiters can only mark READY orders as SERVED.",
      },
      { status: 403 }
    );
  }

  const expectedVersion =
    typeof body.expectedVersion === "number" &&
    Number.isInteger(body.expectedVersion)
      ? body.expectedVersion
      : undefined;
  const note =
    typeof body.note === "string" && body.note.trim().length > 0
      ? body.note.trim().slice(0, 500)
      : "Served to table by waiter";

  try {
    const order = await transitionTableOrderStatus({
      id,
      toStatus: "SERVED",
      actorRole: "waiter",
      actorName: session.staffName,
      actorWaiterId: session.waiterId,
      expectedStatus: "READY",
      expectedVersion,
      note,
    });
    if (!order) {
      return NextResponse.json({ error: "not_found" }, { status: 404 });
    }

    await logWaiterActivity({
      waiterId: session.waiterId,
      waiterName: session.staffName,
      actionType: "ORDER_SERVED",
      tableCode: order.tableCode,
      reference: order.orderNumber,
      details: `${order.items.length} item line(s) · ${order.totalGel} ₾`,
    });

    return NextResponse.json({ order });
  } catch (error) {
    if (error instanceof OrderConflictError) {
      return NextResponse.json(
        { error: "conflict", message: error.message },
        { status: 409 }
      );
    }
    if (error instanceof InvalidTransitionError) {
      return NextResponse.json(
        { error: "invalid_transition", message: error.message },
        { status: 400 }
      );
    }
    if (error instanceof ForbiddenRoleError) {
      return NextResponse.json(
        { error: "forbidden_role", message: error.message },
        { status: 403 }
      );
    }
    console.error("Failed to mark order as served:", error);
    return NextResponse.json({ error: "database_error" }, { status: 500 });
  }
}
