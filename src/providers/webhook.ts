import { UptimeStatus } from "../bot";

export const parseWebhook = (body: unknown): UptimeStatus | undefined => {
  if (!body || typeof body !== "object" || Array.isArray(body)) return undefined;
  const status = (body as Record<string, unknown>).status;
  return status === "up" || status === "down" ? status : undefined;
};
