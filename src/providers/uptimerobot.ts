import { Config } from "../config";
import { UptimeStatus } from "../bot";

export class ProviderError extends Error {}

export const getUptimeStatus = async (config: Extract<Config, { provider: "uptimerobot" }>): Promise<UptimeStatus> => {
  if (config.debug) return "down";
  try {
    const body = new URLSearchParams({ api_key: config.uptimeRobotApiKey, format: "json" });
    const response = await fetch("https://api.uptimerobot.com/v2/getMonitors", {
      method: "POST", headers: { "cache-control": "no-cache", "content-type": "application/x-www-form-urlencoded" }, body,
    });
    if (!response.ok) throw new Error("Provider request failed");
    const data = await response.json();
    if (!Array.isArray(data?.monitors) || data.monitors.length !== 1 || typeof data.monitors[0]?.status !== "number" || !Number.isFinite(data.monitors[0].status)) throw new Error("Invalid provider response");
    return data.monitors[0].status === 2 ? "up" : data.monitors[0].status === 9 ? "down" : "unknown";
  } catch {
    throw new ProviderError("Provider poll failed");
  }
};
