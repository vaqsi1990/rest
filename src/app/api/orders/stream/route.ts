import { NextResponse } from "next/server";
import { getAnyStaffSession } from "@/lib/admin-auth";
import { subscribeOrderEvents } from "@/lib/order-events";

export async function GET(request: Request) {
  const session = await getAnyStaffSession();
  if (!session) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const encoder = new TextEncoder();
  let cleanup: (() => void) | null = null;

  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      let closed = false;

      const safeEnqueue = (chunk: string) => {
        if (closed) return;
        try {
          controller.enqueue(encoder.encode(chunk));
        } catch {
          closed = true;
        }
      };

      safeEnqueue(
        `event: connected\ndata: ${JSON.stringify({ ok: true, role: session.role })}\n\n`
      );

      const unsubscribe = subscribeOrderEvents((event) => {
        safeEnqueue(`event: order\ndata: ${JSON.stringify(event)}\n\n`);
      });

      const pingTimer = setInterval(() => {
        safeEnqueue(": ping\n\n");
      }, 20000);

      cleanup = () => {
        if (closed) return;
        closed = true;
        clearInterval(pingTimer);
        unsubscribe();
        try {
          controller.close();
        } catch {
          // already closed
        }
      };

      request.signal.addEventListener("abort", () => cleanup?.());
    },
    cancel() {
      cleanup?.();
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    },
  });
}
