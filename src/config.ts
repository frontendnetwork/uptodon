import dotenv from "dotenv";
import { normalizeText } from "./text";

dotenv.config();

interface SharedConfig {
  instance: string; appName: string; secret: string; triggerSecret: string;
  upMessage: string; downMessage: string; image: boolean; pathUp?: string;
  pathDown?: string; debug: boolean; port: string | number; hashtag?: string;
}

export type Config = SharedConfig & (
  | { provider: "uptimerobot"; uptimeRobotApiKey: string }
  | { provider: "betterstack"; betterStackApiToken: string; betterStackMonitorId: string }
  | { provider: "webhook" }
  | { provider: "uptimekuma"; kumaMonitorId: string }
);

export const loadConfig = (env: NodeJS.ProcessEnv = process.env): Config => {
  const required = ["INSTANCE", "APP_NAME", "SECRET", "PROVIDER", "TRIGGER_SECRET"];
  if (env.PROVIDER === "uptimerobot") required.push("UPTIME_ROBOT_API_KEY");
  else if (env.PROVIDER === "betterstack") required.push("BETTERSTACK_API_TOKEN", "BETTERSTACK_MONITOR_ID");
  else if (env.PROVIDER === "uptimekuma") required.push("KUMA_MONITOR_ID");
  const missing = required.filter(key => !env[key]?.trim());
  if (missing.length) throw new Error(`Missing required environment variables: ${missing.join(", ")}`);
  if (env.PROVIDER !== "uptimerobot" && env.PROVIDER !== "betterstack" && env.PROVIDER !== "webhook" && env.PROVIDER !== "uptimekuma") throw new Error("Unsupported PROVIDER");
  if (env.TRIGGER_SECRET!.trim() === env.SECRET!.trim()) throw new Error("TRIGGER_SECRET must differ from SECRET");
  const upMessage = env.UP_MSG ?? "is up and running again. We apologize for any inconvenience.";
  const downMessage = env.DOWN_MSG ?? "seems to be down. We are already investigating it.";
  const up = normalizeText(upMessage), down = normalizeText(downMessage);
  if (!up || !down || up === down) throw new Error("UP_MSG and DOWN_MSG must be nonempty and distinct");
  return {
    instance: env.INSTANCE!, appName: env.APP_NAME!, secret: env.SECRET!, triggerSecret: env.TRIGGER_SECRET!,
    ...(env.PROVIDER === "uptimerobot"
      ? { provider: "uptimerobot" as const, uptimeRobotApiKey: env.UPTIME_ROBOT_API_KEY! }
      : env.PROVIDER === "betterstack"
        ? { provider: "betterstack" as const, betterStackApiToken: env.BETTERSTACK_API_TOKEN!, betterStackMonitorId: env.BETTERSTACK_MONITOR_ID! }
        : env.PROVIDER === "uptimekuma"
          ? { provider: "uptimekuma" as const, kumaMonitorId: env.KUMA_MONITOR_ID! }
          : { provider: "webhook" as const }),
    upMessage, downMessage, image: env.IMAGE === "true", pathUp: env.PATH_UP, pathDown: env.PATH_DOWN,
    debug: env.DEBUG === "true", port: env.PORT || 1035, hashtag: env.HASHTAG,
  };
};
