import { NextResponse } from "next/server";
import { getAdminSession } from "@/lib/admin-auth";
import { resolveServiceRequest } from "@/lib/store";

export async function PATCH(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const session = await getAdminSession();
  if (!session) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const { id: rawId } = await context.params;
  const id = Number(rawId);
  if (!Number.isInteger(id) || id <= 0) {
    return NextResponse.json({ error: "invalid_id" }, { status: 400 });
  }

  try {
    const updated = await resolveServiceRequest(id, session.staffName);
    if (!updated) {
      return NextResponse.json({ error: "not_found" }, { status: 404 });
    }
    return NextResponse.json({ serviceRequest: updated });
  } catch (error) {
    console.error("Failed to resolve service request:", error);
    return NextResponse.json({ error: "database_error" }, { status: 500 });
  }
}
