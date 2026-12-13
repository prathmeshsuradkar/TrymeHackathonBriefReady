import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import type { RealtimeEvent } from "@/lib/schemas/brief";

/**
 * Publishes a lightweight Realtime Broadcast event on channel `brief:{id}`.
 * Security rule (A7): Payload contains ONLY brief_id, event_type, and version —
 * NEVER private brief text, quotes, or client replies.
 * Reports actual send acknowledgment instead of assuming success.
 */
export async function broadcastBriefEvent(
  event: RealtimeEvent
): Promise<{ sent: boolean; reason?: string }> {
  const admin = createAdminSupabaseClient();
  if (!admin) {
    return { sent: false, reason: "supabase_not_configured" };
  }

  const channelName = `brief:${event.brief_id}`;
  const channel = admin.channel(channelName);

  try {
    const result = await new Promise<{ sent: boolean; reason?: string }>(
      (resolve) => {
        let settled = false;
        const finish = (res: { sent: boolean; reason?: string }) => {
          if (settled) return;
          settled = true;
          clearTimeout(timeout);
          resolve(res);
        };

        const timeout = setTimeout(() => {
          finish({ sent: false, reason: "subscribe_timeout" });
        }, 2000);

        channel.subscribe(async (status) => {
          if (status === "SUBSCRIBED") {
            try {
              const sendStatus = await channel.send({
                type: "broadcast",
                event: "brief_change",
                payload: {
                  brief_id: event.brief_id,
                  event_type: event.event_type,
                  version: event.version,
                },
              });
              if (sendStatus === "ok") {
                finish({ sent: true });
              } else {
                finish({ sent: false, reason: `send_${sendStatus}` });
              }
            } catch (err) {
              finish({
                sent: false,
                reason: err instanceof Error ? err.message : "send_failed",
              });
            }
          } else if (
            status === "CHANNEL_ERROR" ||
            status === "TIMED_OUT" ||
            status === "CLOSED"
          ) {
            finish({ sent: false, reason: `channel_${status.toLowerCase()}` });
          }
        });
      }
    );

    return result;
  } catch (err) {
    return {
      sent: false,
      reason: err instanceof Error ? err.message : "broadcast_error",
    };
  } finally {
    await admin.removeChannel(channel).catch(() => undefined);
  }
}
