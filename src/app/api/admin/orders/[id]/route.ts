import { NextResponse } from "next/server";
import { getAdminSession } from "@/lib/admin-auth";
import { normalizeOrderStatus, ORDER_STATUSES } from "@/lib/order-workflow";
import {
  AlreadyPaidError,
  CancelledOrderPaymentError,
  CompletedOrderDeleteError,
  deleteTableOrder,
  ForbiddenRoleError,
  InvalidTransitionError,
  markOrderPaidAtomic,
  OrderConflictError,
  PaidOrderModificationError,
  transitionTableOrderStatus,
} from "@/lib/store";

function parseId(raw: string): number | null {
  const n = Number(raw);
  return Number.isInteger(n) && n > 0 ? n : null;
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const session = await getAdminSession();
  if (!session) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const { id: rawId } = await context.params;
  const id = parseId(rawId);
  if (!id) {
    return NextResponse.json({ error: "invalid_id" }, { status: 400 });
  }

  let body: {
    status?: unknown;
    paymentStatus?: unknown;
    paymentMethod?: unknown;
    expectedStatus?: unknown;
    expectedVersion?: unknown;
    note?: unknown;
  };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: "invalid_json" }, { status: 400 });
  }

  if (body.paymentStatus === "PAID") {
    const rawMethod =
      typeof body.paymentMethod === "string"
        ? body.paymentMethod.trim().toLowerCase()
        : "cash";
    if (rawMethod !== "cash" && rawMethod !== "card") {
      return NextResponse.json(
        { error: "invalid_payment_method" },
        { status: 400 }
      );
    }
    try {
      const paid = await markOrderPaidAtomic(id, rawMethod, {
        actorName: session.staffName,
        actorRole: "admin",
      });
      if (!paid) {
        return NextResponse.json({ error: "not_found" }, { status: 404 });
      }
      return NextResponse.json({ order: paid });
    } catch (error) {
      if (error instanceof CancelledOrderPaymentError) {
        return NextResponse.json(
          { error: "order_cancelled", message: error.message },
          { status: 400 }
        );
      }
      if (error instanceof AlreadyPaidError) {
        return NextResponse.json(
          { error: "already_paid", message: error.message },
          { status: 409 }
        );
      }
      console.error("Failed to mark order paid:", error);
      return NextResponse.json({ error: "database_error" }, { status: 500 });
    }
  }

  if (
    typeof body.status !== "string" ||
    !(ORDER_STATUSES as readonly string[]).includes(
      body.status.trim().toUpperCase()
    )
  ) {
    return NextResponse.json({ error: "invalid_status" }, { status: 400 });
  }

  const toStatus = normalizeOrderStatus(body.status);
  let expectedStatus: ReturnType<typeof normalizeOrderStatus> | undefined;
  if (body.expectedStatus !== undefined && body.expectedStatus !== null) {
    if (
      typeof body.expectedStatus !== "string" ||
      !(ORDER_STATUSES as readonly string[]).includes(
        body.expectedStatus.trim().toUpperCase()
      )
    ) {
      return NextResponse.json(
        { error: "invalid_expected_status" },
        { status: 400 }
      );
    }
    expectedStatus = normalizeOrderStatus(body.expectedStatus);
  }
  const expectedVersion =
    typeof body.expectedVersion === "number" &&
    Number.isInteger(body.expectedVersion)
      ? body.expectedVersion
      : undefined;
  const note =
    typeof body.note === "string" && body.note.trim().length > 0
      ? body.note.trim().slice(0, 500)
      : null;

  try {
    const order = await transitionTableOrderStatus({
      id,
      toStatus,
      actorRole: session.role,
      actorName: session.staffName,
      expectedStatus,
      expectedVersion,
      note,
    });
    if (!order) {
      return NextResponse.json({ error: "not_found" }, { status: 404 });
    }
    return NextResponse.json({ order });
  } catch (error) {
    if (error instanceof OrderConflictError) {
      return NextResponse.json(
        { error: "conflict", message: error.message },
        { status: 409 }
      );
    }
    if (error instanceof PaidOrderModificationError) {
      return NextResponse.json(
        { error: "paid_order_locked", message: error.message },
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
    console.error("Failed to update table order:", error);
    return NextResponse.json({ error: "database_error" }, { status: 500 });
  }
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const session = await getAdminSession();
  if (!session) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const { id: rawId } = await context.params;
  const id = parseId(rawId);
  if (!id) {
    return NextResponse.json({ error: "invalid_id" }, { status: 400 });
  }

  try {
    const deleted = await deleteTableOrder(id);
    if (!deleted) {
      return NextResponse.json({ error: "not_found" }, { status: 404 });
    }
    return NextResponse.json({ ok: true });
  } catch (error) {
    if (error instanceof CompletedOrderDeleteError) {
      return NextResponse.json(
        { error: "cannot_delete_completed_order", message: error.message },
        { status: 400 }
      );
    }
    if (error instanceof PaidOrderModificationError) {
      return NextResponse.json(
        { error: "paid_order_locked", message: error.message },
        { status: 409 }
      );
    }
    console.error("Failed to delete table order:", error);
    return NextResponse.json({ error: "database_error" }, { status: 500 });
  }
}
