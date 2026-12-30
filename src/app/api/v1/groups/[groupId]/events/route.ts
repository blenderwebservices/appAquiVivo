import { NextRequest } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { assertGroupMember } from "@/lib/privacy";
import { subscribeGroupEvents } from "@/lib/realtime";

export const dynamic = "force-dynamic";

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ groupId: string }> }
) {
  const user = await getSessionUser(request);
  if (!user) {
    return new Response("Unauthorized", { status: 401 });
  }

  const { groupId } = await context.params;
  if (!assertGroupMember(groupId, user.id)) {
    return new Response("Forbidden", { status: 403 });
  }

  const encoder = new TextEncoder();
  let unsubscribe: (() => void) | null = null;
  let heartbeat: ReturnType<typeof setInterval> | null = null;

  const stream = new ReadableStream({
    start(controller) {
      controller.enqueue(encoder.encode(`event: connected\ndata: {"ok":true}\n\n`));

      unsubscribe = subscribeGroupEvents(groupId, (evt) => {
        try {
          controller.enqueue(encoder.encode(`event: update\ndata: ${JSON.stringify(evt)}\n\n`));
        } catch {
          // client disconnected
        }
      });

      heartbeat = setInterval(() => {
        try {
          controller.enqueue(encoder.encode(`: ping\n\n`));
        } catch {
          // client disconnected
        }
      }, 25000);
    },
    cancel() {
      if (unsubscribe) unsubscribe();
      if (heartbeat) clearInterval(heartbeat);
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
    },
  });
}
