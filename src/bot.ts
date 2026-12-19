import { Config } from "./config";
import { getPreviousStatus, MastodonClient, postStatus } from "./mastodon";
import { getUptimeStatus } from "./providers/uptimerobot";
import { getBetterStackStatus } from "./providers/betterstack";

export type ConfirmedStatus = "up" | "down";
export type UptimeStatus = ConfirmedStatus | "unknown";
export type BotAction = "posted-up" | "posted-down" | "noop";

export const runBot = async (client: MastodonClient, config: Config, eventStatus?: UptimeStatus): Promise<{ action: BotAction; message: string }> => {
  const uptime = config.provider === "uptimerobot" ? await getUptimeStatus(config)
    : config.provider === "betterstack" ? await getBetterStackStatus(config)
    : eventStatus;
  if (!uptime) throw new Error("Missing event status");
  if (uptime === "unknown") return { action: "noop", message: "Service status is unknown. Nothing to do." };
  const previous = await getPreviousStatus(client, config);
  if (uptime === "down" && previous !== "down") {
    await postStatus(client, "down", config);
    return { action: "posted-down", message: "Service is down. Posted down." };
  }
  if (uptime === "up" && previous === "down") {
    await postStatus(client, "up", config);
    return { action: "posted-up", message: "Service is up again. Posted running again." };
  }
  return { action: "noop", message: uptime === "up" ? "Service is up. Nothing to do." : `Found a post from ${config.appName}. Service is still down, did nothing.` };
};
