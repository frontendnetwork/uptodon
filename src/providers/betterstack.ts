import { Config } from "../config";
import { UptimeStatus } from "../bot";
import { ProviderError } from "./uptimerobot";

export const getBetterStackStatus = async (config: Extract<Config, { provider: "betterstack" }>): Promise<UptimeStatus> => {
  if (config.debug) return "down";
  try {
    const response = await fetch(`https://incidents.betterstack.com/api/v6/monitors/${encodeURIComponent(config.betterStackMonitorId)}`, {
      method: "GET", headers: { Authorization: `Bearer ${config.betterStackApiToken}` },
    });
    if (!response.ok) throw new Error("Provider request failed");
    const data = await response.json();
    const status = data?.data?.attributes?.status;
    if (typeof status !== "string") throw new Error("Invalid provider response");
    return status === "up" ? "up" : status === "down" ? "down" : "unknown";
  } catch {
    throw new ProviderError("Provider poll failed");
  }
};
