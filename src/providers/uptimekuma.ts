import { UptimeStatus } from "../bot";

export const parseKumaWebhook = (body: unknown, monitorId: string): UptimeStatus | undefined => {
  if (!body || typeof body !== "object" || Array.isArray(body)) return undefined;
  const { heartbeat, monitor } = body as Record<string, unknown>;
  if (heartbeat === null && monitor === null) return "unknown";
  if (!heartbeat || typeof heartbeat !== "object" || Array.isArray(heartbeat) ||
      !monitor || typeof monitor !== "object" || Array.isArray(monitor)) return undefined;
  const id = (monitor as Record<string, unknown>).id;
  if ((typeof id !== "string" && typeof id !== "number") || String(id) !== monitorId) return undefined;
  switch ((heartbeat as Record<string, unknown>).status) {
    case 0: return "down";
    case 1: return "up";
    case 2:
    case 3: return "unknown";
    default: return undefined;
  }
};
