import express, { Request, Response } from "express";
import { timingSafeEqual } from "crypto";
import { loadConfig } from "./config";
import { createMastodonClient, MastodonError } from "./mastodon";
import { runBot } from "./bot";
import { ProviderError } from "./providers/uptimerobot";
import { parseWebhook } from "./providers/webhook";
import { parseKumaWebhook } from "./providers/uptimekuma";

export const createApp = (config = loadConfig(), client = createMastodonClient(config)) => {
  const app = express();
  app.enable("case sensitive routing");
  app.enable("strict routing");
  app.get("/healthz", (_req: Request, res: Response) => { res.status(200).json({ status: "ok" }); });
  const triggerPath = config.provider === "uptimerobot" || config.provider === "betterstack" ? "/check" : "/webhook";
  const triggerMethod = triggerPath === "/check" ? "GET" : "POST";
  app.all(triggerPath, (req, res, next) => {
    res.set("Cache-Control", "no-store");
    if (req.method !== triggerMethod) { res.sendStatus(404); return; }
    const headers: string[] = [];
    for (let i = 0; i < req.rawHeaders.length; i += 2) {
      if (req.rawHeaders[i].toLowerCase() === "authorization") headers.push(req.rawHeaders[i + 1]);
    }
    const tokens = new URL(req.originalUrl, "http://localhost").searchParams.getAll("token");
    const bearer = headers.length === 1 ? /^Bearer ([^\s]+)$/i.exec(headers[0])?.[1] : undefined;
    const candidate = headers.length === 1 && tokens.length === 0 ? bearer : headers.length === 0 && tokens.length === 1 ? tokens[0] : undefined;
    const actual = Buffer.from(candidate ?? ""), expected = Buffer.from(config.triggerSecret);
    if (!candidate || actual.length !== expected.length || !timingSafeEqual(actual, expected)) { res.status(401).json({ error: "Unauthorized" }); return; }
    next();
  });
  const execute = async (res: Response, eventStatus?: "up" | "down" | "unknown") => {
    try {
      const { action } = await runBot(client, config, eventStatus);
      res.status(200).json({ action });
    } catch (error) {
      const upstream = error instanceof ProviderError || error instanceof MastodonError;
      const operation = error instanceof ProviderError ? "poll" : error instanceof MastodonError ? "mastodon" : "internal";
      const status = upstream ? 502 : 500;
      console.error(`provider=${config.provider} operation=${operation} status=${status}`);
      res.status(status).json({ error: upstream ? "Upstream failure" : "Internal failure" });
    }
  };
  if (triggerPath === "/check") {
    app.get("/check", (_req, res) => { void execute(res); });
  } else {
    app.post("/webhook", (req: Request, res: Response, next: express.NextFunction) => {
      if (req.headers["content-type"]?.split(";", 1)[0].trim().toLowerCase() !== "application/json") { res.status(415).json({ error: "Expected JSON" }); return; }
      next();
    }, express.json({ limit: "64kb", strict: false }), (req: Request, res: Response) => {
      const status = config.provider === "uptimekuma" ? parseKumaWebhook(req.body, config.kumaMonitorId) : parseWebhook(req.body);
      if (!status) { res.status(400).json({ error: "Invalid event" }); return; }
      void execute(res, status);
    }, (error: { type?: string }, _req: Request, res: Response, _next: express.NextFunction) => {
      const status = error.type === "entity.too.large" ? 413 : error.type === "entity.parse.failed" ? 400 : error.type === "charset.unsupported" || error.type === "encoding.unsupported" ? 415 : 500;
      res.status(status).json({ error: status === 413 ? "Payload too large" : status === 400 ? "Invalid JSON" : status === 415 ? "Unsupported media type" : "Internal failure" });
    });
  }
  return app;
};

let serverlessApp: express.Express | undefined;
const handler = (req: Request, res: Response): void => {
  serverlessApp ??= createApp();
  serverlessApp(req, res);
};
if (require.main === module) {
  const config = loadConfig();
  const app = createApp(config);
  app.listen(config.port, () => { console.log(`Server started on port ${config.port}`); });
}
export default handler;
