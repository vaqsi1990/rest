import { NextResponse } from "next/server";
import { getWaiterSession } from "@/lib/admin-auth";
import {
  acceptServiceRequest,
  logWaiterActivity,
  resolveServiceRequestByWaiter,
  ServiceRequestConflictError,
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

  let body: { action?: unknown };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: "invalid_json" }, { status: 400 });
  }

  const action = body.action === "accept" ? "accept" : body.action === "resolve" ? "resolve" : null;
  if (!action) {
    return NextResponse.json({ error: "invalid_action" }, { status: 400 });
  }

  try {
    const updated =
      action === "accept"
        ? await acceptServiceRequest(id, session.waiterId, session.staffName)
        : await resolveServiceRequestByWaiter(
            id,
            session.waiterId,
            session.staffName
          );

    if (!updated) {
      return NextResponse.json({ error: "not_found" }, { status: 404 });
    }

    await logWaiterActivity({
      waiterId: session.waiterId,
      waiterName: session.staffName,
      actionType: action === "accept" ? "REQUEST_ACCEPTED" : "REQUEST_RESOLVED",
      tableCode: updated.tableCode,
      reference: `REQ-${updated.id}`,
      details: updated.note ? `${updated.type} · ${updated.note}` : updated.type,
    });

    return NextResponse.json({ serviceRequest: updated });
  } catch (error) {
    if (error instanceof ServiceRequestConflictError) {
      return NextResponse.json(
        { error: "conflict", message: error.message },
        { status: 409 }
      );
    }
    console.error("Failed to update service request:", error);
    return NextResponse.json({ error: "database_error" }, { status: 500 });
  }
}
