import { NextResponse } from "next/server";
import { getWaiterSession } from "@/lib/admin-auth";
import {
  logWaiterActivity,
  updateReservationStatusByWaiter,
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

  let body: { status?: unknown };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: "invalid_json" }, { status: 400 });
  }

  if (body.status !== "seated" && body.status !== "completed") {
    return NextResponse.json(
      {
        error: "forbidden_status",
        message: "Waiters can only mark reservations as seated or completed.",
      },
      { status: 403 }
    );
  }

  try {
    const updated = await updateReservationStatusByWaiter(id, body.status);
    if (!updated) {
      return NextResponse.json({ error: "not_found" }, { status: 404 });
    }

    await logWaiterActivity({
      waiterId: session.waiterId,
      waiterName: session.staffName,
      actionType:
        body.status === "seated"
          ? "RESERVATION_SEATED"
          : "RESERVATION_COMPLETED",
      tableCode: updated.tableNumber,
      reference: `RES-${updated.id}`,
      details: `${updated.guestName} (${updated.guests} guests)`,
    });

    return NextResponse.json({ reservation: updated });
  } catch (error) {
    return NextResponse.json(
      {
        error: "invalid_transition",
        message:
          error instanceof Error
            ? error.message
            : "Invalid reservation transition.",
      },
      { status: 409 }
    );
  }
}
