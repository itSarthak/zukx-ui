import { RealtimeClient } from "@supabase/realtime-js";
import type { ConnectArgs, LiveConnection } from "./notification-live-store";

/**
 * Joins the reader's private Broadcast topic with the publishable key and the short-lived token
 * minted by the BFF. Loaded on demand so articles stay light for guests.
 */
export async function connectRealtime(
  args: ConnectArgs,
): Promise<LiveConnection | null> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) return null;

  let token = args.token;
  const client = new RealtimeClient(url.replace(/\/$/, "") + "/realtime/v1", {
    params: { apikey: key },
    accessToken: async () => token,
  });
  const channel = client.channel(args.topic, { config: { private: true } });
  for (const event of ["inbox_changed", "activity_like"] as const) {
    channel.on("broadcast", { event }, (message) =>
      args.onEvent({
        event,
        payload: (message.payload ?? {}) as Record<string, unknown>,
      }),
    );
  }
  channel.subscribe((status) => {
    if (status === "SUBSCRIBED") args.onStatus("subscribed");
    else args.onStatus("down");
  });

  return {
    close() {
      void client.removeChannel(channel);
      client.disconnect();
    },
    setToken(next) {
      token = next;
      void client.setAuth(next);
    },
  };
}
